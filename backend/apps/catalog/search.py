"""Global search suggestions (autocomplete) across the catalog."""
from django.db.models import Count, Q
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.characters.models import Character, VoiceActor

from .models import Anime, Genre, Studio


def title_q(q):
    return (Q(title__icontains=q) | Q(title_romaji__icontains=q) | Q(title_english__icontains=q)
            | Q(title_native__icontains=q))


@api_view(["GET"])
@permission_classes([AllowAny])
def suggest(request):
    """GET /api/search/suggest/?q= — a few best matches of each kind, most popular first."""
    q = (request.query_params.get("q") or "").strip()[:80]
    if len(q) < 2:
        return Response({"q": q, "groups": []})

    anime = (Anime.objects.filter(title_q(q)).order_by("-popularity")
             .values("slug", "title", "cover_image", "format", "season_year")[:6])
    chars = (Character.objects.filter(Q(name__icontains=q) | Q(name_native__icontains=q))
             .order_by("-favourites").values("slug", "name", "image")[:5])
    actors = (VoiceActor.objects.filter(Q(name__icontains=q) | Q(name_native__icontains=q))
              .annotate(n=Count("roles")).order_by("-n").values("slug", "name", "image", "language")[:3])
    studios = (Studio.objects.filter(name__icontains=q, is_animation_studio=True)
               .annotate(n=Count("anime_studios")).order_by("-n").values("slug", "name", "n")[:3])
    genres = Genre.objects.filter(name__icontains=q).order_by("kind", "name").values("slug", "name", "kind")[:4]
    groups = [
        ("anime", "Anime", [{"label": a["title"], "url": f"/anime/{a['slug']}", "image": a["cover_image"],
                            "meta": " · ".join(str(x) for x in (a["format"], a["season_year"]) if x)} for a in anime]),
        ("characters", "Characters", [{"label": c["name"], "url": f"/characters/{c['slug']}", "image": c["image"],
                                      "meta": "Character"} for c in chars]),
        ("voice_actors", "Voice actors", [{"label": v["name"], "url": f"/voice-actors/{v['slug']}", "image": v["image"],
                                          "meta": v["language"]} for v in actors]),
        ("studios", "Studios", [{"label": s["name"], "url": f"/anime?studio={s['slug']}", "image": "",
                                "meta": f"{s['n']} titles"} for s in studios]),
        ("genres", "Genres & themes", [{"label": g["name"], "url": f"/anime?genre={g['slug']}", "image": "",
                                       "meta": "Genre" if g["kind"] == "genre" else "Theme"} for g in genres]),
    ]
    # Exact-prefix matches first inside each group.
    out = []
    for key, label, items in groups:
        items.sort(key=lambda i: not i["label"].lower().startswith(q.lower()))
        if items:
            out.append({"key": key, "label": label, "items": items})

    return Response({"q": q, "groups": out})
