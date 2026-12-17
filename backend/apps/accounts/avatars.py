"""Avatar processing: every upload is decoded, checked and re-encoded, so the
stored file is always a small square WebP with no metadata (EXIF, GPS)."""
import io
import uuid

from django.conf import settings
from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}
MAX_PIXELS = 40_000_000
SIZE = 320


class AvatarError(ValueError):
    pass


def process_avatar(upload):
    if upload.size > settings.AVATAR_MAX_BYTES:
        raise AvatarError(f"The image must be {settings.AVATAR_MAX_BYTES // (1024 * 1024)} MB or smaller.")
    data = upload.read()
    try:
        with Image.open(io.BytesIO(data)) as probe:
            fmt = probe.format
            if probe.width * probe.height > MAX_PIXELS:
                raise AvatarError("The image dimensions are too large.")
            probe.verify()
        if fmt not in ALLOWED_FORMATS:
            raise AvatarError("Use a JPEG, PNG, WebP or GIF image.")
        with Image.open(io.BytesIO(data)) as img:
            img.seek(0)  # first frame of animated images
            img = ImageOps.exif_transpose(img)
            img = img.convert("RGBA" if img.mode in ("RGBA", "LA", "P") else "RGB")
            img = ImageOps.fit(img, (SIZE, SIZE), Image.Resampling.LANCZOS)
            out = io.BytesIO()
            img.save(out, "WEBP", quality=86, method=6)
    except AvatarError:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as exc:
        raise AvatarError("That file is not a readable image.") from exc
    return ContentFile(out.getvalue(), name=f"{uuid.uuid4().hex}.webp")
