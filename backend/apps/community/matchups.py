"""Fan opinions on two characters, aspect by aspect. Never presented as official statistics."""
from django.db.models import Count
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.characters.models import Character

from .models import CharacterMatchupVote as Vote

NOTICE = ("Members' opinions, not official statistics. Anime rarely publishes comparable power numbers, "
          "so AnimeVerse does not invent them.")


def ordered(a, b):
    """Stored order is lower id first; `flipped` says whether the request order is reversed."""
    return (a, b, False) if a.pk < b.pk else (b, a, True)


def results(request, a, b):
    first, second, flipped = ordered(a, b)
    rows = (Vote.objects.filter(first=first, second=second).values("aspect", "choice").annotate(n=Count("id")))
    counts = {(r["aspect"], r["choice"]): r["n"] for r in rows}
    mine = {}
    if request.user.is_authenticated:
        mine = dict(Vote.objects.filter(user=request.user, first=first, second=second).values_list("aspect", "choice"))
    swap = {"first": "b", "second": "a", "even": "even"} if flipped else {"first": "a", "second": "b", "even": "even"}
    aspects = []
    for key, label in Vote.Aspect.choices:
        votes = {"a": 0, "b": 0, "even": 0}
        for choice in Vote.Choice.values:
            votes[swap[choice]] += counts.get((key, choice), 0)
        aspects.append({"key": key, "label": label, "votes": votes, "total": sum(votes.values()),
                        "my_choice": swap[mine[key]] if key in mine else None})
    return {"a": a.slug, "b": b.slug, "aspects": aspects, "notice": NOTICE}


@api_view(["GET", "PUT", "DELETE"])
@permission_classes([AllowAny])
def matchup(request, a, b):
    """GET results; PUT {"aspect", "choice": "a"|"b"|"even"}; DELETE ?aspect= withdraws a vote."""
    ca, cb = get_object_or_404(Character, slug=a), get_object_or_404(Character, slug=b)
    if ca.pk == cb.pk:
        return Response({"detail": "Pick two different characters."}, status=status.HTTP_400_BAD_REQUEST)
    if request.method == "GET":
        return Response(results(request, ca, cb))
    if not request.user.is_authenticated:
        return Response({"detail": "Sign in to vote."}, status=status.HTTP_401_UNAUTHORIZED)
    aspect = request.data.get("aspect") if request.method == "PUT" else request.query_params.get("aspect")
    if aspect not in Vote.Aspect.values:
        return Response({"aspect": ["Unknown aspect."]}, status=status.HTTP_400_BAD_REQUEST)
    first, second, flipped = ordered(ca, cb)
    if request.method == "DELETE":
        Vote.objects.filter(user=request.user, first=first, second=second, aspect=aspect).delete()
        return Response(results(request, ca, cb))
    choice = request.data.get("choice")
    stored = {"a": "second" if flipped else "first", "b": "first" if flipped else "second", "even": "even"}.get(choice)
    if not stored:
        return Response({"choice": ["Choose a, b or even."]}, status=status.HTTP_400_BAD_REQUEST)
    Vote.objects.update_or_create(user=request.user, first=first, second=second, aspect=aspect,
                                  defaults={"choice": stored})
    return Response(results(request, ca, cb))
