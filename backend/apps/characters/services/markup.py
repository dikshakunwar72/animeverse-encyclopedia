"""
Parse AniList character descriptions.

AniList descriptions are a light markdown dialect:
- Leading "attribute" lines written by AniList editors, e.g. ``__Height:__ 149 cm``
- ``[text](url)`` links, ``__bold__`` / ``_italic_``, ``<br>`` and other bits of HTML
- ``~!spoiler!~`` blocks, which may span several paragraphs

We turn that into plain data the frontend can render safely (no HTML is ever
passed through):

    attributes = [{"label": "Height", "segments": [...], "spoiler": False}, ...]
    paragraphs = [[{"text": "...", "spoiler": False, "anilist_character": 12}, ...], ...]
"""

import html
import re

ATTR_RE = re.compile(r"^\s*(~!)?\s*(?:__|\*\*)(?P<label>[^_*\n]{1,40}?)(?::\s*(?:__|\*\*)|(?:__|\*\*)\s*:)\s*(?P<value>.*?)\s*(!~)?\s*$")
LINK_RE = re.compile(r"\[([^\]]+)\]\((https?://[^)\s]+)\)")
CHAR_URL_RE = re.compile(r"anilist\.co/character/(\d+)")
SPOILER_SPLIT_RE = re.compile(r"(~!.*?!~)", re.S)


def _plain(text):
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.I)
    text = re.sub(r"<[^>]+>", "", text)
    text = re.sub(r"(\*\*|__)(.+?)\1", r"\2", text)
    text = re.sub(r"(?<![\w])_(?!\s)(.+?)(?<!\s)_(?![\w])", r"\1", text)
    text = text.replace("~~~", "")
    return html.unescape(text)


def inline_segments(text, spoiler=False):
    """Split text into plain and link segments."""
    segments, pos = [], 0
    for m in LINK_RE.finditer(text):
        if m.start() > pos:
            segments.append({"text": _plain(text[pos:m.start()]), "spoiler": spoiler})
        seg = {"text": _plain(m.group(1)), "spoiler": spoiler}
        char = CHAR_URL_RE.search(m.group(2))
        if char:
            seg["anilist_character"] = int(char.group(1))
        else:
            seg["href"] = m.group(2)
        segments.append(seg)
        pos = m.end()
    if pos < len(text):
        segments.append({"text": _plain(text[pos:]), "spoiler": spoiler})
    return [s for s in segments if s["text"]]


def segments_text(segments):
    return "".join(s["text"] for s in segments).strip()


def parse_description(raw):
    """Return (attributes, paragraphs)."""
    if not raw:
        return [], []
    text = raw.replace("\r\n", "\n").strip()

    # 1. Leading attribute lines (they may be separated by single newlines or <br>)
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.I)
    attributes, lines = [], text.split("\n")
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if not line:
            i += 1
            if attributes:
                break
            continue
        m = ATTR_RE.match(line)
        if not m:
            break
        spoiler = bool(m.group(1)) or ("~!" in line and "!~" in line)
        value = m.group("value").replace("~!", "").replace("!~", "").strip()
        segs = inline_segments(value, spoiler)
        if segs:
            attributes.append({"label": _plain(m.group("label")).strip(), "segments": segs, "spoiler": spoiler})
        i += 1
    body = "\n".join(lines[i:]).strip()

    # 2. Body paragraphs with spoiler chunks (which can cross paragraph breaks)
    paragraphs, current = [], []
    for chunk in SPOILER_SPLIT_RE.split(body):
        if not chunk:
            continue
        spoiler = chunk.startswith("~!") and chunk.endswith("!~")
        if spoiler:
            chunk = chunk[2:-2]
        pieces = re.split(r"\n+", chunk)
        for n, piece in enumerate(pieces):
            if n > 0 and current:
                paragraphs.append(current)
                current = []
            current.extend(inline_segments(piece, spoiler))
    if current:
        paragraphs.append(current)
    paragraphs = [p for p in paragraphs if segments_text(p)]
    return attributes, paragraphs


def find_attribute(attributes, *labels):
    wanted = {l.lower() for l in labels}
    for attr in attributes:
        if attr["label"].lower() in wanted:
            return attr
    return None


def first_int(text):
    m = re.search(r"\d+", text or "")
    return int(m.group()) if m else None
