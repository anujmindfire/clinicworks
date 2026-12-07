# ClinicWorks — Clinical Document Processing Platform

ClinicWorks is a modular, TypeScript-first monorepo application for uploading clinical PDF documents, extracting **Blood Pressure (BP)** and **HbA1c** measurements, applying deterministic clinical processing rules, tracking confidence scores, and managing retry history.

The initial release provides a complete local development foundation (React + Express + Sequelize + PostgreSQL + Joi + Docker Compose + local mock processor) designed with clean service interfaces for incremental deployment on **Microsoft Azure** (preferred starting region: **Central India**).

> **Mock Processor Transparency Notice:** When Azure AI services are not configured (`PROCESSING_PROVIDER=mock`), ClinicWorks uses a clearly labeled local development processor (`MockDocumentProcessor`). Selectable-text PDFs are parsed locally with rule-based extraction; scanned/image-based PDFs return simulated review records flagged `NEEDS_REVIEW`. It does **not** perform real AI or OCR processing.

---

## Architecture

```mermaid
flowchart LR
    Browser["Web Browser"] --> Frontend["apps/frontend (React + Vite + Tailwind)"]
    Frontend -->|"REST /api/*"| Backend["apps/backend (Express Routes, Controllers, Clinical Services)"]
    Shared["packages/shared (Sequelize Models, DB, Config, Joi Validation, Middleware, Repositories, Utils, Types, Constants)"] --> Backend
    Shared -->|"Browser-safe Types, Constants & Utils"| Frontend

    subgraph Core["Shared Infrastructure & Backend Adapters"]
        Backend --> Rules["Clinical Rules Engine (BP, HbA1c, Confidence)"]
        Backend --> Storage["IStorageService"]
        Backend --> Processor["IDocumentProcessor"]
        Shared --> Repo["IDocumentRepository (Sequelize)"]
    end

    Storage --> LocalFS["Local Filesystem (./uploads)"]
    Storage -.->|"Future"| AzureBlob["Azure Blob Storage"]
    Processor --> MockProc["MockDocumentProcessor (Local Dev)"]
    Processor -.->|"Future"| AzureAI["Azure AI Document Intelligence + Azure OpenAI"]
    Repo --> Postgres["PostgreSQL 16 (Sequelize + pg)"]
    Repo -.->|"Future"| AzurePG["Azure Database for PostgreSQL"]
```

For detailed sequence diagrams, see [docs/architecture.md](docs/architecture.md).

---

## Technology Stack

- **Frontend (`apps/frontend`)**: React 19, TypeScript (`.ts`/`.tsx` imports, arrow functions), Vite 6, React Router, Axios, Tailwind CSS v4, React Hook Form, Lucide Icons, Vitest + Testing Library
- **Backend (`apps/backend`)**: Node.js, Express.js, TypeScript, Helmet, CORS, Clinical Rules Engine, Storage & Processing Adapters, Vitest + Supertest
- **Shared (`packages/shared`)**:
  - **Sequelize + PostgreSQL** models (`models/`), connection & SQL migrations (`database/`)
  - **Joi** validation schemas (`validation/`, `schemas/`)
  - **Config & Logging** (`config/` — Joi-validated env + Pino structured logger)
  - **Express Middleware** (`middleware/` — Joi request validation, Multer PDF upload, Pino HTTP logger, centralized error handler)
  - **Repositories** (`repositories/` — Sequelize PostgreSQL repository + in-memory test repository)
  - **Types, Constants, & Common Arrow Utility Functions** (`types/`, `constants/`, `utils/`)
- **Tooling & DevOps**: npm Workspaces, ESLint 9 (flat config), Prettier, Docker & Docker Compose, GitHub Actions CI, Azure Bicep blueprint

---

## Monorepo Structure

```text
clinicworks/
├── apps/
│   ├── frontend/              # React + TypeScript + Vite web application
│   └── backend/               # Express routes, controllers, clinical rules, storage & AI adapters
├── packages/
│   └── shared/                # Common shared package (Sequelize models, DB, config, middleware,
│                              # repositories, Joi validation, schemas, types, constants, utils)
├── infrastructure/
│   └── azure/                 # Bicep IaC blueprint & Central India deployment plan
├── docs/                      # API, architecture, and clinical rules documentation
├── scripts/                   # Local setup and synthetic sample PDF generator
├── tests/                     # End-to-end REST API integration tests
├── .github/workflows/         # CI pipeline (lint, typecheck, test, build)
├── docker-compose.yml         # Local PostgreSQL + Backend + Frontend stack
├── Dockerfile                 # Production multi-stage backend image
├── .env.example               # Environment configuration template (no secrets)
├── eslint.config.js           # Root ESLint flat config
├── .prettierrc                # Root Prettier config
└── tsconfig.base.json         # Shared TypeScript compiler options
```

---

## Prerequisites

- **Node.js** `>= 20.x` (tested on Node 22/24)
- **npm** `>= 10.x`
- **PostgreSQL 16** (or **Docker** + **Docker Compose**)

---

## Installation & Environment Configuration

1. Copy the environment template and adjust values if needed:

```bash
cp .env.example .env
```

2. Install all workspace dependencies and build `@clinicworks/shared`:

```bash
npm install
npm run build:shared
```

Key environment variables (validated via **Joi** on startup in `packages/shared/src/validation/envValidation.ts`):

| Variable              | Default                                                                        | Description                                                   |
| --------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `BACKEND_PORT`        | `4000`                                                                         | Express API listening port                                    |
| `CORS_ORIGIN`         | `http://localhost:5173`                                                        | Allowed frontend origin(s), comma-separated                   |
| `DATABASE_URL`        | `postgresql://clinicworks:clinicworks_dev_password@localhost:5432/clinicworks` | PostgreSQL connection string                                  |
| `REPOSITORY_DRIVER`   | `postgres`                                                                     | `postgres` (Sequelize default) or `memory` (dev/test dry-run) |
| `STORAGE_PROVIDER`    | `local`                                                                        | `local` or `azure_blob` (future)                              |
| `LOCAL_STORAGE_PATH`  | `./uploads`                                                                    | Local PDF storage directory (gitignored)                      |
| `MAX_UPLOAD_SIZE_MB`  | `10`                                                                           | Maximum PDF upload size                                       |
| `PROCESSING_PROVIDER` | `mock`                                                                         | `mock` (local dev) or `azure_ai` (future)                     |
| `VITE_API_BASE_URL`   | `http://localhost:4000/api`                                                    | API base URL used by Vite frontend                            |

Never commit `.env` or uploaded documents to Git.

---

## Database Setup & Migrations (PostgreSQL + Sequelize)

Start a local PostgreSQL instance with Docker Compose:

```bash
docker compose up -d postgres
```

Run idempotent SQL migrations (`documents`, `extracted_results`, `processing_attempts`, indexes, constraints, and `updated_at` trigger):

```bash
npm run db:migrate
```

- Sequelize ORM schemas live in `packages/shared/src/models/` (`Document.ts`, `ExtractedResult.ts`, `ProcessingAttempt.ts`).
- Database connection and SQL migrations live in `packages/shared/src/database/`.
- No unnecessary patient-identifying information (PII) is stored.

---

## Local Development Commands

```bash
# Start shared watcher, backend (port 4000), and frontend (port 5173) together
npm run dev

# Or start services individually
npm run dev:backend
npm run dev:frontend

# Generate synthetic clinical sample PDFs in ./sample-pdfs (gitignored)
npm run generate:samples

# Lint & format
npm run lint
npm run format
npm run format:check

# Typecheck & production build
npm run typecheck
npm run build
```

Local URLs:

- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:4000/api`
- **Health Check**: `http://localhost:4000/api/health`

---

## API Endpoints Summary

| Method | Endpoint                   | Description                                                              |
| ------ | -------------------------- | ------------------------------------------------------------------------ |
| `GET`  | `/api/health`              | Service, database, storage, and processor health status                  |
| `POST` | `/api/documents/upload`    | Upload PDF (`multipart/form-data`, field `file`), store, and process     |
| `GET`  | `/api/documents`           | List documents with status filter, search, and pagination                |
| `GET`  | `/api/documents/:id`       | Get document metadata, extracted clinical results, and attempt history   |
| `POST` | `/api/documents/:id/retry` | Retry failed/review document reusing original stored file                |
| `GET`  | `/api/dashboard/summary`   | Aggregate status counts, avg confidence, HbA1c distribution, recent docs |

See full request/response schemas in [docs/api.md](docs/api.md) and business rules in [docs/clinical-rules.md](docs/clinical-rules.md).

---

## Testing Instructions

Run all backend unit tests, REST API integration tests, and frontend component tests:

```bash
npm test
```

Run workspace-specific suites:

```bash
npm run test:backend
npm run test:frontend
```

---

## Docker Instructions

Run the entire stack (PostgreSQL + Backend + Nginx Frontend) via Docker Compose:

```bash
docker compose up --build
```

Docker URLs:

- **Frontend (Nginx)**: `http://localhost:8080`
- **Backend API**: `http://localhost:4000/api`
- **PostgreSQL**: `localhost:5432`

---

## Future Microsoft Azure Deployment Plan

ClinicWorks is structured around swappable adapters (`IStorageService`, `IDocumentProcessor`, `IDocumentRepository`, `ISecretProvider`, `ITelemetryService`) and shared core modules in `packages/shared` (ready to be shared directly by future **Azure Functions** workers) with **Central India (`centralindia`)** as the preferred starting region:

- **Hosting**: Azure App Service (primary) + Azure Container Apps (separate container deployment exercise via Azure Container Registry)
- **Storage & Data**: Azure Blob Storage (original PDFs) + Azure Database for PostgreSQL Flexible Server
- **AI & OCR**: Azure AI Document Intelligence (OCR/layout) + Azure OpenAI (structured extraction assistance), always feeding into the deterministic `clinicalRulesEngine`
- **Async & Orchestration**: Azure Functions + Azure Logic Apps
- **Security & Identity**: Microsoft Entra ID, Managed Identity, Azure Key Vault
- **Monitoring & CI/CD**: Azure Monitor, Application Insights, Log Analytics, Azure DevOps, and Bicep IaC

See [infrastructure/azure/README.md](infrastructure/azure/README.md) and [infrastructure/azure/main.bicep](infrastructure/azure/main.bicep) for the blueprint and pre-deployment regional verification checklist.
