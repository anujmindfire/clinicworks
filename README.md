# ClinicWorks — Clinical Document Processing Platform

ClinicWorks is a lightweight clinical document processing platform built on **Azure** (TypeScript monorepo). Users upload clinical PDFs (selectable-text or scanned images), the system classifies each document (**BP** or **HbA1c**), extracts the clinical value using **Azure AI Document Intelligence** and **Azure OpenAI**, applies deterministic business rules, stores results in **PostgreSQL**, and supports reprocessing via **Retry**.

---

## Architecture & Workflow

```mermaid
flowchart LR
    User["Web UI (React)"] --> WebApp["Azure Web App (Express API + SPA)"]
    WebApp --> Blob["Azure Blob Storage (PDFs)"]
    WebApp --> PG["Azure PostgreSQL"]
    WebApp --> LogicApp["Azure Logic App"]
    LogicApp --> Func["Azure Function App"]
    Func --> Blob
    Func --> DI["Document Intelligence (OCR)"]
    Func --> OAI["Azure OpenAI (gpt-4.1-mini)"]
    Func --> PG
```

1. **Upload** (`POST /api/documents`): Validates the PDF, stores it in private Blob Storage, creates a `documents` record and `processing_attempts` row, and triggers the Logic App.
2. **Orchestrate**: Logic App responds `202 Accepted` and invokes the Azure Function (`POST /api/process-document`).
3. **Extract & Evaluate**: The Function runs OCR (`prebuilt-read`), extracts structured JSON via Azure OpenAI, runs deterministic clinical rules (`@clinicworks/shared/clinical`), and saves the result (`SUCCESS`, `NEEDS_REVIEW`, or `FAILED`) in PostgreSQL.
4. **View & Retry**: The web dashboard auto-refreshes status and lets users reprocess any completed or failed document using **Retry** (reusing the original stored PDF).

---

## Azure Resources (`rg-clinicworks-dev-centralindia`)

| Component    | Azure Resource                                       | Purpose                                                                  |
| :----------- | :--------------------------------------------------- | :----------------------------------------------------------------------- |
| Web App      | `app-clinicworks-dev-cin-001` (`F1`, Node 24)        | Hosts React UI + Express REST API                                        |
| Logic App    | `logic-clinicworks-dev-cin`                          | Orchestrates async processing workflow                                   |
| Function App | `func-clinicworks-dev-cin` (`Y1`, Node 24)           | Runs OCR, OpenAI extraction, clinical rules & DB updates                 |
| PostgreSQL   | `psql-clinicworks-dev-isc` (DB: `clinicworks`)       | Stores `documents`, `extracted_results`, `processing_attempts`           |
| Blob Storage | `stclinicworksdevcin` / `clinical-documents`         | Private storage for uploaded PDFs                                        |
| AI Services  | `di-clinicworks-dev-cin` + `oai-clinicworks-dev-sin` | OCR (`prebuilt-read`) & JSON extraction (`gpt-4.1-mini`)                 |
| Key Vault    | `kv-clinicworks-dev-cin`                             | Stores `DATABASE_URL` and `LOGIC_APP_TRIGGER_URL` (via Managed Identity) |
| Monitoring   | `appi-clinicworks-dev-cin`                           | Application Insights telemetry, availability test & alerts               |

---

## Clinical Rules & Scoring

All rules are centralized in [`packages/shared/src/clinical/`](packages/shared/src/clinical/clinicalRulesEngine.ts) (details in [`docs/clinical-rules.md`](docs/clinical-rules.md)):

- **Document Type**: Classified as `BP`, `A1C`, `BOTH`, or `UNKNOWN`.
- **Blood Pressure (BP)**:
  - Omitted if patient age `< 18`.
  - Requires valid systolic + diastolic pair; ignores goals, targets, past/previous values.
  - Selects the **most recent** reading by date, or the **lowest `systolic + diastolic` sum** if dates are missing/tied.
- **HbA1c**:
  - Ignores goals, targets, historical examples, and reference ranges.
  - Selects the **lowest** valid value.
  - Classification _(assignment-specific, not a diagnosis)_: `> 5.9` → **Diabetes**, `> 5.7` → **Prediabetes**, otherwise **Normal**.
- **Confidence & Status**:
  - Combines OCR + OpenAI confidence (or local heuristic fallback).
  - `SUCCESS`: confidence `>= 0.80` and expected measure(s) extracted.
  - `NEEDS_REVIEW`: low confidence or missing/ambiguous measure.
  - `FAILED`: technical error (remains visible and retryable).

---

## Quick Start (Local Development)

**Prerequisites:** Node.js 24+, npm 10+, Docker (for local PostgreSQL).

```bash
cp .env.example .env
npm install
docker compose up -d postgres
npm run db:migrate
npm run generate:samples   # Generates sample PDFs in ./sample-pdfs
npm run dev                # Starts shared watcher, backend (:4000), frontend (:5173)
```

Useful scripts:

- `npm run build` — Build all workspaces (`shared`, `backend`, `functions`, `frontend`)
- `npm run typecheck` — TypeScript check across all workspaces
- `npm run lint` — ESLint check
- `npm test` — Run clinical rules unit tests
- `npm run package:all` — Build & package `artifacts/webapp.zip` and `artifacts/functions.zip`

---

## Viewing Records in pgAdmin 4

1. Allow your IP in Azure Portal → **PostgreSQL (`psql-clinicworks-dev-isc`) → Networking → Firewall rules**.
2. In **pgAdmin 4** (**Register → Server**), connect with:
   - **Host**: `psql-clinicworks-dev-isc.postgres.database.azure.com`
   - **Port**: `5432` | **Database**: `clinicworks` | **Username**: `clinicworksadmin`
   - **SSL mode** (_Parameters_ tab): `require`
3. Query processed results:
   ```sql
   SELECT d.id, d.document_type, d.processing_status, d.confidence_score,
          d.processed_by, d.date_processed, r.systolic, r.diastolic,
          r.hba1c_value, r.hba1c_classification
   FROM documents d
   LEFT JOIN extracted_results r ON r.document_id = d.id
   ORDER BY d.created_at DESC;
   ```

---

## CI/CD, Deployment & Infrastructure

- **CI/CD ([`azure-pipelines.yml`](azure-pipelines.yml))**:
  - Pushing/PRing to `development` runs build, typecheck, lint, unit tests, Bicep validation, and artifact packaging.
  - Merging to `main` deploys `webapp.zip` and `functions.zip` to Azure via Workload Identity Federation (`sc-clinicworks-azure-wif`).
- **Infrastructure as Code**: Modular Bicep templates live in [`infrastructure/azure/`](infrastructure/azure/README.md).
- **Monitoring & Alerts**:
  - Web App & Function App report telemetry to `appi-clinicworks-dev-cin`.
  - Health checks: `GET /api/health` on both Web App and Function App.
  - Azure Monitor alerts cover availability, HTTP 5xx failures, Web App memory, Logic App `RunsFailed`, and PostgreSQL CPU, memory, and failed connections (action group `ag-clinicworks-dev-cin`).
