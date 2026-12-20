"""Several photos of one report -> one PDF.

A report has one document, so photographed pages are joined before they are stored. Each photo gets
the same checks as a single upload. Big photos are made smaller, down to what reading needs, so a
long report still fits the upload limit. The same photos in the same order always give the same
bytes, which keeps the duplicate check working.
"""

import io
import time
from collections.abc import Sequence
from typing import BinaryIO

from PIL import Image, ImageOps

from app.core.errors import APIError
from app.services.file_validation import PDF, read_and_validate, unsupported
from app.services.ocr_service import MIN_LONG_SIDE  # importing it also sets the safe image size limit

MAX_PAGES = 30
PAGE_DPI = 300  # the OCR default: rendering a page gives the photo back pixel for pixel
# (longest side in pixels, JPEG quality), best first. Reading scales smaller pages up to MIN_LONG_SIDE.
SIZES = ((3000, 85), (MIN_LONG_SIDE, 80), (MIN_LONG_SIDE, 65), (2000, 60))
FIXED_DATE = time.gmtime(0)


def _photo(data: bytes, page: int) -> Image.Image:
    """The photo upright, in RGB, no larger than the biggest size."""
    longest = SIZES[0][0]
    try:
        with Image.open(io.BytesIO(data), formats=("JPEG", "PNG")) as image:
            image.draft("RGB", (longest, longest))  # JPEG only: decode a big photo at a smaller size
            upright = ImageOps.exif_transpose(image)
            if upright.mode not in ("RGB", "L"):  # transparent areas become white paper
                rgba = upright.convert("RGBA")
                upright = Image.new("RGB", rgba.size, "white")
                upright.paste(rgba, mask=rgba.getchannel("A"))
            upright = upright.convert("RGB")
            upright.thumbnail((longest, longest), Image.Resampling.LANCZOS)
            return upright
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise APIError(
            422, "unreadable_photo", f"Page {page} can't be opened. Take the photo again or choose another one."
        ) from exc


def _fits(photo: Image.Image, budget: int) -> tuple[Image.Image, int]:
    """The best size of SIZES whose JPEG is at most ``budget`` bytes, or the smallest one."""
    for longest, quality in SIZES:
        photo.thumbnail((longest, longest), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        photo.save(out, "JPEG", quality=quality)
        if out.tell() <= budget:
            break
    return photo, quality


def merge(files: Sequence[tuple[BinaryIO, str | None]], max_bytes: int) -> tuple[bytes, str]:
    """(PDF, file name) with one page per photo, in the given order. One photo is in memory at a time."""
    if not files:
        raise APIError(422, "no_pages", "Add at least one page.")
    if len(files) > MAX_PAGES:
        raise APIError(422, "too_many_pages", f"A report can have up to {MAX_PAGES} photos.")
    budget = max_bytes * 9 // 10 // len(files)  # leaves room for the PDF's own data
    out = io.BytesIO()
    for page, (stream, filename) in enumerate(files, 1):
        photo = read_and_validate(stream, filename, max_bytes)
        if photo.kind is PDF:
            raise unsupported("Only JPG or PNG photos can be joined. Upload a PDF on its own.")
        image, quality = _fits(_photo(photo.data, page), budget)
        image.save(out, "PDF", append=page > 1, resolution=PAGE_DPI, quality=quality,
                   creationDate=FIXED_DATE, modDate=FIXED_DATE)
    return out.getvalue(), f"report-{len(files)}-pages.pdf"
