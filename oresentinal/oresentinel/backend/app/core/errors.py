from __future__ import annotations

import logging
from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse

logger = logging.getLogger("oresentinel")


class AppError(Exception):
    """Consistent application error surfaced as {error:{code,message,details}}."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details or {}


class NotFound(AppError):
    def __init__(self, what: str, identifier: str | int) -> None:
        super().__init__(404, "NOT_FOUND", f"{what} not found.", {"identifier": str(identifier)})


class Forbidden(AppError):
    def __init__(self, message: str = "You do not have permission to perform this action.") -> None:
        super().__init__(403, "FORBIDDEN", message)


class InvalidInput(AppError):
    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(422, "INVALID_INPUT", message, details)


def register_error_handlers(app) -> None:  # type: ignore[no-untyped-def]
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": {"code": exc.code, "message": exc.message, "details": exc.details}},
        )

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": "The request could not be completed.",
                    "details": {},
                }
            },
        )
