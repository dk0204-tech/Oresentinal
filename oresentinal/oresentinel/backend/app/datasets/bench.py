"""Deterministic synthetic bench scenes.

These images are generated locally, never downloaded. Each scene comes with exact
ground-truth boxes for the stones that were drawn, which makes the evaluation harness
real (the detector is measured against annotations, not against itself). The images are
synthetic bench scenes, not plant footage, and are labelled DEMO everywhere.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass

import cv2
import numpy as np

WIDTH = 1600
HEIGHT = 900


@dataclass
class Scene:
    image: np.ndarray
    objects: list[dict[str, float]]
    seed: int


def _conveyor_background(rng: random.Random) -> np.ndarray:
    canvas = np.zeros((HEIGHT, WIDTH, 3), dtype=np.uint8)
    base = 118 + rng.randint(-8, 8)
    canvas[:, :] = (base - 12, base - 6, base)
    # perspective: darker toward the top, lighter at the bottom lip
    for y in range(HEIGHT):
        factor = 0.55 + 0.45 * (y / HEIGHT)
        canvas[y, :, :] = np.clip(canvas[y, :, :] * factor, 0, 255).astype(np.uint8)
    # belt ribs
    for y in range(40, HEIGHT, 78):
        cv2.line(canvas, (0, y), (WIDTH, y + rng.randint(-4, 4)), (base - 40, base - 34, base - 28), 3)
        cv2.line(canvas, (0, y + 5), (WIDTH, y + 9), (base + 18, base + 22, base + 24), 1)
    # longitudinal seams
    for x in (260, 780, 1310):
        cv2.line(canvas, (x, 0), (x + rng.randint(-40, 40), HEIGHT), (base - 26, base - 22, base - 18), 2)
    # ore fines and dust
    noise = np.random.default_rng(rng.randint(0, 10**6)).normal(0, 9, (HEIGHT, WIDTH, 1))
    canvas = np.clip(canvas.astype(np.float32) + noise, 0, 255).astype(np.uint8)
    for _ in range(700):
        x, y = rng.randint(0, WIDTH - 1), rng.randint(0, HEIGHT - 1)
        r = rng.randint(1, 4)
        tone = base - rng.randint(20, 70)
        cv2.circle(canvas, (x, y), r, (tone, tone + 2, tone + 4), -1)
    # vignette
    ys, xs = np.mgrid[0:HEIGHT, 0:WIDTH]
    distance = np.sqrt(((xs - WIDTH / 2) / WIDTH) ** 2 + ((ys - HEIGHT / 2) / HEIGHT) ** 2)
    mask = np.clip(1.25 - distance * 1.15, 0.35, 1.0)[..., None]
    return np.clip(canvas.astype(np.float32) * mask, 0, 255).astype(np.uint8)


def _stone_polygon(cx: float, cy: float, radius: float, rng: random.Random) -> np.ndarray:
    points = 12 + rng.randint(0, 6)
    phase = rng.uniform(0, math.tau)
    angles = []
    for i in range(points):
        angle = phase + (i / points) * math.tau
        wobble = 1.0 + rng.uniform(-0.22, 0.22)
        angles.append((cx + math.cos(angle) * radius * wobble, cy + math.sin(angle) * radius * wobble * rng.uniform(0.82, 1.0)))
    return np.array(angles, dtype=np.int32)


def _draw_stone(canvas: np.ndarray, polygon: np.ndarray, rng: random.Random) -> None:
    shadow = polygon + np.array([14, 20], dtype=np.int32)
    cv2.fillPoly(canvas, [shadow], (46, 48, 50))
    mask = np.zeros((HEIGHT, WIDTH), dtype=np.uint8)
    cv2.fillPoly(mask, [polygon], 255)
    x, y, w, h = cv2.boundingRect(polygon)
    tone = rng.randint(30, 62)
    stone = np.zeros_like(canvas)
    stone[:, :] = (tone, tone + 3, tone + 6)
    # lit facet from the upper left
    for step in range(6):
        offset = int(step * max(w, h) * 0.05)
        grad = tone + 30 - step * 4
        shifted = polygon + np.array([-offset + 4, -offset + 4], dtype=np.int32)
        cv2.polylines(stone, [shifted], True, (grad, grad + 4, grad + 6), 3)
    # mineral speckle
    speck = np.random.default_rng(rng.randint(0, 10**6)).normal(0, 13, (HEIGHT, WIDTH, 1))
    stone = np.clip(stone.astype(np.float32) + speck, 0, 255).astype(np.uint8)
    for _ in range(int(w * h / 900)):
        px = rng.randint(max(0, x), min(WIDTH - 1, x + w))
        py = rng.randint(max(0, y), min(HEIGHT - 1, y + h))
        if mask[py, px]:
            cv2.circle(stone, (px, py), 1, (rng.randint(70, 110),) * 3, -1)
    canvas[mask > 0] = stone[mask > 0]


def make_scene(seed: int, stones: int | None = None) -> Scene:
    rng = random.Random(seed)
    canvas = _conveyor_background(rng)
    count = stones if stones is not None else rng.randint(2, 4)
    objects: list[dict[str, float]] = []
    placed: list[tuple[float, float, float]] = []
    attempts = 0
    while len(objects) < count and attempts < 200:
        attempts += 1
        radius = rng.choice([rng.randint(70, 110), rng.randint(120, 165), rng.randint(190, 240)])
        cx = rng.uniform(radius + 30, WIDTH - radius - 30)
        cy = rng.uniform(radius + 40, HEIGHT - radius - 30)
        if any(math.hypot(cx - px, cy - py) < (radius + pr) * 0.92 for px, py, pr in placed):
            continue
        polygon = _stone_polygon(cx, cy, radius, rng)
        _draw_stone(canvas, polygon, rng)
        placed.append((cx, cy, radius))
        x, y, w, h = cv2.boundingRect(polygon)
        major = float(max(w, h))
        objects.append(
            {
                "x": float(x),
                "y": float(y),
                "w": float(w),
                "h": float(h),
                "major_axis_px": round(major, 1),
                "label": "oversized_material",
            }
        )
    return Scene(image=canvas, objects=objects, seed=seed)


def encode_jpeg(image: np.ndarray, quality: int = 92) -> bytes:
    ok, buffer = cv2.imencode(".jpg", image, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        raise RuntimeError("Could not encode synthetic scene")
    return buffer.tobytes()
