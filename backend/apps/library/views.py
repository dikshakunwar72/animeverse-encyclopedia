"""Personal library API. Every /api/me/ view requires a signed-in user and only
ever reads or writes rows where user == request.user."""
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Count, Max, Prefetch
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.accounts.serializers import avatar_url
from apps.catalog.models import Anime
from apps.catalog.serializers import AnimeCardSerializer
from apps.catalog.views import card_queryset as anime_cards
from apps.characters.models import Character
from apps.characters.serializers import CharacterCardSerializer
from apps.characters.views import card_queryset as character_cards
from apps.community.views import community_summary_for
from apps.core.pagination import StandardPagination

from .models import CollectionItem, UserCollection, UserFavoriteAnime, UserFavoriteCharacter, UserWatchlist, ViewHistory
from .serializers import AddItemSerializer, CollectionDetailSerializer, CollectionSerializer, WatchlistEntrySerializer

User = get_user_model()

# kind -> (favorite model, field, target model, card queryset, card serializer)
KINDS = {
    "anime": (UserFavoriteAnime, "anime", Anime, anime_cards, AnimeCardSerializer),
    "characters": (UserFavoriteCharacter, "character", Character, character_cards, CharacterCardSerializer),
}


def kind_or_404(kind):
    if kind not in KINDS:
        from django.http import Http404
        raise Http404
    return KINDS[kind]


def paginate(request, qs, serialize):
    paginator = StandardPagination()
    page = paginator.paginate_queryset(qs, request)
    return paginator.get_paginated_response([serialize(row) for row in page])


def favorite_rows(user, kind):
    model, field, _, cards, _ = KINDS[kind]
    return model.objects.filter(user=user).prefetch_related(Prefetch(field, queryset=cards()))


def favorite_out(kind, row):
    _, field, _, _, serializer = KINDS[kind]
    return {**serializer(getattr(row, field)).data, "favorited_at": row.created_at}


# ---------------------------------------------------------------- favourites

@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def favorites(request, kind):
    model, field, target, _, _ = kind_or_404(kind)
    if request.method == "GET":
        return paginate(request, favorite_rows(request.user, kind), lambda r: favorite_out(kind, r))
    obj = get_object_or_404(target, slug=request.data.get("slug", ""))
    _, created = model.objects.get_or_create(user=request.user, **{field: obj})
    return Response({"favorite": True}, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def favorite_remove(request, kind, slug):
    model, field, _, _, _ = kind_or_404(kind)
    model.objects.filter(user=request.user, **{f"{field}__slug": slug}).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- watchlist

WATCHLIST_SORTS = {"updated": "-updated_at", "added": "-created_at", "title": "anime__title", "progress": "-episodes_watched"}


def watchlist_counts(user):
    counts = dict(UserWatchlist.objects.filter(user=user).values_list("status").annotate(n=Count("id")))
    return {s: counts.get(s, 0) for s in UserWatchlist.Status.values}


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def watchlist(request):
    qs = UserWatchlist.objects.filter(user=request.user).prefetch_related(Prefetch("anime", queryset=anime_cards()))
    st = request.query_params.get("status")
    if st in UserWatchlist.Status.values:
        qs = qs.filter(status=st)
    qs = qs.order_by(WATCHLIST_SORTS.get(request.query_params.get("sort"), "-updated_at"), "pk")
    response = paginate(request, qs, lambda e: WatchlistEntrySerializer(e).data)
    response.data["counts"] = watchlist_counts(request.user)
    response.data["statuses"] = [{"value": v, "label": l} for v, l in UserWatchlist.Status.choices]
    return response


@api_view(["GET", "PUT", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated])
def watchlist_entry(request, slug):
    anime = get_object_or_404(Anime, slug=slug)
    entry = UserWatchlist.objects.filter(user=request.user, anime=anime).first()
    if request.method == "DELETE":
        if entry:
            entry.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    if request.method == "GET":
        if not entry:
            return Response({"detail": "Not on your watchlist."}, status=status.HTTP_404_NOT_FOUND)
        return Response(WatchlistEntrySerializer(entry).data)
    serializer = WatchlistEntrySerializer(entry, data=request.data, partial=True, context={"anime": anime})
    serializer.is_valid(raise_exception=True)
    try:
        entry = serializer.save(user=request.user, anime=anime) if not entry else serializer.save()
    except IntegrityError:  # two simultaneous first saves
        entry = UserWatchlist.objects.get(user=request.user, anime=anime)
    entry = UserWatchlist.objects.prefetch_related(Prefetch("anime", queryset=anime_cards())).get(pk=entry.pk)
    return Response(WatchlistEntrySerializer(entry).data, status=status.HTTP_200_OK)


# ---------------------------------------------------------------- per-page state

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def library_state(request, kind, slug):
    """Everything the signed-in user has done with one anime or character."""
    model, field, target, _, _ = kind_or_404(kind)
    obj = get_object_or_404(target, slug=slug)
    collections = UserCollection.objects.filter(user=request.user).order_by("title")
    inside = set(CollectionItem.objects.filter(collection__user=request.user, **{field: obj}).values_list("collection_id", flat=True))
    out = {
        "favorite": model.objects.filter(user=request.user, **{field: obj}).exists(),
        "collections": [{"id": c.id, "title": c.title, "is_public": c.is_public, "contains": c.id in inside} for c in collections],
    }
    if kind == "anime":
        entry = UserWatchlist.objects.filter(user=request.user, anime=obj).first()
        out["watchlist"] = WatchlistEntrySerializer(entry).data if entry else None
        out["statuses"] = [{"value": v, "label": l} for v, l in UserWatchlist.Status.choices]
    return Response(out)


# ---------------------------------------------------------------- collections

def collection_qs():
    return UserCollection.objects.select_related("user__profile").annotate(item_count=Count("items")).prefetch_related(
        Prefetch("items", queryset=CollectionItem.objects.select_related("anime", "character"), to_attr="preview_items"))


def collection_detail_qs():
    return UserCollection.objects.select_related("user__profile").annotate(item_count=Count("items")).prefetch_related(
        Prefetch("items", queryset=CollectionItem.objects.prefetch_related(
            Prefetch("anime", queryset=anime_cards()), Prefetch("character", queryset=character_cards()))))


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def collections(request):
    if request.method == "GET":
        qs = collection_qs().filter(user=request.user)
        return Response(CollectionSerializer(qs, many=True).data)
    serializer = CollectionSerializer(data=request.data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    if UserCollection.objects.filter(user=request.user).count() >= 100:
        return Response({"detail": "You can have up to 100 collections."}, status=status.HTTP_400_BAD_REQUEST)
    c = serializer.save(user=request.user)
    return Response(CollectionSerializer(collection_qs().get(pk=c.pk)).data, status=status.HTTP_201_CREATED)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([AllowAny])
def collection_detail(request, pk):
    """Anyone may read a public collection; only its owner sees a private one or changes it."""
    c = get_object_or_404(collection_detail_qs(), pk=pk)
    is_owner = request.user.is_authenticated and request.user.pk == c.user_id
    if not is_owner and (request.method != "GET" or not c.is_public or not c.user.profile.profile_public):
        # 404 rather than 403, so private collections are not discoverable.
        return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
    if request.method == "DELETE":
        c.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    if request.method == "PATCH":
        serializer = CollectionSerializer(c, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        c = get_object_or_404(collection_detail_qs(), pk=pk)
    return Response(CollectionDetailSerializer(c, context={"request": request}).data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def collection_items(request, pk):
    c = get_object_or_404(UserCollection, pk=pk, user=request.user)
    serializer = AddItemSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data
    target = {"anime": data["anime"]} if data.get("anime") else {"character": data["character"]}
    if c.items.filter(**target).exists():
        return Response({"detail": "Already in this collection."}, status=status.HTTP_409_CONFLICT)
    if c.items.count() >= UserCollection.MAX_ITEMS:
        return Response({"detail": f"A collection holds up to {UserCollection.MAX_ITEMS} items."}, status=status.HTTP_400_BAD_REQUEST)
    with transaction.atomic():
        position = (c.items.aggregate(m=Max("position"))["m"] or 0) + 1
        item = CollectionItem.objects.create(collection=c, position=position, note=data.get("note", ""), **target)
        c.save(update_fields=["updated_at"])
    return Response({"id": item.id}, status=status.HTTP_201_CREATED)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsAuthenticated])
def collection_item(request, pk, item_id):
    item = get_object_or_404(CollectionItem, pk=item_id, collection_id=pk, collection__user=request.user)
    if request.method == "DELETE":
        item.delete()
    else:
        note = request.data.get("note")
        if note is not None:
            if len(note) > 280:
                return Response({"note": ["Keep notes under 280 characters."]}, status=status.HTTP_400_BAD_REQUEST)
            item.note = note.strip()
        move = request.data.get("move")
        if move in ("up", "down"):
            items = list(item.collection.items.order_by("position", "added_at"))
            i = items.index(item)
            j = i - 1 if move == "up" else i + 1
            if 0 <= j < len(items):
                items[i], items[j] = items[j], items[i]
                for pos, it in enumerate(items, start=1):
                    if it.position != pos:
                        it.position = pos
                        it.save(update_fields=["position"])
                item.position = items.index(item) + 1
        item.save(update_fields=["note", "position"])
    UserCollection.objects.filter(pk=pk).update(updated_at=timezone.now())
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def collection_remove_target(request, pk, kind, slug):
    """Remove an anime or character from a collection by slug (used by the add-to-collection menu)."""
    _, field, _, _, _ = kind_or_404(kind)
    c = get_object_or_404(UserCollection, pk=pk, user=request.user)
    c.items.filter(**{f"{field}__slug": slug}).delete()
    c.save(update_fields=["updated_at"])
    return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- history

def history_out(row):
    if row.anime_id:
        return {"kind": "anime", "viewed_at": row.viewed_at, "item": AnimeCardSerializer(row.anime).data}
    return {"kind": "character", "viewed_at": row.viewed_at, "item": CharacterCardSerializer(row.character).data}


def history_rows(user, kind=None, limit=ViewHistory.HISTORY_LIMIT):
    qs = ViewHistory.objects.filter(user=user).prefetch_related(
        Prefetch("anime", queryset=anime_cards()), Prefetch("character", queryset=character_cards()))
    if kind == "anime":
        qs = qs.filter(anime__isnull=False)
    elif kind == "character":
        qs = qs.filter(character__isnull=False)
    return qs[:limit]


@api_view(["GET", "POST", "DELETE"])
@permission_classes([IsAuthenticated])
def history(request):
    if request.method == "GET":
        return Response([history_out(r) for r in history_rows(request.user, request.query_params.get("kind"))])
    if request.method == "DELETE":
        ViewHistory.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    if not request.user.profile.record_history:
        return Response(status=status.HTTP_204_NO_CONTENT)
    kind = request.data.get("kind")
    field, model = {"anime": ("anime", Anime), "character": ("character", Character)}.get(kind, (None, None))
    if not field:
        return Response({"kind": ["Use `anime` or `character`."]}, status=status.HTTP_400_BAD_REQUEST)
    obj = get_object_or_404(model, slug=request.data.get("slug", ""))
    ViewHistory.objects.update_or_create(user=request.user, **{field: obj}, defaults={"viewed_at": timezone.now()})
    stale = ViewHistory.objects.filter(user=request.user, **{f"{field}__isnull": False}).values_list("pk", flat=True)[ViewHistory.HISTORY_LIMIT:]
    ViewHistory.objects.filter(pk__in=list(stale)).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- dashboard & profiles

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard(request):
    user = request.user
    watching = UserWatchlist.objects.filter(user=user, status=UserWatchlist.Status.WATCHING).prefetch_related(
        Prefetch("anime", queryset=anime_cards()))[:8]
    return Response({
        "watchlist_counts": watchlist_counts(user),
        "favorite_counts": {"anime": user.favorite_anime.count(), "characters": user.favorite_characters.count()},
        "collection_count": user.collections.count(),
        "currently_watching": WatchlistEntrySerializer(watching, many=True).data,
        "favorite_anime": [favorite_out("anime", r) for r in favorite_rows(user, "anime")[:8]],
        "favorite_characters": [favorite_out("characters", r) for r in favorite_rows(user, "characters")[:8]],
        "collections": CollectionSerializer(collection_qs().filter(user=user)[:6], many=True).data,
        "recent_anime": [history_out(r) for r in history_rows(user, "anime", 12)],
        "recent_characters": [history_out(r) for r in history_rows(user, "character", 12)],
        "community": community_summary_for(user),
    })


@api_view(["GET"])
@permission_classes([AllowAny])
def public_profile(request, username):
    user = get_object_or_404(User.objects.select_related("profile"), username__iexact=username, is_active=True)
    profile = user.profile
    is_owner = request.user.is_authenticated and request.user.pk == user.pk
    if not profile.profile_public and not is_owner:
        return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
    colls = collection_qs().filter(user=user)
    if not is_owner:
        colls = colls.filter(is_public=True)
    return Response({
        "username": user.username, "name": profile.name, "bio": profile.bio, "avatar": avatar_url(profile),
        "date_joined": user.date_joined, "is_owner": is_owner, "is_public": profile.profile_public,
        "watchlist_counts": watchlist_counts(user),
        "favorite_anime": [favorite_out("anime", r) for r in favorite_rows(user, "anime")[:12]],
        "favorite_characters": [favorite_out("characters", r) for r in favorite_rows(user, "characters")[:12]],
        "collections": CollectionSerializer(colls, many=True).data,
        "community": community_summary_for(user),
    })
