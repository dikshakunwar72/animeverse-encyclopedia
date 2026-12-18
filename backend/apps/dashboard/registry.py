"""
Content the dashboard can manage. Each Resource describes one model once; the API
builds its serializer, list filters and form schema from it, and the frontend renders
tables and forms from that schema.

Permissions are Django's model permissions (`<app>.view_<model>`, `add_`, `change_`, `delete_`).
"""
import copy
from dataclasses import dataclass, field

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models
from django.db.models import Q
from django.utils.text import capfirst, slugify
from rest_framework import serializers

from apps.catalog.models import Anime, AnimeExternalSource, Category, Genre, Provider, Studio
from apps.characters.models import (AnimeCharacter, Character, CharacterAbility, CharacterFact, CharacterQuote,
                                    CharacterRelationship, CharacterVoiceActor, VoiceActor)
from apps.characters.services.markup import find_attribute, first_int, parse_description, segments_text
from apps.community.models import AwardCategory, AwardEdition, AwardNomination, IndustryAward

from .models import FeaturedItem

IMPORTED_NOTE = ("Imported from AniList. Re-running the import overwrites imported fields, so check the change "
                 "is also correct at the source.")
SOURCED_NOTE = "Curated entries must cite a source; it is shown next to the entry on the site."


@dataclass
class Resource:
    key: str
    label: str
    group: str
    model: type
    fields: list
    columns: list
    search: list
    filters: list = field(default_factory=list)
    ordering: tuple = ("-id",)
    related: dict = field(default_factory=dict)   # FK / M2M field -> resource key
    lists: tuple = ()                             # JSON list-of-strings fields
    images: tuple = ()                            # URL fields that hold images (previewed in the form)
    slug_from: str = ""                           # create a unique slug from this field when none is given
    select: tuple = ()
    note: str = ""
    public_url: object = None                     # obj -> site path
    synced: object = None                         # obj -> True when the record comes from an importer
    after_save: object = None                     # obj -> None, derive computed fields

    def perm(self, action):
        return f"{self.model._meta.app_label}.{action}_{self.model._meta.model_name}"

    @property
    def singular(self):
        return capfirst(self.model._meta.verbose_name)

    def queryset(self):
        return self.model.objects.select_related(*self.select)


def _character_derived(char):
    """Keep parsed fields in step with what an editor typed."""
    char.attributes, char.paragraphs = parse_description(char.description_raw)
    char.age_min = first_int(char.age)
    if not char.species:
        species = find_attribute(char.attributes, "Species", "Race")
        char.species = segments_text(species["segments"])[:120] if species and not species["spoiler"] else ""
    char.save(update_fields=["attributes", "paragraphs", "age_min", "species"])


def _anilist_anime(obj):
    return AnimeExternalSource.objects.filter(anime=obj, provider=Provider.ANILIST).exists()


SOURCED = ["source_name", "source_url", "is_spoiler"]

RESOURCES = [
    Resource(
        "anime", "Anime", "Catalog", Anime,
        fields=["title", "title_romaji", "title_english", "title_native", "synonyms", "synopsis", "format", "status",
                "episodes", "episode_duration", "season", "season_year", "start_date", "end_date", "source_material",
                "country_of_origin", "cover_image", "banner_image", "trailer_youtube_id", "official_site",
                "genres", "categories", "slug"],
        columns=["title", "format", "season_year", "status"],
        search=["title", "title_romaji", "title_english", "title_native"],
        filters=["format", "status"], ordering=("-popularity", "title"),
        related={"genres": "genres", "categories": "collections"}, lists=("synonyms",),
        images=("cover_image", "banner_image"), slug_from="title",
        public_url=lambda o: f"/anime/{o.slug}", synced=_anilist_anime,
    ),
    Resource("genres", "Genres & themes", "Catalog", Genre, fields=["name", "kind", "description", "slug"],
             columns=["name", "kind"], search=["name"], filters=["kind"], ordering=("kind", "name"), slug_from="name",
             public_url=lambda o: f"/anime?genre={o.slug}"),
    Resource("collections", "Collections", "Catalog", Category, fields=["name", "tagline", "order", "slug"],
             columns=["name", "tagline", "order"], search=["name"], ordering=("order", "name"), slug_from="name",
             public_url=lambda o: f"/anime?category={o.slug}"),
    Resource("studios", "Studios", "Catalog", Studio, fields=["name", "is_animation_studio", "website", "slug"],
             columns=["name", "is_animation_studio"], search=["name"], filters=["is_animation_studio"],
             ordering=("name",), slug_from="name", synced=lambda o: o.anilist_id is not None),
    Resource(
        "characters", "Characters", "Characters", Character,
        fields=["name", "name_native", "alternative_names", "image", "gender", "age", "birth_year", "birth_month",
                "birth_day", "blood_type", "species", "description_raw", "slug"],
        columns=["name", "gender", "favourites"], search=["name", "name_native"], filters=[],
        ordering=("-favourites", "name"), lists=("alternative_names",), images=("image",), slug_from="name",
        public_url=lambda o: f"/characters/{o.slug}", synced=lambda o: o.anilist_id is not None,
        after_save=_character_derived,
        note="The biography uses AniList markup: lines like “__Height:__ 160 cm” become profile rows, and "
             "~!text!~ hides a spoiler.",
    ),
    Resource("cast", "Cast (who appears where)", "Characters", AnimeCharacter,
             fields=["anime", "character", "role", "order"], columns=["character", "anime", "role"],
             search=["character__name", "anime__title"], filters=["role", "anime", "character"],
             related={"anime": "anime", "character": "characters"}, select=("anime", "character")),
    Resource("voice-actors", "Voice actors", "Characters", VoiceActor,
             fields=["name", "name_native", "image", "language", "gender", "birth_year", "birth_month", "birth_day",
                     "home_town", "site_url", "slug"],
             columns=["name", "language"], search=["name", "name_native"], filters=["language"],
             ordering=("name",), images=("image",), slug_from="name", public_url=lambda o: f"/voice-actors/{o.slug}",
             synced=lambda o: o.anilist_id is not None),
    Resource("voice-roles", "Voice roles", "Characters", CharacterVoiceActor,
             fields=["character", "voice_actor", "anime", "role_notes"], columns=["character", "voice_actor", "anime"],
             search=["character__name", "voice_actor__name"], filters=["character", "voice_actor", "anime"],
             related={"character": "characters", "voice_actor": "voice-actors", "anime": "anime"},
             select=("character", "voice_actor", "anime")),
    Resource("relationships", "Relationships", "Curated", CharacterRelationship,
             fields=["from_character", "to_character", "relation_type", "label", "status", "is_spoiler",
                     "source_name", "source_url"],
             columns=["from_character", "label", "to_character", "status"],
             search=["from_character__name", "to_character__name", "label"],
             filters=["relation_type", "status", "is_spoiler", "from_character"],
             related={"from_character": "characters", "to_character": "characters"},
             select=("from_character", "to_character"),
             note="Confirmed means stated in the source. Use “interpretation” or “fan theory” for anything else; "
                  "the site labels them differently."),
    Resource("abilities", "Abilities", "Curated", CharacterAbility,
             fields=["character", "name", "category", "description", "limitations", *SOURCED],
             columns=["name", "character", "category"], search=["name", "character__name"],
             filters=["category", "character"], related={"character": "characters"}, select=("character",),
             note=SOURCED_NOTE + " Never enter numeric power levels."),
    Resource("facts", "Trivia & facts", "Curated", CharacterFact, fields=["character", "kind", "text", *SOURCED],
             columns=["character", "kind", "text"], search=["text", "character__name"], filters=["kind", "character"],
             related={"character": "characters"}, select=("character",), note=SOURCED_NOTE),
    Resource("quotes", "Quotes", "Curated", CharacterQuote,
             fields=["character", "text", "context", "anime", "episode", *SOURCED], columns=["character", "text"],
             search=["text", "character__name"], filters=["character"],
             related={"character": "characters", "anime": "anime"}, select=("character", "anime"), note=SOURCED_NOTE),
    Resource("award-editions", "Award editions", "Awards", AwardEdition,
             fields=["title", "year", "description", "voting_opens", "voting_closes", "slug"],
             columns=["title", "year", "voting_opens", "voting_closes"], search=["title"], ordering=("-year",),
             slug_from="title", public_url=lambda o: f"/awards/{o.slug}"),
    Resource("award-categories", "Award categories", "Awards", AwardCategory,
             fields=["edition", "name", "kind", "description", "eligibility", "order", "slug"],
             columns=["name", "edition", "kind"], search=["name"], filters=["edition", "kind"],
             ordering=("edition", "order"), related={"edition": "award-editions"}, select=("edition",),
             slug_from="name", note="Eligibility is shown to voters, so describe exactly how nominees were chosen."),
    Resource("award-nominations", "Award nominees", "Awards", AwardNomination,
             fields=["category", "anime", "character", "partner", "label", "order"],
             columns=["category", "anime", "character", "label"], search=["anime__title", "character__name", "label"],
             filters=["category"], ordering=("category", "order"),
             related={"category": "award-categories", "anime": "anime", "character": "characters",
                      "partner": "characters"},
             select=("category__edition", "anime", "character", "partner"),
             note="Anime categories take an anime; character categories a character; couples a character and a "
                  "partner; moments and songs an anime plus a label."),
    Resource("industry-awards", "Industry awards", "Awards", IndustryAward,
             fields=["organization", "ceremony", "year", "category", "result", "title", "anime", "recipients",
                     "source_name", "source_url", "notes"],
             columns=["year", "organization", "category", "title", "result"], search=["title", "organization", "category"],
             filters=["result", "organization"], ordering=("-year",), related={"anime": "anime"}, select=("anime",),
             note="Official awards only, each checked against the source linked here."),
    Resource("featured", "Staff picks", "Homepage", FeaturedItem,
             fields=["anime", "character", "headline", "blurb", "order", "starts_at", "ends_at"],
             columns=["anime", "character", "headline", "starts_at", "ends_at"], search=["headline", "anime__title",
                                                                                         "character__name"],
             ordering=("order", "-created_at"), related={"anime": "anime", "character": "characters"},
             select=("anime", "character"),
             note="Shown on the homepage under “Staff picks”, labelled as the team's choice. Pick an anime or a character."),
]
BY_KEY = {r.key: r for r in RESOURCES}


def unique_slug(model, text, scope=None, exclude_pk=None):
    base = (slugify(text) or model._meta.model_name)[:180]
    qs = model.objects.filter(**(scope or {}))
    if exclude_pk:
        qs = qs.exclude(pk=exclude_pk)
    slug, n = base, 2
    while qs.filter(slug=slug).exists():
        slug, n = f"{base}-{n}", n + 1
    return slug


class StringList(serializers.ListField):
    child = serializers.CharField(max_length=200)

    def __init__(self, **kwargs):
        super().__init__(child=serializers.CharField(max_length=200), max_length=30, required=False, **kwargs)


class ResourceSerializer(serializers.ModelSerializer):
    """Base for generated serializers: runs the model's own clean() and adds display labels."""

    resource = None

    def validate(self, attrs):
        model = self.Meta.model
        m2m = {f.name for f in model._meta.many_to_many}
        instance = copy.copy(self.instance) if self.instance else model()
        for key, value in attrs.items():
            if key not in m2m:
                setattr(instance, key, value)
        try:
            instance.clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict if hasattr(exc, "error_dict") else
                                              {"non_field_errors": exc.messages}) from exc
        return attrs

    def to_representation(self, obj):
        data = super().to_representation(obj)
        labels = {}
        for name in self.resource.related:
            f = obj._meta.get_field(name)
            if f.many_to_many:
                labels[name] = [str(x) for x in getattr(obj, name).all()]
            else:
                rel = getattr(obj, name)
                labels[name] = str(rel) if rel else None
        data["_title"] = str(obj)
        data["_labels"] = labels
        return data


_serializers = {}


def serializer_for(res):
    if res.key not in _serializers:
        meta = type("Meta", (), {"model": res.model, "fields": ["id", *res.fields]})
        attrs = {"Meta": meta, "resource": res}
        for name in res.lists:
            attrs[name] = StringList()
        for name in res.related:
            f = res.model._meta.get_field(name)
            if f.many_to_many:
                attrs[name] = serializers.PrimaryKeyRelatedField(many=True, required=False,
                                                                 queryset=f.related_model.objects.all())
        if "slug" in res.fields:
            attrs["slug"] = serializers.SlugField(max_length=res.model._meta.get_field("slug").max_length,
                                                  required=False, allow_blank=True,
                                                  help_text="Leave empty to create one from the name.")
        _serializers[res.key] = type(f"{res.model.__name__}DashboardSerializer", (ResourceSerializer,), attrs)
    return _serializers[res.key]


def describe(res):
    """Form schema for one resource, read by the frontend."""
    ser = serializer_for(res)()
    out = []
    for name in res.fields:
        f = ser.fields[name]
        mf = res.model._meta.get_field(name)
        item = {"name": name, "label": capfirst(str(mf.verbose_name)), "help": str(f.help_text or mf.help_text or ""),
                "required": bool(f.required)}
        if name in res.related:
            item.update(type="m2m" if mf.many_to_many else "fk", resource=res.related[name])
        elif name in res.lists:
            item["type"] = "list"
        elif isinstance(f, serializers.ChoiceField):
            item.update(type="choice", choices=[[k, str(v)] for k, v in f.choices.items()],
                        allow_blank=getattr(f, "allow_blank", False))
        elif isinstance(f, serializers.BooleanField):
            item["type"] = "boolean"
        elif isinstance(f, serializers.IntegerField):
            item.update(type="integer", min=f.min_value, max=f.max_value)
        elif isinstance(f, serializers.DecimalField):
            item["type"] = "decimal"
        elif isinstance(f, serializers.DateTimeField):
            item["type"] = "datetime"
        elif isinstance(f, serializers.DateField):
            item["type"] = "date"
        elif isinstance(f, serializers.URLField):
            item.update(type="url", image=name in res.images)
        elif isinstance(f, serializers.SlugField):
            item["type"] = "slug"
        else:
            item.update(type="text" if isinstance(mf, models.TextField) else "string")
        if getattr(f, "max_length", None):
            item["max_length"] = f.max_length
        if mf.has_default() and not callable(mf.default) and item["type"] not in ("fk", "m2m", "list"):
            item["default"] = mf.default
        out.append(item)
    return out


def search(res, qs, term):
    if not term:
        return qs
    cond = Q()
    for lookup in res.search:
        cond |= Q(**{f"{lookup}__icontains": term})
    return qs.filter(cond)


def apply_filters(res, qs, params):
    for name in res.filters:
        value = params.get(name)
        if value in (None, ""):
            continue
        f = res.model._meta.get_field(name)
        if isinstance(f, models.BooleanField):
            value = value in ("1", "true", "True")
        elif f.is_relation and not str(value).isdigit():
            continue
        qs = qs.filter(**{name: value})
    return qs


def filter_options(res):
    """Choices for choice/boolean filters (FK filters are set by links, e.g. 'abilities of this character')."""
    out = []
    for name in res.filters:
        f = res.model._meta.get_field(name)
        label = capfirst(str(f.verbose_name))
        if f.choices:
            out.append({"name": name, "label": label, "choices": [[k, str(v)] for k, v in f.choices]})
        elif isinstance(f, models.BooleanField):
            out.append({"name": name, "label": label, "choices": [["true", "Yes"], ["false", "No"]]})
        elif not f.is_relation:
            values = res.model.objects.exclude(**{name: ""}).values_list(name, flat=True).distinct().order_by(name)[:40]
            out.append({"name": name, "label": label, "choices": [[v, v] for v in values]})
        else:
            out.append({"name": name, "label": label, "resource": res.related.get(name)})
    return out
