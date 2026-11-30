# Asset provenance

## Generated imagery

Four industrial images were generated in this session with the Freebuff image generation tool for
art direction and interface atmosphere. They are not photographs of any real plant, and they are
never used as detection evidence.

| File | Dimensions | Use | Origin |
| --- | --- | --- | --- |
| `frontend/public/assets/industrial/hall.jpg` | 1392×752 | Landing hero background | AI-generated in-session |
| `frontend/public/assets/industrial/crusher.jpg` | 1392×752 | Atmosphere / fallback imagery | AI-generated in-session |
| `frontend/public/assets/industrial/ore-conveyor.jpg` | 1248×832 | Vertical slat material study | AI-generated in-session |
| `frontend/public/assets/industrial/ore-macro.jpg` | 1248×832 | Sign-in backdrop, foreground ore texture | AI-generated in-session |

No licence is asserted beyond use inside this prototype. The generation prompts are not stored;
the images are not presented as factual depictions. If the project is published, replace them with
properly licensed photography or document the generator's terms.

## Screenshots

Five screenshots were captured from the running application at 1440×900 on 30 November 2026 and
are stored in `frontend/public/assets/shots/`:

- `dashboard.png`
- `detection.png` (run `run_20261130_9f27c047`)
- `risk.png`
- `incidents.png` (incident `INC-2026-0005`)
- `analytics.png`

They show seeded demonstration data, which is labelled `DEMO` inside the application. They are not
composites and were not retouched.

## Benchmark imagery

`backend/app/datasets/bench.py` generates 1600×900 synthetic conveyor scenes deterministically from
a seed. They contain no third-party imagery and are licensed as part of this repository. Their
annotations define the held-out evaluation set (`DS-BENCH-01`).

## Fonts

Bundled as `.woff2` in `frontend/public/assets/fonts/`:

- Archivo (variable)
- Onest (variable)
- IBM Plex Mono (400, 500)
- Cormorant (300 italic)

They are open-source typefaces, but the licence texts were not vendored with the files. **Before
redistributing this repository, add the corresponding SIL Open Font License files and confirm the
source.** This is recorded as an open task in `SOURCE_VERIFICATION.md`.

## Brand mark

`frontend/public/assets/brand/emblem.svg` is an original vector mark authored for this project. It
is not derived from Tata Steel or any other company's identity, and the prototype is not presented
as an official Tata Steel product.

## Third-party code

All runtime libraries are installed from their package registries. No minified vendor bundle,
icon set or shader was copied into `src/` from a reference site.
