from __future__ import annotations

import os
import pathlib
import tempfile

TMP = pathlib.Path(tempfile.mkdtemp(prefix="oresentinel-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(TMP / 'test.db').as_posix()}"
os.environ["MEDIA_DIR"] = str(TMP / "media")
os.environ["EXPORTS_DIR"] = str(TMP / "exports")
os.environ["ENVIRONMENT"] = "test"
os.environ["DEMO_PASSWORD"] = "TestPass#1"
os.environ["DEMO_ADMIN_EMAIL"] = "admin@test.local"
os.environ["DEMO_ANALYST_EMAIL"] = "analyst@test.local"
os.environ["DEMO_VIEWER_EMAIL"] = "viewer@test.local"
os.environ["QUEUE_MAX_ATTEMPTS"] = "3"
os.environ.pop("COPILOT_API_KEY", None)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core.db import Base, SessionLocal, engine  # noqa: E402
from app.core.security import hash_password, reset_rate_limits  # noqa: E402
from app.datasets.bench import HEIGHT, WIDTH, encode_jpeg, make_scene  # noqa: E402
from app.main import app  # noqa: E402
from app.models.entities import (  # noqa: E402
    CalibrationProfile,
    DataOrigin,
    EquipmentProfile,
    MaterialSource,
    Role,
    User,
    VerificationStatus,
)

PASSWORD = "TestPass#1"
EMAILS = {
    "admin": "admin@test.local",
    "analyst": "analyst@test.local",
    "viewer": "viewer@test.local",
}


@pytest.fixture(autouse=True)
def clean_database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    reset_rate_limits()
    yield


@pytest.fixture
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def base(db):
    users = {}
    for key, email in EMAILS.items():
        role = {
            "admin": Role.ADMINISTRATOR,
            "analyst": Role.ANALYST,
            "viewer": Role.VIEWER,
        }[key]
        user = User(email=email, name=key.title(), role=role.value, password_hash=hash_password(PASSWORD))
        db.add(user)
        users[key] = user
    db.flush()

    source = MaterialSource(code="BENCH", name="Bench source", kind="camera", location="Bench")
    db.add(source)
    db.flush()

    equipment = EquipmentProfile(
        code="GYR-01",
        name="Primary Gyratory #1",
        kind="gyratory",
        warning_threshold_mm=680,
        max_threshold_mm=800,
        threshold_source="Test configuration",
    )
    jaw = EquipmentProfile(
        code="JAW-02",
        name="Primary Jaw #2",
        kind="jaw",
        warning_threshold_mm=640,
        max_threshold_mm=750,
        threshold_source="Test configuration",
    )
    db.add_all([equipment, jaw])
    db.flush()

    calibration = CalibrationProfile(
        code="CAL-OK",
        name="Bench 1600x900",
        source_id=source.id,
        method="reference_object",
        px_per_mm=0.55,
        image_width=WIDTH,
        image_height=HEIGHT,
        uncertainty_pct=4.0,
        verification_status=VerificationStatus.UNVERIFIED.value,
        data_origin=DataOrigin.DEMO.value,
    )
    mismatch = CalibrationProfile(
        code="CAL-1920",
        name="Legacy 1920x1080",
        source_id=source.id,
        method="camera_matrix",
        px_per_mm=1.45,
        image_width=1920,
        image_height=1080,
        uncertainty_pct=12.0,
        verification_status=VerificationStatus.UNVERIFIED.value,
        data_origin=DataOrigin.UNKNOWN.value,
    )
    db.add_all([calibration, mismatch])
    db.commit()
    for row in (equipment, jaw, calibration, mismatch, source):
        db.refresh(row)
    return {
        "users": users,
        "equipment": equipment,
        "jaw": jaw,
        "source": source,
        "calibration": calibration,
        "mismatch": mismatch,
    }


def login(client: TestClient, role: str = "analyst") -> TestClient:
    response = client.post(
        "/api/v1/auth/login", json={"email": EMAILS[role], "password": PASSWORD}
    )
    assert response.status_code == 200, response.text
    return client


def scene_bytes(seed: int = 13) -> bytes:
    return encode_jpeg(make_scene(seed).image)


def upload_scene(
    client: TestClient,
    base,
    *,
    seed: int = 13,
    calibration_id: int | None = None,
    equipment_id: int | None = None,
):
    files = {"image": ("scene.jpg", scene_bytes(seed), "image/jpeg")}
    data = {
        "equipment_id": str(equipment_id or base["equipment"].id),
        "algorithm": "classical_contour_v1",
    }
    if calibration_id is not None:
        data["calibration_profile_id"] = str(calibration_id)
    return client.post("/api/v1/detection/analyze", files=files, data=data)
