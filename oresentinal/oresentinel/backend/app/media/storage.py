"""Durable object storage for uploaded media.

Every file is written to the local media directory first, so the detection pipeline,
the evaluation harness and ``FileResponse`` keep using plain filesystem paths. When
Supabase Storage is configured, each stored file is also uploaded, and a file that is
missing locally is fetched back on demand.

That combination keeps uploads durable on hosts with an ephemeral filesystem (a free
Render web service, for example) without changing how media is addressed in the
database: the stored key stays ``detections/<sha>.png`` or ``videos/<sha>.mp4``.
"""

from __future__ import annotations

import logging
import mimetypes
from pathlib import Path
from urllib.parse import quote

import httpx

from app.core.config import get_settings

logger = logging.getLogger("oresentinel.storage")

CONTENT_TYPES = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
    ".webm": "video/webm",
    ".json": "application/json",
    ".csv": "text/csv",
}


def storage_configured() -> bool:
    settings = get_settings()
    return bool(settings.supabase_url and settings.supabase_service_key)


def content_type_for(relative_path: str) -> str:
    suffix = Path(relative_path).suffix.lower()
    return CONTENT_TYPES.get(suffix) or mimetypes.guess_type(relative_path)[0] or "application/octet-stream"


def _base_url() -> str:
    settings = get_settings()
    return (settings.supabase_url or "").rstrip("/")


def _object_url(relative_path: str, *, download: bool = False) -> str:
    settings = get_settings()
    bucket = settings.supabase_storage_bucket
    key = quote(relative_path.lstrip("/"), safe="/")
    prefix = "object/authenticated" if download else "object"
    return f"{_base_url()}/storage/v1/{prefix}/{bucket}/{key}"


def _headers(extra: dict[str, str] | None = None) -> dict[str, str]:
    settings = get_settings()
    key = settings.supabase_service_key or ""
    headers = {"Authorization": f"Bearer {key}", "apikey": key}
    if extra:
        headers.update(extra)
    return headers


def local_path(relative_path: str) -> Path:
    """Resolve a media key inside the media directory, rejecting traversal."""
    settings = get_settings()
    root = settings.media_dir.resolve()
    candidate = (settings.media_dir / relative_path).resolve()
    if root not in candidate.parents and candidate != root:
        from app.core.errors import InvalidInput

        raise InvalidInput("Invalid media path.")
    return candidate


def put(relative_path: str, data: bytes) -> bool:
    """Upload bytes to object storage. Returns False when storage is not configured.

    Upload failures are logged, not raised: the local copy remains authoritative for the
    current request, and losing the remote copy must not fail an analysis.
    """
    if not storage_configured():
        return False
    settings = get_settings()
    headers = _headers(
        {
            "Content-Type": content_type_for(relative_path),
            "x-upsert": "true",
            "cache-control": "3600",
        }
    )
    try:
        with httpx.Client(timeout=settings.supabase_storage_timeout) as client:
            response = client.post(_object_url(relative_path), content=data, headers=headers)
        if response.status_code in (200, 201):
            return True
        logger.warning(
            "Supabase Storage upload failed for %s (%s): %s",
            relative_path,
            response.status_code,
            response.text[:200],
        )
    except httpx.HTTPError as exc:
        logger.warning("Supabase Storage upload error for %s: %s", relative_path, exc)
    return False


def ensure_local(relative_path: str) -> Path | None:
    """Return a local path for a media key, downloading from object storage if needed."""
    target = local_path(relative_path)
    if target.is_file():
        return target
    if not storage_configured():
        return None
    settings = get_settings()
    try:
        with httpx.Client(timeout=settings.supabase_storage_timeout) as client:
            response = client.get(_object_url(relative_path, download=True), headers=_headers())
        if response.status_code != 200:
            logger.info(
                "Media missing from object storage: %s (%s)", relative_path, response.status_code
            )
            return None
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(response.content)
        return target
    except httpx.HTTPError as exc:
        logger.warning("Supabase Storage download error for %s: %s", relative_path, exc)
        return None
