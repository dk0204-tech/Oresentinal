from __future__ import annotations

from fastapi import APIRouter

from app.api.routes import (
    alerts,
    analytics,
    auth,
    copilot,
    detection,
    health,
    incidents,
    plant,
    risk,
    workspace,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(plant.router)
api_router.include_router(detection.router)
api_router.include_router(risk.router)
api_router.include_router(incidents.router)
api_router.include_router(alerts.router)
api_router.include_router(analytics.router)
api_router.include_router(health.router)
api_router.include_router(copilot.router)
api_router.include_router(workspace.router)
