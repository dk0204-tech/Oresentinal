
<div align="center">

# OreSentinel AI

### Industrial Intelligence for Boulder Detection, Risk Assessment & Crusher Downtime Mitigation

**Detect earlier. Measure accurately. Assess systematically.**

An integrated computer vision and operational analytics research platform designed to evaluate boulder detection systems and support evidence-driven crusher downtime mitigation.

<br>

![Version](https://img.shields.io/badge/Version-1.0.0-2563eb?style=for-the-badge)
![Status](https://img.shields.io/badge/Status-Research_Prototype-0284c7?style=for-the-badge)
![Domain](https://img.shields.io/badge/Domain-Industrial_Intelligence-c2410c?style=for-the-badge)

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![OpenCV](https://img.shields.io/badge/OpenCV-5C3EE8?style=for-the-badge&logo=opencv&logoColor=white)

![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-181818?style=for-the-badge&logo=supabase&logoColor=3ECF8E)
![Render](https://img.shields.io/badge/Render-000000?style=for-the-badge&logo=render&logoColor=white)

<br>

[Overview](#overview) ·
[Features](#core-capabilities) ·
[Architecture](#system-architecture) ·
[Results](#benchmark-evaluation) ·
[Deployment](#deployment) ·
[License](#license)

---

**Developed for Tata Steel Women of Mettle — Season X**

*Problem Statement: Mitigation of plant crusher downtime through the evaluation and assessment of boulder detection system analytics.*

</div>

---

## Overview

A crusher interruption is not simply an equipment failure.

It represents lost production time, reduced operational efficiency, additional maintenance requirements and potentially significant financial consequences.

Oversized material can contribute to these interruptions. However, identifying a boulder alone does not establish whether a detection system is sufficiently reliable to support operational decisions.

**OreSentinel AI** addresses this gap by connecting computer vision, geometric measurement, equipment-specific risk assessment, incident documentation and system-performance analytics within a unified platform.

Rather than treating boulder detection as an isolated image-processing task, OreSentinel evaluates the complete decision-support workflow — from visual observation to measurable operational insight.

> The objective is not merely to detect oversized material, but to evaluate whether the detection system produces reliable, interpretable and actionable information.

---

## Table of Contents

- [Problem Statement](#problem-statement)
- [Project Objectives](#project-objectives)
- [Core Capabilities](#core-capabilities)
- [Application Preview](#application-preview)
- [System Architecture](#system-architecture)
- [Detection Methodology](#detection-methodology)
- [Measurement and Calibration](#measurement-and-calibration)
- [Risk Assessment](#risk-assessment)
- [Benchmark Evaluation](#benchmark-evaluation)
- [Crusher Protection Intelligence Score](#crusher-protection-intelligence-score)
- [Downtime and Economic Assessment](#downtime-and-economic-assessment)
- [Technology Stack](#technology-stack)
- [Repository Structure](#repository-structure)
- [Getting Started](#getting-started)
- [Deployment](#deployment)
- [Testing and Verification](#testing-and-verification)
- [Security](#security)
- [Data Provenance](#data-provenance)
- [Limitations](#limitations)
- [Research Roadmap](#research-roadmap)
- [Contributing](#contributing)
- [Citation](#citation)
- [License](#license)
- [Acknowledgements](#acknowledgements)
- [Disclaimer](#disclaimer)

---

## Problem Statement

Industrial crushing operations require consistent material flow within equipment-specific operating constraints.

Oversized boulders may contribute to:

- Crusher interruptions and blockages.
- Unplanned production downtime.
- Reduced equipment availability.
- Increased maintenance requirements.
- Delayed operational decisions.
- Additional production-related expenditure.

Conventional detection approaches may identify oversized material without adequately evaluating measurement reliability, false detections, alert effectiveness or operational consequences.

OreSentinel AI provides an integrated framework for investigating these relationships through reproducible detection and analytical workflows.

---

## Project Objectives

| Objective | Description |
|---|---|
| Visual Detection | Identify candidate boulders using computer vision. |
| Dimensional Assessment | Estimate projected dimensions using calibration profiles. |
| Risk Evaluation | Apply equipment-specific risk thresholds and uncertainty handling. |
| System Evaluation | Quantify detection performance using reproducible benchmarks. |
| Incident Traceability | Maintain structured evidence and incident histories. |
| Operational Intelligence | Evaluate alert timeliness, delivery reliability and system availability. |
| Economic Assessment | Explore the potential financial implications of crusher downtime. |
| Explainability | Present analytical results with their assumptions and limitations. |

---

## Core Capabilities

### 01 — Computer Vision Detection

- Image-based boulder detection.
- Recorded-video analysis within configured resource limits.
- Image-quality assessment.
- Classical computer vision segmentation.
- Contour extraction and geometric filtering.
- Candidate visualization and detection annotations.
- Reproducible benchmark evaluation.

### 02 — Measurement Intelligence

- Pixel-based geometric measurement.
- Configurable calibration profiles.
- Estimated physical dimensions where calibration is available.
- Measurement uncertainty.
- Calibration compatibility checks.
- Transparent distinction between verified and unverified measurements.

### 03 — Equipment-Specific Risk Assessment

- Configurable crusher equipment profiles.
- Centralized risk classification.
- Uncertainty-aware threshold evaluation.
- Risk assessment evidence.
- Identification of insufficient measurement information.

### 04 — Incident Management

- Structured incident records.
- Detection evidence.
- Incident acknowledgment and review.
- Historical event tracking.
- Operational traceability.

### 05 — Operational Analytics

- Detection performance metrics.
- Measurement-error analysis.
- Crusher Protection Intelligence Score.
- Downtime comparison.
- Hypothetical economic assessment.
- System-performance visualization.

### 06 — OreSentinel Copilot

An integrated analytical assistant designed to help users interpret available project data.

Capabilities include:

- Context-aware analytical responses.
- Interpretation of detection results.
- Explanation of risk and performance metrics.
- Read-only analytical workflows.
- Optional external language-model integration.
- Deterministic fallback without a mandatory paid AI API.

### 07 — Interactive Visualization

The frontend combines operational functionality with an immersive industrial interface.

- Cinematic landing experience.
- Interactive 3D visualization.
- Particle-based visual effects.
- Responsive application workspaces.
- Interactive dashboards.
- Analytical charts and visual evidence.

---

## Application Preview

<div align="center">

<img src="oresentinal/oresentinel/frontend/public/assets/shots/detection.png" alt="OreSentinel AI Detection Workspace" width="75%">

**Detection Workspace — OreSentinel AI**

*Application screenshot from the project demonstration.*

</div>

---

## System Architecture

OreSentinel AI uses a modular, full-stack architecture that separates visual processing, analytical services, persistence and presentation.

```mermaid
flowchart TD
    USER[User / Analyst] --> UI[React and TypeScript Frontend]

    UI --> API[FastAPI Application]

    API --> AUTH[Authentication and Authorization]
    API --> DET[Detection Engine]
    API --> RISK[Risk Assessment]
    API --> INC[Incident Management]
    API --> ANA[Operational Analytics]
    API --> COP[Analytical Copilot]

    DET --> QUALITY[Image Quality Assessment]
    QUALITY --> PRE[Image Preprocessing]
    PRE --> SEG[Segmentation]
    SEG --> CON[Contour Extraction]
    CON --> MEA[Geometric Measurement]

    MEA --> RISK
    RISK --> INC
    INC --> ANA

    AUTH --> DB[(Database)]
    DET --> DB
    RISK --> DB
    INC --> DB
    ANA --> DB
    COP --> DB

    DET --> STORAGE[(Media Storage)]

    DB --> SQLITE[SQLite - Local Development]
    DB --> PG[PostgreSQL - Cloud Configuration]

    STORAGE --> LOCAL[Local Filesystem]
    STORAGE --> SUPA[Supabase Storage]

    ANA --> UI
    COP --> UI
```

### Architectural Principles

- Modular separation of responsibilities.
- Reproducible detection methodology.
- Centralized analytical policies.
- Evidence-based assessment.
- Secure persistence.
- Transparent handling of missing information.
- Human-centered decision support.

---

## Detection Methodology

The current detection engine implements an interpretable classical computer vision baseline.

It does not depend on a trained neural-network detector.

```mermaid
flowchart LR
    A[Input Image] --> B[Quality Assessment]
    B --> C[Preprocessing]
    C --> D[Segmentation]
    D --> E[Contour Extraction]
    E --> F[Geometric Filtering]
    F --> G[Size Estimation]
    G --> H[Risk Assessment]
    H --> I[Evidence and Analytics]
```

### Stage 1 — Image Quality Assessment

Input images are examined for characteristics that may affect detection reliability, including:

- Brightness.
- Contrast.
- Sharpness.
- Image dimensions.
- Overall suitability for analysis.

Insufficient-quality inputs are handled explicitly rather than treated as reliable detection results.

### Stage 2 — Preprocessing

Image preprocessing improves the visibility of candidate regions.

The current methodology incorporates techniques such as:

- Image resizing.
- Grayscale conversion.
- Bilateral filtering.
- Illumination correction.
- Contrast Limited Adaptive Histogram Equalization (CLAHE).

### Stage 3 — Segmentation

Potential material regions are separated using:

- Otsu thresholding.
- Morphological opening.
- Morphological closing.
- Median filtering.

### Stage 4 — Candidate Extraction

External contours are extracted from segmented regions.

Candidate filtering considers geometric characteristics such as:

- Area.
- Aspect ratio.
- Convex hull.
- Solidity.

### Stage 5 — Geometric Measurement

Minimum-area rotated rectangles are used to estimate candidate geometry.

Physical dimensions are estimated only when compatible calibration information is available.

### Stage 6 — Risk Assessment

The resulting measurements and their associated uncertainty are evaluated against the selected equipment profile.

The assessment is retained as structured evidence for subsequent review and analytics.

---

## Measurement and Calibration

The projected physical dimension of a candidate is estimated from its pixel measurement and calibration scale.

$$
L_{\mathrm{mm}} = \frac{L_{\mathrm{px}}}{S_{\mathrm{px/mm}}}
$$

Where:

| Symbol | Definition |
|---|---|
| $L_{\mathrm{mm}}$ | Estimated projected dimension in millimeters |
| $L_{\mathrm{px}}$ | Candidate dimension in pixels |
| $S_{\mathrm{px/mm}}$ | Calibration scale in pixels per millimeter |

### Example

For a candidate measuring approximately 330.93 pixels, using a demonstration calibration scale of 0.55 pixels per millimeter:

$$
L_{\mathrm{mm}} = \frac{330.93}{0.55}
\approx 601.69\ \mathrm{mm}
$$

The resulting measurement depends on the validity of the calibration assumptions.

OreSentinel distinguishes between:

- Pixel-only observations.
- Calibrated dimension estimates.
- Measurement uncertainty.
- Calibration verification status.

A projected two-dimensional measurement is not equivalent to a complete three-dimensional physical measurement.

---

## Risk Assessment

OreSentinel evaluates estimated material dimensions against configurable equipment profiles.

Risk assessment considers:

- Estimated candidate dimensions.
- Applicable equipment thresholds.
- Calibration availability.
- Measurement uncertainty.
- Boundary conditions.
- Insufficient information.

The system can consider an upper uncertainty bound:

$$
L_{\mathrm{upper}} = L_{\mathrm{estimated}} + U
$$

Where $U$ represents measurement uncertainty.

This supports conservative analytical classification where measurements approach configured thresholds.

Equipment thresholds included in the demonstration are illustrative and must not be interpreted as manufacturer-certified operating limits.

---

## Benchmark Evaluation

### Evaluation Protocol

The detection baseline was evaluated using a controlled, reproducible synthetic benchmark.

| Benchmark Property | Value |
|---|---|
| Dataset | DS-BENCH-01 |
| Dataset version | 1.0.0 |
| Synthetic test scenes | 8 |
| Annotated reference objects | 21 |
| Matching methodology | Greedy one-to-one matching |
| IoU threshold | 0.30 |
| Matched detections | 18 |

### Detection Results

| Metric | Result |
|---|---:|
| True positives | 18 |
| False positives | 23 |
| False negatives | 3 |
| Precision | 43.90% |
| Recall | 85.71% |
| F1-score | 58.06% |

### Performance Visualization

```mermaid
xychart-beta
    title "Synthetic Benchmark Performance (%)"
    x-axis ["Precision", "Recall", "F1-score"]
    y-axis "Percentage" 0 --> 100
    bar [43.90, 85.71, 58.06]
```

### Evaluation Formulas

**Precision**

$$
\mathrm{Precision} = \frac{TP}{TP+FP}
$$

**Recall**

$$
\mathrm{Recall} = \frac{TP}{TP+FN}
$$

**F1-score**

$$
F_1 = 2 \times
\frac{\mathrm{Precision}\times\mathrm{Recall}}
{\mathrm{Precision}+\mathrm{Recall}}
$$

### Measurement Performance

| Metric | Result |
|---|---:|
| Mean Absolute Error | 62.9 mm |
| Mean Absolute Percentage Error | 11.04% |
| Matched measurement samples | 18 |
| Samples with percentage error above 50% | 2 |

### Selected Measurement Comparisons

| Scene / Object | Reference (mm) | Estimated (mm) | Absolute Error (mm) | Error (%) |
|---|---:|---:|---:|---:|
| 01 / 02 | 603.6 | 601.69 | 1.91 | 0.32 |
| 02 / 02 | 418.2 | 726.70 | 308.50 | 73.77 |
| 04 / 01 | 590.9 | 599.73 | 8.83 | 1.49 |
| 04 / 02 | 898.2 | 868.83 | 29.37 | 3.27 |
| 06 / 01 | 861.8 | 1354.60 | 492.80 | 57.18 |

### Absolute Measurement Error

$$
E_{\mathrm{abs}} = |L_{\mathrm{reference}}-L_{\mathrm{estimated}}|
$$

### Percentage Error

$$
E_{\%} =
\frac{|L_{\mathrm{reference}}-L_{\mathrm{estimated}}|}
{L_{\mathrm{reference}}}\times100
$$

### Interpretation

The baseline demonstrates promising recall under controlled synthetic conditions.

However, the relatively low precision and several substantial measurement errors highlight the need for improved segmentation, candidate discrimination and independently verified calibration.

These results establish a reproducible research baseline rather than proving production-level detection accuracy.

> [!IMPORTANT]
> All reported detection and measurement metrics originate from a controlled synthetic benchmark. They do not constitute real-world industrial validation, equipment certification or guaranteed plant performance.

---

## Crusher Protection Intelligence Score

OreSentinel introduces an experimental composite analytical metric called the **Crusher Protection Intelligence Score (CPIS)**.

The score combines multiple dimensions of detection-system performance.

$$
CPIS = 0.30R + 0.25T + 0.20D + 0.15A + 0.10S
$$

| Component | Description | Weight |
|---|---|---:|
| R | Detection recall | 30% |
| T | Alert timeliness | 25% |
| D | Alert delivery reliability | 20% |
| A | Alert acknowledgment | 15% |
| S | System availability | 10% |

```mermaid
pie showData
    title CPIS Component Weights
    "Detection Recall" : 30
    "Alert Timeliness" : 25
    "Delivery Reliability" : 20
    "Acknowledgment" : 15
    "System Availability" : 10
```

Where component information is unavailable, the available weights are renormalized and information coverage is reported separately.

The metric is intended for experimental system assessment.

It is not a certified crusher-protection standard or an independently validated industry KPI.

---

## Downtime and Economic Assessment

OreSentinel provides a framework for exploring the potential financial consequences of crusher interruptions.

### Illustrative Scenario

| Parameter | Assumed Value |
|---|---:|
| Monthly downtime before intervention | 14.5 hours |
| Monthly downtime after intervention | 3.8 hours |
| Hypothetical monthly difference | 10.7 hours |
| Hypothetical downtime reduction | 73.79% |
| Assumed cost per downtime hour | INR 4,50,000 |
| Hypothetical monthly financial difference | INR 48.15 lakh |
| Hypothetical annual financial difference | INR 5.778 crore |

```mermaid
xychart-beta
    title "Illustrative Monthly Downtime Comparison"
    x-axis ["Before", "After"]
    y-axis "Hours per Month" 0 --> 16
    bar [14.5, 3.8]
```

The estimated financial difference is calculated using:

$$
F = (D_{\mathrm{before}}-D_{\mathrm{after}})\times C
$$

Where:

- $F$ is the hypothetical financial difference.
- $D_{\mathrm{before}}$ is the assumed initial downtime.
- $D_{\mathrm{after}}$ is the assumed downtime following intervention.
- $C$ is the assumed financial cost per downtime hour.

> [!NOTE]
> These figures are scenario-based illustrations. They are not measured Tata Steel savings, verified downtime reductions or demonstrated financial outcomes.

---

## Technology Stack

### Frontend

| Technology | Purpose |
|---|---|
| React | Component-based application interface |
| TypeScript | Type-safe frontend development |
| Vite | Development and production builds |
| Tailwind CSS | Interface styling |
| Three.js | Interactive 3D visualization |
| React Three Fiber | React-integrated 3D rendering |
| Drei | Three.js utilities |
| Lenis | Smooth scrolling |
| Zustand | Application state management |
| TanStack Query | Server-state management |
| Bun | Dependency management and frontend build |

### Backend

| Technology | Purpose |
|---|---|
| Python | Core backend development |
| FastAPI | Application services and REST APIs |
| Uvicorn | ASGI server |
| OpenCV | Computer vision and image processing |
| NumPy | Numerical computation |
| SQLAlchemy | Database abstraction |
| Alembic | Database migrations |
| Pydantic | Configuration and data validation |
| bcrypt | Password hashing |
| psycopg | PostgreSQL connectivity |
| pytest | Automated backend testing |

### Infrastructure

| Technology | Purpose |
|---|---|
| SQLite | Local database |
| PostgreSQL | Cloud database configuration |
| Supabase Storage | Persistent cloud media storage |
| Docker | Reproducible containerized deployment |
| Render | Cloud application hosting |
| GitHub | Version control and source management |

---

## Repository Structure

```text
Oresentinal/
│
├── render.yaml
│
└── oresentinal/
    └── oresentinel/
        │
        ├── frontend/
        │   ├── src/
        │   ├── public/
        │   ├── package.json
        │   └── bun.lock
        │
        ├── backend/
        │   ├── app/
        │   ├── tests/
        │   └── requirements.txt
        │
        ├── scripts/
        ├── docs/
        ├── Dockerfile
        ├── .dockerignore
        ├── .env.example
        └── README.md
```

The repository contains the application within a nested project directory.

Deployment configurations must use the correct application root and Docker build context.

See `DEPLOYMENT.md` in the project for environment-specific instructions.

---

## Getting Started

### Prerequisites

- Git
- Python 3.12 recommended
- Bun
- Docker, for containerized deployment

PostgreSQL and Supabase Storage are required only when using the configured persistent cloud deployment.

### Clone the Repository

```bash
git clone https://github.com/dk0204-tech/Oresentinal.git
cd Oresentinal/oresentinal/oresentinel
```

Repository access is required if the repository is private.

### Frontend Installation

```bash
cd frontend
bun install --frozen-lockfile
```

Start the development frontend:

```bash
bun run dev
```

Create the production build:

```bash
bun run build
```

### Backend Installation — Windows

From the application directory:

```powershell
cd backend

python -m venv .venv

.\.venv\Scripts\Activate.ps1

python -m pip install -r requirements.txt
```

### Backend Installation — Linux / macOS

```bash
cd backend

python3 -m venv .venv

source .venv/bin/activate

python -m pip install -r requirements.txt
```

Use the startup commands and environment configuration documented in the project documentation for the selected development environment.

Do not use production database credentials in an unsecured local configuration.

---

## Deployment

OreSentinel AI includes a multi-stage Docker deployment configuration designed to serve the compiled React application and FastAPI backend through a single origin.

### Cloud Architecture

```mermaid
flowchart TD
    GIT[GitHub Repository] --> BUILD[Multi-stage Docker Build]

    BUILD --> RENDER[Render Web Service]

    subgraph APPLICATION[OreSentinel Application]
        FRONTEND[React Frontend]
        BACKEND[FastAPI Backend]
        ENGINE[OpenCV Detection Engine]

        FRONTEND <--> BACKEND
        BACKEND --> ENGINE
    end

    RENDER --> APPLICATION

    BACKEND <--> DB[(Supabase PostgreSQL)]
    BACKEND <--> STORE[(Private Supabase Storage)]

    VISITOR[Web Browser] <-->|HTTPS| RENDER
```

### Docker Build

From the GitHub repository root:

```bash
docker build \
  -t oresentinel-ai \
  -f oresentinal/oresentinel/Dockerfile \
  oresentinal/oresentinel
```

For Windows PowerShell:

```powershell
docker build -t oresentinel-ai -f oresentinal/oresentinel/Dockerfile oresentinal/oresentinel
```

Configure the required environment variables before starting the container.

### Render Configuration

| Setting | Value |
|---|---|
| Service type | Web Service |
| Runtime | Docker |
| Branch | main |
| Root directory | Repository root |
| Dockerfile path | oresentinal/oresentinel/Dockerfile |
| Docker build context | oresentinal/oresentinel |
| Health check | /healthz |
| Instance type | Free, subject to availability and quotas |
| Recommended initial workers | 1 |

The repository also includes a `render.yaml` Blueprint for deployment configuration.

### Environment Variables

| Variable | Purpose |
|---|---|
| ENVIRONMENT | Application environment |
| AUTO_CREATE_SCHEMA | Automatic schema creation |
| RUN_MIGRATIONS | Execute database migrations |
| SEED_DEMO_DATA | Initialize demonstration data |
| WEB_CONCURRENCY | Backend worker count |
| SESSION_TTL_HOURS | Session lifetime |
| COOKIE_SECURE | Secure HTTPS cookies |
| COOKIE_SAMESITE | Cookie SameSite policy |
| DATABASE_URL | Database connection string |
| SUPABASE_URL | Supabase project URL |
| SUPABASE_SERVICE_KEY | Backend-only storage credential |
| SUPABASE_STORAGE_BUCKET | Media storage bucket |
| DEMO_PASSWORD | Initial demonstration password configuration |
| CORS_ORIGINS | Optional permitted origins |

### Production Configuration

```dotenv
ENVIRONMENT=production
AUTO_CREATE_SCHEMA=false
RUN_MIGRATIONS=true
SEED_DEMO_DATA=true
WEB_CONCURRENCY=1
SESSION_TTL_HOURS=12
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
SUPABASE_STORAGE_BUCKET=oresentinel-media
```

Supply database credentials and application secrets securely through the hosting platform.

Never publish actual credentials in this README, GitHub commits or frontend source code.

### Deployment Status

Cloud deployment configuration has been implemented.

The actual Docker image build, remote database migrations, persistent media integration and public application availability must be verified in the target hosting environment.

Free hosting is subject to provider resource limits, inactivity policies and usage quotas.

---

## API Overview

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/healthz` | Application health check |
| GET | `/` | Application frontend |
| GET | `/api/v1/auth/me` | Authenticated user information |
| GET | `/docs` | OpenAPI documentation, when enabled |

Additional endpoints support application authentication, detection, calibration, equipment configuration, risk assessment, incidents, analytics and media access.

Refer to the backend OpenAPI specification for the complete API contract.

---

## Testing and Verification

The project includes automated backend tests and frontend production-build validation.

### Latest Reported Local Validation

| Validation | Status |
|---|---|
| Backend automated tests | 73 passed |
| Frontend dependency installation | Passed |
| TypeScript validation | Passed |
| Vite production build | Passed |
| Local health endpoint | Passed |
| SPA root route | Passed |
| Direct frontend route access | Passed |
| Static asset delivery | Passed |
| Unauthenticated user endpoint | HTTP 401 as expected |
| PostgreSQL configuration parsing | Passed |
| Production cookie configuration | Passed |
| Render Blueprint validation | Passed |
| Actual Docker image build | Pending verification |
| Remote Supabase migration | Pending verification |
| Public cloud integration | Pending verification |

### Run Backend Tests

From the backend directory:

```bash
python -m pytest -q
```

### Validate Frontend

From the frontend directory:

```bash
bun run build
```

Local test success does not establish real-world industrial performance or production readiness.

---

## Security

OreSentinel incorporates application-level security mechanisms, including:

- Password hashing.
- Session-based authentication.
- Role-based authorization.
- Configurable secure cookies.
- Environment-based secret management.
- Private cloud media storage configuration.
- Database migration controls.
- Protected application resources.

### Production Security Requirements

Before making the application publicly available:

- Change all demonstration credentials.
- Verify isolation between administrator and viewer privileges.
- Confirm authorization for sensitive operations.
- Review upload restrictions and resource limits.
- Keep storage credentials exclusively on the backend.
- Verify database and media access policies.
- Review any demonstration reset functionality.
- Disable unnecessary development settings.

The current research prototype should not be interpreted as having undergone an independent production security audit.

If you discover a security issue, report it privately to the repository maintainers.

---

## Data Provenance

OreSentinel distinguishes between different categories of information.

| Data Type | Interpretation |
|---|---|
| Synthetic benchmark data | Controlled computational evaluation |
| Demonstration calibration | Illustrative measurement configuration |
| Detection outputs | Algorithm-generated observations |
| Equipment thresholds | Configurable demonstration policies |
| Incident examples | Research and demonstration records |
| Economic scenarios | Hypothetical financial calculations |
| Verified industrial measurements | Not established by the current benchmark |

The synthetic dataset is used for evaluation, not neural-network training.

No proprietary industrial dataset or live plant integration is claimed.

---

## Limitations

The current implementation is a research prototype.

Known limitations include:

- Sensitivity to lighting and image quality.
- Potential segmentation errors.
- False detections in complex scenes.
- Difficulty separating overlapping material.
- Dependence on valid calibration.
- Two-dimensional projected measurement limitations.
- Limited synthetic benchmark diversity.
- Absence of independent physical measurement validation.
- Absence of live plant deployment validation.
- Restricted cloud processing capacity on free hosting.

These limitations are presented explicitly to maintain reproducibility and scientific transparency.

---

## Research Roadmap

### Phase I — Research Baseline

- [x] Classical computer vision detection.
- [x] Image-quality assessment.
- [x] Geometric candidate measurement.
- [x] Calibration profiles.
- [x] Risk classification.
- [x] Incident management.
- [x] Operational analytics.
- [x] CPIS framework.
- [x] Synthetic benchmark evaluation.
- [x] Analytical Copilot fallback.

### Phase II — Deployment and Reliability

- [x] Production frontend build.
- [x] Docker deployment configuration.
- [x] PostgreSQL configuration support.
- [x] Persistent media storage integration.
- [ ] Complete containerized deployment testing.
- [ ] Remote database migration verification.
- [ ] Remote media persistence verification.
- [ ] Public application verification.
- [ ] Extended performance and security testing.

### Phase III — Computer Vision Research

- [ ] Expand independently annotated evaluation datasets.
- [ ] Evaluate detection under varied lighting conditions.
- [ ] Improve overlapping-material segmentation.
- [ ] Compare classical methods against learned detection models.
- [ ] Investigate measurement uncertainty propagation.
- [ ] Evaluate camera calibration robustness.

### Phase IV — Industrial Validation

- [ ] Conduct authorized, controlled observational studies.
- [ ] Obtain independently measured reference dimensions.
- [ ] Evaluate performance using representative industrial imagery.
- [ ] Validate equipment-specific analytical assumptions.
- [ ] Investigate alert reliability and operational response.
- [ ] Compare hypothetical economic scenarios with measured outcomes.

Future industrial studies would require appropriate permissions, domain expertise and independent safety review.

---

## Contributing

Research-oriented contributions are welcome, subject to repository access and applicable licensing terms.

Potential contribution areas include:

- Computer vision research.
- Image segmentation.
- Measurement uncertainty.
- Industrial analytics.
- Database reliability.
- Frontend visualization.
- Accessibility.
- Testing and documentation.

### Contribution Guidelines

1. Create a separate development branch.
2. Preserve existing functionality and scientific methodology.
3. Document any changes to algorithms or analytical policies.
4. Add relevant tests.
5. Clearly identify new assumptions.
6. Avoid committing private information or credentials.
7. Submit changes for maintainer review.

Contributions must not fabricate benchmark results, conceal failed evaluations or misrepresent demonstration data.

---

## Citation

If you reference this project in academic or technical work, the following software citation may be used.

```bibtex
@software{oresentinel2026,
  title   = {OreSentinel AI: Boulder Detection System
             Evaluation and Crusher Downtime Assessment},
  year    = {2026},
  version = {1.0.0},
  url     = {https://github.com/dk0204-tech/Oresentinal},
  note    = {Industrial computer vision research prototype}
}
```

Add the verified project authors and contributors when preparing a formal academic citation.

This repository represents a software research prototype and is not claimed to be a peer-reviewed publication.

---

## License

Copyright © 2026 OreSentinel AI contributors.

The licensing terms applicable to this repository are defined in the accompanying `LICENSE` file, when provided by the authorized copyright holders.

Until an explicit license is established, no additional permission to reproduce, redistribute or modify the project is granted through this README.

Third-party dependencies remain subject to their respective licenses.

Competition branding, trademarks, third-party datasets, externally sourced media and proprietary industrial information are not automatically covered by the project's software license.

---

## Acknowledgements

OreSentinel AI was developed in the context of the Tata Steel Women of Mettle Season X engineering challenge.

The project draws upon the open-source research and engineering ecosystems surrounding:

- OpenCV.
- FastAPI.
- React.
- Three.js.
- NumPy.
- SQLAlchemy.
- PostgreSQL.
- Docker.

Official technical resources:

- [OpenCV Documentation](https://docs.opencv.org/)
- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [Three.js Documentation](https://threejs.org/docs/)
- [React Documentation](https://react.dev/)
- [SQLAlchemy Documentation](https://docs.sqlalchemy.org/)
- [Supabase Documentation](https://supabase.com/docs)
- [Render Documentation](https://render.com/docs)

All third-party trademarks remain the property of their respective owners.

---

## Disclaimer

> [!CAUTION]
> OreSentinel AI is an experimental research and decision-support platform.
>
> It is not a certified industrial safety system, crusher-protection controller or replacement for professional engineering judgment.
>
> The application must not be used as the sole basis for safety-critical operational decisions.
>
> No verified claim of real-world downtime reduction, financial savings or plant-level detection accuracy is made.
>
> Industrial deployment would require independent validation, appropriate authorization and qualified engineering oversight.

---

<div align="center">

## OreSentinel AI

**Computer Vision × Industrial Engineering × Operational Intelligence**

*Building a measurable foundation for more informed industrial decisions.*

<br>

[![GitHub](https://img.shields.io/badge/GitHub-View_Repository-181717?style=for-the-badge&logo=github)](https://github.com/dk0204-tech/Oresentinal)

[![Research](https://img.shields.io/badge/Focus-Engineering_Research-2563eb?style=for-the-badge)](#research-roadmap)

<br>

**Observe. Evaluate. Improve.**

Copyright © 2026 OreSentinel AI Contributors.

</div>
