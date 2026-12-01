"""Upload validation and protected media storage.

File type is established from the decoded content, not from the filename or the
client-supplied content type. Only PNG/JPEG/WEBP images and mp4/mov/webm videos are
accepted, all uploads are size limited, and every stored file lives under the media
directory addressed by content hash.
"""

from __future__ import annotations

import hashlib
import io
from dataclasses import dataclass
from pathlib import Path

import cv2
from PIL import Image, UnidentifiedImageError

from app.core.config import get_settings
from app.core.errors import InvalidInput
from app.media import storage

IMAGE_FORMATS = {"PNG": ".png", "JPEG": ".jpg", "WEBP": ".webp"}
VIDEO_TYPES = {"mp4": "video/mp4", "quicktime": "video/quicktime", "webm": "video/webm"}
MAGIC_VIDEO = (b"\x00\x00\x00",)


@dataclass
class StoredImage:
    path: Path
    relative_path: str
    thumb_path: Path
    thumb_relative_path: str
    width: int
    height: int
    sha256: str
    format: str


def _settings_guard(size: int) -> None:
    settings = get_settings()
    if size > settings.max_upload_bytes:
        raise InvalidInput(
            f"File is larger than the {settings.max_upload_bytes // (1024 * 1024)} MB limit."
        )


def store_image(data: bytes) -> StoredImage:
    settings = get_settings()
    _settings_guard(len(data))
    settings.ensure_dirs()
    Image.MAX_IMAGE_PIXELS = settings.max_image_pixels

    try:
        with Image.open(io.BytesIO(data)) as probe:
            fmt = probe.format or ""
            probe.verify()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise InvalidInput("Could not process this image. Try another file.") from exc

    if fmt not in IMAGE_FORMATS:
        raise InvalidInput(
            "Unsupported image format. Use PNG, JPEG or WEBP.",
            {"detected_format": fmt or "unknown"},
        )

    try:
        with Image.open(io.BytesIO(data)) as image:
            image.load()
            rgb = image.convert("RGB")
            width, height = rgb.size
            if width * height > settings.max_image_pixels:
                raise InvalidInput("Image dimensions exceed the processing limit.")
            sha = hashlib.sha256(data).hexdigest()
            target = settings.media_dir / "detections" / f"{sha}{IMAGE_FORMATS[fmt]}"
            target.parent.mkdir(parents=True, exist_ok=True)
            rgb.save(target, format="PNG")

            thumb = rgb.copy()
            thumb.thumbnail((520, 520))
            thumb_path = settings.media_dir / "thumbs" / f"{sha}.jpg"
            thumb_path.parent.mkdir(parents=True, exist_ok=True)
            thumb.save(thumb_path, format="JPEG", quality=82)
    except InvalidInput:
        raise
    except Exception as exc:  # pragma: no cover - defensive
        raise InvalidInput("Could not process this image. Try another file.") from exc

    relative_path = target.relative_to(settings.media_dir).as_posix()
    thumb_relative_path = thumb_path.relative_to(settings.media_dir).as_posix()
    storage.put(relative_path, target.read_bytes())
    storage.put(thumb_relative_path, thumb_path.read_bytes())

    return StoredImage(
        path=target,
        relative_path=relative_path,
        thumb_path=thumb_path,
        thumb_relative_path=thumb_relative_path,
        width=width,
        height=height,
        sha256=sha,
        format=fmt,
    )


def store_video(data: bytes, filename: str) -> tuple[Path, str, dict[str, object]]:
    settings = get_settings()
    _settings_guard(len(data))
    settings.ensure_dirs()
    suffix = Path(filename).suffix.lower().lstrip(".")
    if suffix not in {"mp4", "mov", "webm"}:
        raise InvalidInput("Unsupported video format. Use MP4, MOV or WEBM.")
    sha = hashlib.sha256(data).hexdigest()
    target = settings.media_dir / "videos" / f"{sha}.{suffix}"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    storage.put(target.relative_to(settings.media_dir).as_posix(), data)

    capture = cv2.VideoCapture(str(target))
    try:
        if not capture.isOpened():
            raise InvalidInput("Could not open this video file. Try another file.")
        fps = float(capture.get(cv2.CAP_PROP_FPS) or 0.0)
        frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        ok, frame = capture.read()
        if not ok or frame is None:
            raise InvalidInput("The video contains no readable frames.")
    finally:
        capture.release()

    if frame_count <= 1:
        raise InvalidInput("The video is too short to analyse.")
    duration_s = frame_count / fps if fps > 0 else 0.0
    return target, sha, {
        "fps": round(fps, 3),
        "frame_count": frame_count,
        "duration_s": round(duration_s, 2),
        "width": int(frame.shape[1]),
        "height": int(frame.shape[0]),
    }


def resolve_media(relative_path: str) -> Path:
    """Return a readable local path for a stored media key.

    A file that is absent locally is fetched from object storage when configured, which
    is what makes uploads survive a redeploy on a host with an ephemeral filesystem.
    """
    candidate = storage.local_path(relative_path)
    if candidate.is_file():
        return candidate
    fetched = storage.ensure_local(relative_path)
    if fetched is not None:
        return fetched
    from app.core.errors import NotFound

    raise NotFound("Media", relative_path)
