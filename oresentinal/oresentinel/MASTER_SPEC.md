# OreSentinel AI — Master Specification

Product: **OreSentinel AI** — industrial boulder detection, crusher risk assessment,
detection-system evaluation and downtime analytics research prototype.
Context: Tata Steel Women of Mettle 2026 — "Mitigation of plant crusher downtime by
evaluating / assessment of Boulder detection system analytics."

This file is the durable source of truth for the build. It condenses the original
master build directive section by section. When context is lost, read this file and
`PROGRESS.md`, then continue.

---

## 1. Purpose and scope

Oversized material entering a crusher can cause interruptions and downtime. Detecting
oversized material alone does not prove a detection system is effective. The product
must evaluate the **whole chain**:

Material observation → Detection → Measurement → Risk assessment → Alert record →
Human review → Intervention record → Operational outcome → Downtime analysis →
System improvement.

Five intelligence domains:
1. Visual perception and material measurement.
2. Equipment-specific risk assessment.
3. Incident and response management.
4. Detection performance and reliability analytics.
5. Evidence-grounded decision assistance.

Hard limits: it is a human-reviewed decision-support research prototype. It is **not**
a certified industrial safety system, not an autonomous crusher controller, not a
verified live plant deployment. It must not connect to physical machinery, issue
control commands, or modify safety interlocks.

## 2. Product standard

Three equally important objectives:
- **Visual excellence** — landing page of award-caliber cinematic quality; application
  resembling premium scientific/industrial software.
- **Genuine functionality** — every supported interaction talks to real services; no
  decorative frontend standing in for backend behaviour; no dead controls.
- **Scientific credibility** — every measurement has a source, every metric a documented
  calculation, every simulated result a visible identity, every unsupported conclusion
  unavailable or explicitly uncertain. Never invent accuracy, confirmed downtime
  avoidance, alert delivery, or equipment telemetry.

Greenfield build in a new subdirectory (`oresentinel/`). Maintain `AGENTS.md`,
`MASTER_SPEC.md`, `IMPLEMENTATION_PLAN.md`, `PROGRESS.md`, `ARCHITECTURE.md`; update
`PROGRESS.md` after each phase with completed work, modified files, decisions, executed
tests, real results, remaining tasks, blockers, next step.

## 3. Four creative references (one cohesive experience)

- **A — Embers Foundry (opening):** monumental full-screen scene, oversized typography
  behind foreground objects, genuine occlusion, cinematic zoom-out, masked text
  entrances, reversible camera movement, staggered typography, asymmetric composition.
  Timing targets: scene scale ~1.3→1 over 1.35s; foreground formations enter over ~1.7s;
  nav reveals at ~100ms intervals; headline/support enter through opposing masks;
  wordmark characters reveal individually; camera transition begins ~550ms after a
  chapter transition and lasts ~1.7s; full chapter transition ~2.3s.
- **B — KageLandingPage (ThreeUI):** immersive spatial storytelling, authored
  environmental composition, depth, camera progression, atmospheric layers, responsive
  scene composition. Reference URL https://threeui.com/landing-pages/kage.html and
  registered bundle https://threeui.com/source-code/kage-landing-page.json
  (expected canonical HTML SHA-256 `c8e06b90397ac246baf0ab6f32f5f6b570acc6fe03c7009f711b579fb72d9f49`).
  Verify hashes/licensing before incorporating source. **Status: external source not
  retrieved in this environment (no Firecrawl MCP available; direct fetch returned
  no usable source bundle). An original industrial 3D environment was authored instead.**
  See `docs/research/SOURCE_VERIFICATION.md`.
- **C — LITHO (material transformation):** persistent GPU particle field (60k high /
  ~25k balanced / 8–15k low), GPU shape interpolation, disintegration and reassembly,
  pointer repulsion, camera parallax, ambient dust, grain, outlined typography,
  scroll reveals, marquees with hover deceleration. Four recognisable formations are
  mandatory (ore boulder, scanned boulder, crusher assembly, data structure).
- **D — SAVARRA (analytical/showcase chapters):** brightness-driven vertical-slat
  shader, scroll-controlled cinematic imagery, oversized shader wordmarks, progressive
  draw-in, dark/light editorial contrast, character-level illumination, asymmetric
  composition, magnetic hover, cinematic panel reveals.

Rule: Embers defines the opening, Kage the industrial world (authored originally here),
LITHO the material transformation, SAVARRA the analytical chapters. Never run all
expensive effects simultaneously.

## 4. Art direction — "THE IRON MONOLITH" (internal name)

Raw iron ore, graphite, oxidized metal, brushed steel, copper illumination,
architectural photography, precision optics, industrial processing, scientific
visualization, editorial design. Avoid cyberpunk, random blue/purple gradients, neon,
generic AI illustration, glassmorphism, rounded-card grids, glowing borders, meaningless
HUD decoration, dashboard templates, icon overuse.

Tokens (refine in browser):
Void #080908, Obsidian #0C0B0A, Graphite #111416, Steel #1A1F22, Elevated #23292D,
Border #343D42, Mineral white #EEE7DD, Muted #A8A6A0, Copper #D28C5B, Burnished #A85D39,
Amber #E6AF73, Sandstone #E6DED0, Dark ink #211C17.
Semantic: Critical #EF5350, Warning #E8B34B, Healthy #48B88B, Info #75A9C5, Unknown #899096.
Copper illumination must never be confusable with a warning state.

Typography: Archivo Variable (monumental), Syncopate (wordmark accents if used), Onest
or Inter (application), IBM Plex Mono (measurements/identifiers), Cormorant Garamond
(selected editorial). Limited coherent combination, locally bundled, accessible text
alternatives for canvas typography.

## 5. Copy rules

Suggested hero: "Built to see what others miss." Support: "Spot oversized material.
Assess the risk. Understand what causes downtime." Buttons: "Open workspace", "Explore".
Other headings available: A closer look. / Reading the rock. / Before the crusher. /
Every second counts. / Keep the plant moving. Use selectively.

Navigation: Overview, Detection, Risk analysis, Incidents, Analytics, Copilot,
System health, Settings.

Terminology: Recent detections, Equipment, Size, Calibration, Risk level, Processing
time, Pending review, Alert history, Downtime, Cost calculator, Image viewer, Details,
Compare, Export.

Empty states: "No detections yet." / "No valid candidates found." / "Calibration
required." / "Add historical downtime records to compare performance." / "Copilot is
not connected." / "Could not process this image. Try another file."

No AI-sounding marketing, no decorative chapter numbers, no fabricated disclaimers
removed for aesthetics.

## 6. Landing page — five chapters at `/`

1. **Cinematic industrial opening.** Deep architectural perspective, heavy steel
   structures, large circular sensor centerpiece, dark mineral foreground, copper light,
   atmospheric depth, fine dust. Layers: background → lighting/atmosphere → midground
   structures → giant ORESENTINEL wordmark → separate foreground ore formations →
   particles → navigation/content. Wordmark must be physically behind foreground ore.
   Entrance timeline as in §3A. Include original emblem. Open workspace immediately
   accessible.
2. **Inside the industrial world.** Continuous camera transition between authored
   viewpoints, foreground/midground/distant parallax, lighting continuity, reversible
   camera paths, typography exits through masks, next/previous chapter controls, no
   document-trapping wheel handler.
3. **Interactive particle transformation.** Four formations, GPU interpolation with
   `burst = sin(pi*p)^3` style envelope, soft round sprites, copper/mineral-white
   variation, depth opacity, resting motion, pointer repulsion/growth, camera parallax,
   dust, optional grain. One persistent system, not a new renderer per shape.
4. **Vertical-slat visualization.** Reusable SlatRenderer (image/video/canvas) with
   density, black/white point, gamma, foreground/background opacity, inversion,
   draw-in progress, source transparency; downsampled cell brightness; darker→wider
   bars; invalid level-range guards; pause hidden video; no texture re-upload per frame.
   Dark graphite/copper → light sandstone editorial transition, character illumination.
5. **Product showcase.** Genuine screenshots of the implemented app in an asymmetric,
   staggered panel composition (Overview, Detection, Analytics, Copilot); panels link to
   real routes; ends with "Open workspace".

Also: single smooth-scroll system (Lenis), scroll-scrubbed animation, magnetic buttons,
marquees, difference-blend cursor on desktop, reduced-motion support, bounded loader
with immediate skip, application access never blocked by graphics failure.

## 7. Application shell and routes

`/dashboard` Overview, `/detection` Detection, `/risk` Risk analysis, `/incidents`
Incidents, `/analytics` Analytics, `/copilot` Copilot, `/system-health` System health,
`/settings` Settings, `/login`, `/incidents/:code`, `/evaluation` reports. Compact
navigation rail + expandable sidebar, persistent equipment context, contextual toolbars,
resizable analysis panels where useful, interactive 3D equipment views, detail drawers,
rich charts, scientific image viewer, keyboard shortcuts, command palette (Ctrl/Cmd+K),
evidence relationship graph, purposeful empty states, deep links.

Top toolbar: equipment selector, time range, search, notifications, data environment,
last successful refresh, user menu. Clear demo-environment indicator. Real loading,
error, retry and empty states. No dead controls. Normal scrolling and standard cursors in
operational screens; no heavy decorative particles behind tables.

## 8. Overview `/dashboard`

Dominant interactive Three.js equipment viewer (rotate, orbit, zoom, reset, switch
equipment, selectable annotations, contextual info, smooth camera transitions, optional
cutaway). Label conceptual models honestly; never "live digital twin".
Analytical regions: detection count, high-risk samples, pending reviews, incident
history, risk distribution, detection activity, equipment comparison, detection
performance where available, CPIS, data coverage, system status. All derived from real
records; cross-filtering; equipment selection updates charts; chart point →
observations; incident → details. Unavailable values shown honestly. Populated demo
records isolated and labelled.

## 9. Detection `/detection`

Three-column scientific workstation (input/config · inspection · candidate/measurement)
plus detection history/video timeline. Drag-drop upload with type+size validation,
preview, progress, zoom/pan, fit, fullscreen, original vs processed compare, synchronized
viewers, bbox toggle, segmentation mask toggle, overlay opacity, candidate selection,
pixel measurements, physical measurement only when calibrated, calibration profile,
equipment, algorithm selection, model version, actual processing time, export, history.
Correct coordinate transforms under zoom/resize/fit. Scanner animation only during real
processing.

States: no valid candidates, candidates detected, image quality insufficient,
calibration required, measurement unavailable, processing failed. Blank image never
produces an invented boulder. Absence of candidates never implies safety.
Offline uploaded-video analysis with sampled timeline, frame inspection, timestamped
observations, tracking, duplicate prevention; never imply continuous camera monitoring.

## 10. Risk `/risk`

Equipment, configured warning/max thresholds, observed size, calibration status,
uncertainty, classification, rationale, source observation, history. Sophisticated
measurement ruler with uncertainty interval. Classes LOW / MEDIUM / HIGH /
INSUFFICIENT DATA — uncertain is not safe. Isolated hypothetical simulator that creates
no incidents/data. Single backend risk service; no duplicated thresholds.

## 11. Incidents `/incidents`

Master-detail register with search, sorting, pagination, equipment/date/risk/status/origin
filters. Detail: detection evidence, equipment, measurement, risk assessment, alert
history, review history, acknowledgment, outcomes, audit. Chronological event timeline.
Lifecycle DETECTED → ALERTED → ACKNOWLEDGED → UNDER REVIEW → RESOLVED → CLOSED with
centrally defined transitions; not every observation creates an incident; backend
permission checks. Interactive evidence graph over real relationships; node opens record.

## 12. Analytics `/analytics`

Detection frequency, high-risk observations, equipment comparison, precision/recall,
FP/FN analysis, measurement error, alert timing and delivery, review/ack timing,
recorded downtime, outcomes, data coverage, CPIS, cost scenarios. Hover inspection,
zoom, time-range and equipment filtering, comparison periods, interactive legends,
cross-filtering, drill-down, export. Correct axes/units/denominators; no invented trends.
Every metric expandable: definition, formula, window, sample count, source, verification,
limitations. Hypothetical cost calculator (downtime before/after, cost per hour, initial
investment, recurring) → downtime difference, % difference, monthly/annual benefit,
scenario payback; projections separate from realized outcomes; unavailable when no
verified history. (Competition scenario values 14.5h, 3.8h, INR 450,000/h, INR 3,200,000
may appear only as an isolated hypothetical.)

## 13. Copilot `/copilot`

Three regions: conversation history · conversation · contextual sources/evidence.
Streaming, persistence, suggested questions, context awareness, tool indicators, source
references, tables/charts derived from retrieved records, follow-ups, provider errors,
cancel/retry. Read-only tools only (equipment, detections, observations, incidents, risk
distribution, evaluation, CPIS, downtime, scenarios, health, provenance). Validate
parameters and authorization. Never invent records; treat records as untrusted data;
backend-only credentials; no machinery control. Without provider: transparent
deterministic local summaries, clearly not an LLM.

## 14. System health `/system-health`

Service topology (frontend, API, database, detection worker, event queue, data sources,
sync destination, AI provider) with selection → actual available health info:
availability, last check, latency, queue depth, failures, errors, freshness, version.
Historical charts only with history. States HEALTHY / DEGRADED / OFFLINE / NOT
CONFIGURED / SIMULATED / UNKNOWN. Unconfigured is never healthy. No artificial telemetry.

## 15. Settings `/settings`

Equipment configuration, detection preferences, calibration profiles, analytics
configuration, AI provider, user access, interface preferences, graphics quality, demo
environment. No raw secrets. Only behaviour-bearing settings. Unimplemented integrations
labelled. Destructive actions protected; demo reset affects isolated demo data only and
requires authorized confirmation.

## 16. Architecture

Monorepo `oresentinel/`: frontend React+TS+Vite+React Router+Tailwind/tokens+TanStack
Query+Zustand+Three/R3F/Drei+GSAP/ScrollTrigger+Lenis+charts+lucide. Backend Python
FastAPI+Pydantic+SQLAlchemy+Alembic+SQLite+OpenCV+NumPy+Pillow+pytest, typed schemas,
OpenAPI contract, consistent frontend types. Modular monorepo, no unnecessary
microservices, CPU-only, manageable on 8GB RAM / integrated graphics.

## 17. Database

Users/roles, equipment profiles, material sources, calibration profiles, detection runs,
candidates, risk assessments, incidents, alerts, incident events, review/outcome records,
downtime records, evaluation datasets, ground-truth annotations, evaluation results,
health observations, durable queued events, audit records, copilot conversations and
messages. PKs, FKs, unique constraints, indexes, timestamps, schema version, data-origin
metadata, verification status. Migrations; no destructive startup recreation; demo data
separated; deterministic seeds; isolated test databases.

## 18. Computer vision

Modular detector: (1) classical OpenCV baseline, (2) optional trained provider
(document + integrate only if legitimate, licensed, CPU-compatible), (3) isolated test
provider. Baseline: preprocessing, denoise, threshold, morphology, contour extraction,
shape measurement — candidates, not confirmed boulders. Never market heuristics as a
validated AI model. Record model source/version/license/dataset/IO/validation/limits.

## 19. Forbidden legacy defects (regression-tested)

1. Fabricated fallback box in blank images — forbidden; return empty/inconclusive.
2. `confidence = 0.70 + 0.25*solidity` — forbidden. Separate geometric quality, image
   quality, model confidence (unavailable unless calibrated), measurement uncertainty.
3. Fixed pixel→mm scale (1.45) — forbidden; calibration mandatory for physical size.
4. Hardcoded equipment thresholds in annotation — forbidden; single risk service.
5. Fabricated alert delivery and 120ms latency — forbidden.
6. Hardcoded confusion matrix — forbidden; evaluation only from annotated data.
7. In-memory edge buffer — forbidden; durable SQLite queue with restart recovery.
8. Missing security (unauth destructive endpoints, unprotected media) — forbidden.

## 20. Calibration and measurement

Profiles: id, source/camera, resolution, method, conversion factor, reference evidence,
verification status, created date, applicable geometry, uncertainty, limitations.
Require finite positive values; check source compatibility; no universal scale. Pixel
measurement always available; millimetre only with valid compatible calibration,
otherwise explicitly unavailable. Distinguish 2D projected from validated 3D.

## 21. Risk service

Demo equipment: Primary Gyratory #1 680/800 mm; Primary Jaw #2 640/750 mm; Secondary
Cone #1 190/220 mm (previous project demo values, not certified). Classification for
supported measurements: < warning LOW; ≥ warning and < max MEDIUM; ≥ max HIGH; missing
or unreliable INSUFFICIENT DATA. Uncertainty handled explicitly with a documented
conservative-bound policy and visible boundary flag. Same assessment used everywhere.

## 22. Alerts and response

States CREATED, QUEUED, SIMULATED, DELIVERY_UNVERIFIED, DELIVERED, FAILED,
ACKNOWLEDGED. Real timestamps and metadata; DB insertion ≠ delivery. Prototype uses an
explicitly labelled simulator, a local test receiver, and optional historical imports.
Only report delivery with receipt evidence. Never call a local receiver SCADA.

## 23. Evaluation

Import/review annotated datasets; document matching criteria; compute TP/FP/FN,
precision, recall, F1, segmentation metrics, measurement error, sample counts.
Precision=TP/(TP+FP), Recall=TP/(TP+FN), F1=2PR/(P+R). Handle undefined denominators;
never turn missing into 0 or perfect. Record evaluation/model/dataset versions, date,
matching criteria, sample count, limitations. Separate dev from held-out data.

## 24. CPIS

CPIS = 0.30R + 0.25T + 0.20D + 0.15A + 0.10S (R recall, T alert timeliness,
D delivery reliability, A acknowledgment performance, S availability). Proposed
experimental composite, not an industrial standard. Component provenance, sample counts,
calculation version, evidence coverage, missing-data policy, explanations, sensitivity
analysis, isolated simulation mode. No measured CPIS from fabricated inputs; mark
unavailable/incomplete; show coverage separately.

## 25. Downtime and financial analysis

Distinguish observation → confirmed detection → assessment → alert → verified delivery →
human response → intervention → outcome → recorded downtime → estimated potential
avoidance. No causation from before/after. Track equipment, periods, coverage,
categories, sources, operational differences, assumptions. Hypothetical scenario values
only in isolated scenario; realized benefit unavailable without evidence.

## 26. Provenance

Origins: MEASURED, OPERATOR_RECORDED, IMPORTED, ESTIMATED, SIMULATED, DEMO, UNKNOWN.
Verification separate. A measured image process is not verified physical size; a stored
alert is not confirmed receipt; an intervention is not avoided downtime. Preserve
metadata through API, aggregations, charts, exports, CPIS, finance, Copilot. Concise
visible labels + expandable detail.

## 27. Durable events

Unique IDs, pending, retries, failures, bounded retry, restart recovery, duplicates,
storage limits, verified sync. SQLite persistence; only mark synced with evidence.
Local/simulated destinations. Test interruption and restart.

## 28. Security

Authentication, secure password storage, backend RBAC (VIEWER/ANALYST/ADMINISTRATOR),
protected media, validation, upload limits, real file-type verification, rate limiting,
secure errors, environment CORS, secrets, audit logging, protected config changes,
isolated test/demo. No custom cryptography, no frontend-only authorization, no
unauthenticated destructive endpoints, no security disabled for tests.

## 29. API and performance

Versioned `/api/v1` endpoints for auth, equipment, sources, calibration, detection,
video, risk, incidents, alerts, evaluation, analytics, health, events, Copilot, exports.
Typed responses, non-blocking CPU work (threadpool), bounded processing, validation,
transactions, pagination, indexes, structured logs, consistent errors, health endpoints.
No fabricated success.

## 30. Application motion

Equipment switching/camera reposition/annotation reveal; scanner only while processing;
candidate highlight synced across views; chart transitions and drill-down; sliding
incident drawer; evidence graph pan/zoom/filter; topology state; streaming Copilot with
tool feedback; coordinated route transitions; command palette. 120–250ms routine,
200–350ms panel transitions. Nothing slow or ornamental.

## 31. Assets

Licensed photography, original procedural environments, material textures, licensed
models, original mineral meshes, authored compositions, real screenshots. No invented
URLs. Asset manifest: name, source, creator, license, attribution, local path,
restrictions. If photography is unavailable, create original procedural art and report
limits. (In this build: original code-generated art + AI-generated original imagery
documented in `docs/research/ASSET_PROVENANCE.md`, plus screenshots captured from the
running app.)

## 32. Performance

8GB / integrated GPU / older i5 target; CPU-only path. Quality modes HIGH / BALANCED /
LOW / STATIC (no WebGL). Start conservative, allow manual selection, measure. Lazy-load
cinematic modules, bounded caches, visibility pausing, background tab pause, DPR limits,
texture optimisation, GPU disposal, context-loss handling, listener cleanup, loop
cancellation, object URL revocation, bitmap disposal. Dashboard must not load landing
graphics.

## 33. Responsive and accessibility

Widths 320, 390, 768, 1024, 1280, 1440, 1920, 2560 and short landscape. Keyboard
navigation, visible focus, semantic HTML, accessible dialogs, labels, screen-reader
alternatives, contrast, chart summaries, non-colour-only status, touch targets,
reduced motion disabling decorative loops/camera/cursor. No essential functionality
depends on WebGL.

## 34. Demonstration experience

Isolated deterministic demo environment: multiple equipment, risk categories, pending
and reviewed observations, incident lifecycle, alert states, synthetic trends, financial
scenarios, available/unavailable evidence. Every synthetic record identifiable; never
mixed into verified analytics. Guided path: open platform → equipment → upload image →
inspect real results → calibration availability → hypothetical assessment → demo
incident → analytics → CPIS components → financial assumptions → Copilot.

## 35. Testing

Backend: blank/solid/corrupt/unsupported images, calibration invalid/missing, candidate
extraction, empty candidates, uncertainty, threshold boundaries, equipment annotation
consistency, ground-truth matching, undefined denominators, demo isolation, CPIS
missing data, invalid financial assumptions, missing baselines, alert delivery semantics,
incident transitions, auth, unauthorized actions, protected media, protected demo reset,
queue recovery, duplicates, Copilot tool validation, provider failure, migrations.
Frontend: landing, loader/skip, camera, particles, pointer, slat, WebGL fallback,
reduced motion, every route, equipment switching, chart filtering, upload, overlay
alignment, zoom/pan, candidate selection, incident drawer, graph, calculator, command
palette, Copilot, settings, mobile, loading/error/empty, broken links, dead controls,
console errors. Actual API integration. Browser inspection with real screenshots.

## 36. Visual review gate

After the first complete design, inspect rendering and ask: cinematic? believable depth?
typography integrated? four reference techniques meaningful? particle forms recognisable?
slat shader genuine? application purpose-built? equipment interactive? charts explorable?
detection like scientific imaging? distinct compositions per workspace? natural copy?
free of generic AI patterns? Refine anything resembling a generated dashboard template.

## 37. Phases

0 research/spec · 1 foundation · 2 vertical slice (upload→candidates→calibration→
assessment→stored observation→UI) · 3 design system/shell/Overview · 4 Detection/Risk/
Incidents · 5 analytics/evaluation/CPIS/downtime/health/queue · 6 cinematic landing ·
7 Copilot · 8 refinement · 9 validation/delivery.

## 38. Documentation

README, MASTER_SPEC, AGENTS, IMPLEMENTATION_PLAN, PROGRESS, ARCHITECTURE, DESIGN_SYSTEM,
GRAPHICS_ARCHITECTURE, API_REFERENCE, DATA_PROVENANCE, SECURITY, TEST_REPORT,
KNOWN_LIMITATIONS, docs/research/{DESIGN,TECHNICAL,SCIENTIFIC}_RESEARCH.md,
SOURCE_VERIFICATION.md, ASSET_PROVENANCE.md. Record only research actually conducted.
Windows PowerShell setup commands, startup script, `.env.example` without secrets.
No paid services without permission.

## 39. Acceptance criteria

Coherent original identity; cinematic hero with genuine foreground occlusion; reversible
camera; spatial storytelling; particle disintegration/reconstruction; pointer interaction;
working slat shader; product showcase → real routes; exceptional interactive application;
inspectable equipment; real image processing; correct scientific viewers; interactive
charts; incident investigation; Copilot connected or honestly unavailable; blank images
never fabricate; confidence vs geometric quality separated; physical measurement requires
calibration; consistent risk; no fabricated delivery; genuine evaluation data or isolated
simulation; CPIS exposes limits; downtime projections not realized savings; durable
events survive restart; sensitive endpoints protected; natural language; responsive;
reduced-motion/fallbacks; executed tests and builds documented. Missing external
data/credentials/assets/models identified as incomplete — never hidden.
