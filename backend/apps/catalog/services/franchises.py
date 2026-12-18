"""
Build series ("franchises") from AniList's relation graph.

Starting from every catalog title, we follow story links (prequel, sequel, parent,
side story, summary) to collect a series. Spin-offs and alternative versions are
listed but their own links are not followed, so a series never swallows a whole
universe. Character crossovers, adaptations and music videos are ignored.

The main story is the prequel/sequel chain that contains the most catalog titles.
It is shown in release order, the usual way to watch; everything else is listed as an
extra with its role (side story, recap, spin-off, alternative version).
"""
from collections import defaultdict, deque

from django.db import transaction
from django.utils import timezone

from ..models import Anime, AnimeExternalSource, Franchise, FranchiseEntry, Provider

STORY = {"PREQUEL", "SEQUEL", "PARENT", "SIDE_STORY", "SUMMARY"}
LEAF = {"SPIN_OFF", "ALTERNATIVE"}
CHAIN = {"PREQUEL", "SEQUEL"}
# How an entry relates to the story, read from the main-story side of the link.
ROLE_FOR = {
    "SIDE_STORY": FranchiseEntry.Role.SIDE_STORY,
    "SUMMARY": FranchiseEntry.Role.RECAP,
    "SPIN_OFF": FranchiseEntry.Role.SPIN_OFF,
    "ALTERNATIVE": FranchiseEntry.Role.ALTERNATIVE,
    "PARENT": FranchiseEntry.Role.PARENT,
}
SKIP_FORMATS = {"MUSIC"}
MAX_ENTRIES = 150

QUERY = """
query($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids, type: ANIME) {
  id title { romaji english native } format status episodes season seasonYear
  startDate { year month day } coverImage { large color } siteUrl isAdult
  relations { edges { relationType(version: 2) node { id type } } }
} } }
"""


def _edges(m):
    for e in (m.get("relations") or {}).get("edges") or []:
        node = e.get("node") or {}
        if node.get("type") == "ANIME" and node.get("id"):
            yield e.get("relationType"), node["id"]


def _usable(m):
    return m is not None and not m.get("isAdult") and m.get("format") not in SKIP_FORMATS


def fetch_graph(client, start_ids, max_nodes=8000):
    """
    Return (nodes, expanded): every reachable AniList media by id, and the ids whose
    story links were followed. Batches of 50 ids per request.
    """
    nodes, expanded = {}, set()
    pending, queued = deque(), set()

    def want(mid, expand):
        if expand and mid not in expanded:
            expanded.add(mid)
            if mid in nodes:          # fetched earlier as a leaf: follow its links now
                follow(nodes[mid])
        if mid not in nodes and mid not in queued:
            queued.add(mid)
            pending.append(mid)

    def follow(m):
        if not _usable(m):
            return
        for rel, mid in _edges(m):
            if rel in STORY:
                want(mid, True)
            elif rel in LEAF:
                want(mid, False)

    for mid in start_ids:
        want(mid, True)
    while pending and len(nodes) < max_nodes:
        batch = [pending.popleft() for _ in range(min(50, len(pending)))]
        data = client.query(QUERY, {"ids": batch})
        for m in data["Page"]["media"]:
            nodes[m["id"]] = m
        for mid in batch:
            if mid in expanded and mid in nodes:
                follow(nodes[mid])
    return nodes, expanded


def _components(nodes, expanded, rel_types):
    adj = defaultdict(set)
    for mid in expanded:
        m = nodes.get(mid)
        if not _usable(m):
            continue
        for rel, other in _edges(m):
            if rel in rel_types and other in expanded and _usable(nodes.get(other)):
                adj[mid].add(other)
                adj[other].add(mid)
    seen, comps = set(), []
    for mid in expanded:
        if mid in seen or not _usable(nodes.get(mid)):
            continue
        comp, queue = set(), [mid]
        while queue:
            x = queue.pop()
            if x in seen:
                continue
            seen.add(x)
            comp.add(x)
            queue.extend(adj[x] - seen)
        comps.append(comp)
    return comps


def _date_key(m):
    d = m.get("startDate") or {}
    return (d.get("year") or 9999, d.get("month") or 13, d.get("day") or 32, m["id"])


def _title(m):
    t = m.get("title") or {}
    return (t.get("english") or t.get("romaji") or t.get("native") or f"AniList {m['id']}")[:255]


def _distinct_titles(nodes, ids):
    """Display titles; where two entries share an English title, use their romaji titles instead."""
    titles = {i: _title(nodes[i]) for i in ids}
    seen = defaultdict(list)
    for i, t in titles.items():
        seen[t].append(i)
    for same in seen.values():
        if len(same) > 1:
            for i in same:
                romaji = ((nodes[i].get("title") or {}).get("romaji") or "")[:255]
                titles[i] = romaji or titles[i]
    return titles


def assign_roles(nodes, comp, catalog_ids):
    """{anilist_id: role} for a story component plus its spin-off/alternative leaves."""
    chains = _components(nodes, comp, CHAIN)
    main = max(chains, key=lambda c: (len(c & catalog_ids),
                                      sum(nodes[i].get("format") in ("TV", "TV_SHORT", "ONA") for i in c),
                                      len(c), -min(c)))
    roles = {i: FranchiseEntry.Role.MAIN for i in main}
    queue = deque(main)
    while queue:
        x = queue.popleft()
        for rel, other in _edges(nodes[x]):
            if other in roles or not _usable(nodes.get(other)):
                continue
            in_comp = other in comp
            if not in_comp and rel not in LEAF:
                continue
            if rel in ROLE_FOR:
                role = ROLE_FOR[rel]
            elif rel in CHAIN and roles[x] != FranchiseEntry.Role.MAIN:
                role = roles[x]          # a sequel of a side story is still a side story
            else:
                continue
            roles[other] = role
            if in_comp:
                queue.append(other)
    # Anything in the component not reached above (unusual link shapes) is a side story.
    for i in comp:
        roles.setdefault(i, FranchiseEntry.Role.SIDE_STORY)
    return roles


@transaction.atomic
def save_franchises(nodes, expanded, fetched_at=None):
    """Replace all franchises with ones built from `nodes`. Returns (franchises, entries)."""
    fetched_at = fetched_at or timezone.now()
    catalog = {int(ext): pk for ext, pk in AnimeExternalSource.objects.filter(provider=Provider.ANILIST)
               .values_list("external_id", "anime_id")}
    catalog_ids = set(catalog)
    Anime.objects.update(franchise=None)
    Franchise.objects.all().delete()

    n_franchises = n_entries = 0
    for comp in _components(nodes, expanded, STORY):
        if not comp & catalog_ids:
            continue                     # reached only through another series' leaves
        roles = assign_roles(nodes, comp, catalog_ids)
        ordered = sorted(roles, key=lambda i: (roles[i] != FranchiseEntry.Role.MAIN, _date_key(nodes[i])))[:MAX_ENTRIES]
        main = [i for i in roles if roles[i] == FranchiseEntry.Role.MAIN]
        tv = [i for i in main if nodes[i].get("format") in ("TV", "TV_SHORT", "ONA")]
        first = min(tv or main, key=lambda i: _date_key(nodes[i]))  # name the series after its first TV season
        franchise = Franchise.objects.create(name=_title(nodes[first]), fetched_at=fetched_at)
        titles = _distinct_titles(nodes, ordered)
        rows = []
        for i in ordered:
            m = nodes[i]
            d = m.get("startDate") or {}
            cover = m.get("coverImage") or {}
            rows.append(FranchiseEntry(
                franchise=franchise, anilist_id=i, anime_id=catalog.get(i), role=roles[i], title=titles[i],
                title_native=((m.get("title") or {}).get("native") or "")[:255], format=m.get("format") or "",
                status=m.get("status") or "", episodes=m.get("episodes"), season=m.get("season") or "",
                season_year=m.get("seasonYear"), start_year=d.get("year"), start_month=d.get("month"),
                start_day=d.get("day"), cover_image=cover.get("large") or "", cover_color=cover.get("color") or "",
                site_url=m.get("siteUrl") or "",
            ))
        FranchiseEntry.objects.bulk_create(rows)
        Anime.objects.filter(pk__in=[catalog[i] for i in comp if i in catalog]).update(franchise=franchise)
        n_franchises += 1
        n_entries += len(rows)
    return n_franchises, n_entries


def import_franchises(log, client=None):
    from .anilist import AniListClient

    client = client or AniListClient()
    start = [int(x) for x in AnimeExternalSource.objects.filter(provider=Provider.ANILIST)
             .values_list("external_id", flat=True)]
    nodes, expanded = fetch_graph(client, start)
    log.requests_made += client.requests_made
    franchises, entries = save_franchises(nodes, expanded)
    log.items_created += entries
    return franchises, entries
