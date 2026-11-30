# Source verification

## Rules applied

No invented sources, datasets, URLs or licences are used anywhere in the project. Where a source
could not be retrieved, the implementation says so and does not imply access.

## Reference websites

The brief named four visual references (Embers, Kage/ThreeUI, LITHO particle work, SAVARRA slats).
The implementation was authored from the brief's behavioural description.

- **Kage / ThreeUI source bundle — not retrieved.** Firecrawl MCP was unavailable in this
  environment and direct retrieval of the source bundle was not usable. No code, shader, model or
  asset from that reference exists in this repository. The spatial chapter is an original
  typographic composition. This limitation is repeated in `MASTER_SPEC.md`,
  `GRAPHICS_ARCHITECTURE.md` and `KNOWN_LIMITATIONS.md`.
- **Embers, LITHO, SAVARRA — behavioural reference only.** Timing ranges and interaction ideas
  came from the brief. No assets or code were copied. Any resemblance in technique (layered
  parallax, point-cloud morph, vertical slats) is generic and independently implemented.

## External data and services

- No external dataset was downloaded. Detection evidence and evaluation ground truth come from
  `backend/app/datasets/bench.py`, generated deterministically in this repository.
- No third-party API is called at runtime. The Copilot supports an optional OpenAI-compatible
  provider, but no key is configured and the default path is a local deterministic summariser.
- No package beyond the declared dependencies is required; the lockfile is `bun.lock` and Python
  requirements are pinned in `backend/requirements.txt`.

## Libraries

Frontend: React, React Router, TanStack Query, Zustand, Three.js, React Three Fiber, Drei, Lenis,
lucide-react, Tailwind CSS, Vite, TypeScript. Backend: FastAPI, Starlette, Pydantic, SQLAlchemy,
Alembic, OpenCV (headless), NumPy, bcrypt, pytest. Each is used under its own licence; no licence
files are vendored.

## Claims audit

- “Classical contour baseline” is accurate: the implementation uses OpenCV thresholding and
  contours, not a learned model.
- “Measured” means processed by this application from an uploaded file; it does not mean
  independently validated.
- “Verified delivery” requires a stored receiver receipt; the local receiver is clearly described
  as an in-process test channel.
- “Evaluation” refers only to the synthetic held-out benchmark, never to plant performance.

## Unresolved verification tasks

- Confirm the redistribution licence for the bundled `.woff2` fonts before publishing the
  repository (see `ASSET_PROVENANCE.md`).
- Confirm model/provider terms if the optional Copilot provider is enabled for a demo.
- If a licensed plant image set is later added, record its licence and replace the generated
  atmosphere imagery rather than mixing the two without labels.
