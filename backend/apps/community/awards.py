"""AnimeVerse community awards (user votes) and official industry awards (sourced records).

- Community results are fan votes from AnimeVerse users. They are never called official.
- Vote counts stay hidden while voting is open, so early totals cannot steer later voters.
- Industry awards are records of outside organisations' decisions; each one links its source.
"""
from django.db.models import Count, Prefetch, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.catalog.serializers import AnimeCardSerializer
from apps.catalog.views import card_queryset as anime_cards
from apps.characters.serializers import CharacterCardSerializer
from apps.characters.views import card_queryset as character_cards

from .models import AwardCategory, AwardEdition, AwardNomination, AwardVote, IndustryAward

DISCLAIMER = ("AnimeVerse Community Awards are fan votes cast by registered AnimeVerse users. "
              "They are not official industry awards.")


def nomination_out(nom):
    return {
        "id": nom.id, "name": nom.display_name, "label": nom.label,
        "anime": AnimeCardSerializer(nom.anime).data if nom.anime_id else None,
        "character": CharacterCardSerializer(nom.character).data if nom.character_id else None,
        "partner": CharacterCardSerializer(nom.partner).data if nom.partner_id else None,
    }


def category_results(category):
    counts = dict(category.votes.values_list("nomination").annotate(n=Count("id")))
    total = sum(counts.values())
    top = max(counts.values()) if counts else 0
    return {
        "total_votes": total,
        "nominees": [
            {"id": n.id, "votes": counts.get(n.id, 0),
             "share": round(counts.get(n.id, 0) * 100 / total, 1) if total else 0,
             "winner": bool(top) and counts.get(n.id, 0) == top}
            for n in category.nominations.all()
        ],
    }


def edition_summary(ed):
    return {
        "slug": ed.slug, "title": ed.title, "year": ed.year, "description": ed.description,
        "voting_opens": ed.voting_opens, "voting_closes": ed.voting_closes, "phase": ed.phase,
        "category_count": getattr(ed, "category_count", None), "voter_count": getattr(ed, "voter_count", None),
    }


@api_view(["GET"])
@permission_classes([AllowAny])
def award_overview(request):
    editions = AwardEdition.objects.annotate(
        category_count=Count("categories", distinct=True),
        voter_count=Count("categories__votes__user", distinct=True),
    )
    orgs = (IndustryAward.objects.values("organization", "source_name", "source_url")
            .annotate(entries=Count("id"), wins=Count("id", filter=Q(result=IndustryAward.Result.WON)))
            .order_by("organization"))
    return Response({
        "disclaimer": DISCLAIMER,
        "editions": [edition_summary(e) for e in editions],
        "industry": {"organizations": list(orgs), "entries": IndustryAward.objects.count()},
    })


def nominations_qs():
    return AwardNomination.objects.prefetch_related(
        Prefetch("anime", queryset=anime_cards()),
        Prefetch("character", queryset=character_cards()),
        Prefetch("partner", queryset=character_cards()),
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def edition_detail(request, slug):
    ed = get_object_or_404(AwardEdition.objects.annotate(
        category_count=Count("categories", distinct=True),
        voter_count=Count("categories__votes__user", distinct=True)), slug=slug)
    cats = ed.categories.prefetch_related(Prefetch("nominations", queryset=nominations_qs()))
    my_votes = {}
    if request.user.is_authenticated:
        my_votes = dict(AwardVote.objects.filter(user=request.user, category__edition=ed)
                        .values_list("category_id", "nomination_id"))
    show_results = ed.phase == "closed"
    out = []
    for c in cats:
        row = {
            "slug": c.slug, "name": c.name, "kind": c.kind, "description": c.description,
            "eligibility": c.eligibility, "my_vote": my_votes.get(c.id),
            "nominees": [nomination_out(n) for n in c.nominations.all()],
            "results": category_results(c) if show_results else None,
        }
        out.append(row)
    return Response({**edition_summary(ed), "disclaimer": DISCLAIMER, "categories": out,
                     "results_visible": show_results})


@api_view(["PUT", "DELETE"])
@permission_classes([IsAuthenticated])
def vote(request, slug, category):
    cat = get_object_or_404(AwardCategory.objects.select_related("edition"), edition__slug=slug, slug=category)
    if cat.edition.phase != "open":
        msg = "Voting has not opened yet." if cat.edition.phase == "upcoming" else "Voting has closed."
        return Response({"detail": msg}, status=status.HTTP_403_FORBIDDEN)
    if request.method == "DELETE":
        AwardVote.objects.filter(user=request.user, category=cat).delete()
        return Response({"my_vote": None})
    try:
        nom_id = int(request.data.get("nomination"))
    except (TypeError, ValueError):
        return Response({"nomination": ["Choose a nominee."]}, status=status.HTTP_400_BAD_REQUEST)
    nom = cat.nominations.filter(pk=nom_id).first()
    if not nom:
        return Response({"nomination": ["That nominee is not in this category."]}, status=status.HTTP_400_BAD_REQUEST)
    AwardVote.objects.update_or_create(user=request.user, category=cat, defaults={"nomination": nom})
    return Response({"my_vote": nom.id})


@api_view(["GET"])
@permission_classes([AllowAny])
def industry_awards(request):
    p = request.query_params
    qs = IndustryAward.objects.select_related("anime")
    if p.get("organization"):
        qs = qs.filter(organization=p["organization"])
    if p.get("result") in IndustryAward.Result.values:
        qs = qs.filter(result=p["result"])
    return Response({"results": [
        {"id": a.id, "organization": a.organization, "ceremony": a.ceremony, "year": a.year,
         "category": a.category, "result": a.result, "title": a.title, "recipients": a.recipients,
         "anime": {"slug": a.anime.slug, "title": a.anime.title, "cover_image": a.anime.cover_image}
         if a.anime_id else None,
         "source_name": a.source_name, "source_url": a.source_url, "notes": a.notes}
        for a in qs
    ]})
