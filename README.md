# ClinicWorks — Clinical Document Processing Platform

ClinicWorks is a TypeScript monorepo application for uploading clinical PDF documents, extracting **Blood Pressure (BP)** and **HbA1c** measurements via **Azure AI Document Intelligence** and **Azure OpenAI**, applying deterministic clinical rules, tracking confidence scores, and managing retry history in **Azure Database for PostgreSQL**.

> **Synthetic Data Notice:** This development environment and infrastructure are intended for **synthetic clinical documents only**. Do not upload real patient records or unnecessary PII.

---

## 1. Architecture & Document Processing Workflow

```mermaid
flowchart LR
    User["Clinician / Reviewer Browser"] --> WebApp["Linux Web App (app-clinicworks-dev-cin-001)<br/>React SPA + Express REST API (Node 24)"]
    User -.->|"Container Alternative"| ContainerApp["Azure Container App (ca-clinicworks-dev-cin)<br/>Docker clinicworks:v1 via ACR"]
    WebApp -->|"Upload PDF (Managed Identity)"| Blob["Private Blob Storage<br/>stclinicworksdevcin / clinical-documents"]
    WebApp -->|"Persist & Poll (TLS)"| PG["PostgreSQL Flexible Server<br/>psql-clinicworks-dev-isc / clinicworks"]
    WebApp -->|"Server-side HTTPS POST<br/>(Key Vault Secret)"| LogicApp["Azure Logic App<br/>logic-clinicworks-dev-cin"]
    LogicApp -->|"202 Accepted + Async Invoke<br/>(Function Key)"| Func["Windows Function App<br/>func-clinicworks-dev-cin (Node 24)"]
    Func -->|"Read Original PDF (MI)"| Blob
    Func -->|"OCR prebuilt-read (MI)"| DI["Azure AI Document Intelligence<br/>di-clinicworks-dev-cin"]
    Func -->|"JSON Extraction (MI)"| OAI["Azure OpenAI (gpt-4.1-mini)<br/>oai-clinicworks-dev-sin"]
    Func -->|"Deterministic Clinical Rules<br/>& Atomic Update"| PG
    WebApp & Func & ContainerApp -->|"Secrets (MI)"| KV["Azure Key Vault<br/>kv-clinicworks-dev-cin"]
    WebApp & Func & ContainerApp -->|"Telemetry"| AppInsights["Application Insights<br/>appi-clinicworks-dev-cin"]
```

### End-to-End Processing Flow
1. **Upload (`POST /api/documents`)**: Validates PDF header/MIME/size (max 10 MB), stores the original PDF once at `documents/<documentId>.pdf` in private Blob Storage (`ifNoneMatch: '*'`), creates `documents` (`PENDING`), and atomically locks the row (`SELECT ... FOR UPDATE`) to create `processing_attempts` (`attempt #1`, `PROCESSING`).
2. **Async Orchestration**: Backend invokes `logic-clinicworks-dev-cin` server-side with `{ documentId, attemptId, attemptNumber, triggerType }`. Logic App immediately returns `202 Accepted` and invokes `POST /api/process-document` on `func-clinicworks-dev-cin`.
3. **OCR, AI & Clinical Rules**: Function App atomically claims the attempt (`claimAttemptForExecution` — idempotent skip if already completed), reads the PDF from Blob Storage, runs Document Intelligence (`prebuilt-read`), calls Azure OpenAI (`gpt-4.1-mini`, strict JSON mode + Joi validation), applies shared deterministic clinical rules (`@clinicworks/shared/clinical`), and persists `extracted_results`, `processing_attempts`, and `documents` in one PostgreSQL transaction.
4. **Live UI Refresh & Retry (`POST /api/documents/:documentId/processing-attempts`)**: React Upload, Documents, and Document Detail pages automatically poll while `PENDING`/`PROCESSING`. Retries lock the row (`SELECT ... FOR UPDATE`) to block concurrent retries (`409 Conflict`), reuse the original Blob PDF, and append a new attempt record.

---

## 2. Azure Resources (`rg-clinicworks-dev-centralindia`)

| Resource | Name | Region | Responsibility |
| :--- | :--- | :--- | :--- |
| App Service Plan & Web App | `asp-clinicworks-dev-cin` (`F1`), `app-clinicworks-dev-cin-001` | `centralindia` | Hosts Express API + React SPA (Linux Node.js 24 LTS) |
| Function App & Plan | `ASP-rgclinicworksdevcentralindia-a65d` (`Y1`), `func-clinicworks-dev-cin` | `centralindia` | Serverless document OCR, OpenAI extraction, clinical rules & DB persistence (Windows Consumption Node 24) |
| Logic App | `logic-clinicworks-dev-cin` | `centralindia` | Decoupled async orchestration between Web App and Function App |
| Storage Account & Container | `stclinicworksdevcin` (`Standard_LRS`), `clinical-documents` | `centralindia` | Private PDF storage (`publicAccess: None`, TLS 1.2) |
| PostgreSQL Flexible Server | `psql-clinicworks-dev-isc` (PG 18, `Standard_D4ds_v4`, DB `clinicworks`) | `indiasouthcentral` | Relational persistence (`documents`, `extracted_results`, `processing_attempts`, `schema_migrations`) |
| Key Vault | `kv-clinicworks-dev-cin` (`Standard`, RBAC) | `centralindia` | Stores `DATABASE_URL` and `LOGIC_APP_TRIGGER_URL` secrets |
| Document Intelligence | `di-clinicworks-dev-cin` (`F0`) | `centralindia` | OCR (`prebuilt-read`) for selectable and scanned PDFs |
| Azure OpenAI | `oai-clinicworks-dev-sin` (`S0`), deployment `gpt-4.1-mini` | `southindia` | Structured non-PII JSON candidate extraction |
| Container Registry & Apps | `acrclinicworksdevcin` (`Basic`), `cae-clinicworks-dev-cin`, `ca-clinicworks-dev-cin` | `centralindia` | Containerized deployment of `clinicworks:v1` (Consumption, port `4000`) |
| Monitoring | `appi-clinicworks-dev-cin` + shared Log Analytics Workspace (`DefaultResourceGroup-CID`) | `centralindia` | Application telemetry, Live Metrics, alerts, and availability tests |

---

## 3. Clinical Extraction Rules (Deterministic)

Implemented in [packages/shared/src/clinical/](packages/shared/src/clinical/clinicalRulesEngine.ts) and shared identically by Backend and Function App (see [docs/clinical-rules.md](docs/clinical-rules.md)):

- **Blood Pressure (BP)**:
  - **Age Exclusion**: Omitted (`null`) if `patientAge < 18`.
  - **Filtering**: Excludes `goal`, `target`, `previous`, `historical`, `past`, `reference_range`, `example` contexts/labels and invalid pairs (`systolic <= diastolic` or out-of-range).
  - **Selection**: Selects the **most recent** valid reading by date; if dates are missing or tied, selects the reading with the **lowest `systolic + diastolic` sum**.
- **HbA1c**:
  - **Filtering**: Excludes goals, targets, historical readings, and reference ranges.
  - **Selection**: Selects the **lowest** valid HbA1c percentage (`2.0%–25.0%`).
  - **Assignment-Specific Classification** *(not a clinical diagnosis)*: `> 5.9` → **Diabetes** (evaluated first), `> 5.7` → **Prediabetes**, otherwise **Normal**.
- **Confidence & Status**: Uses combined OCR/model confidence (or heuristic fallback locally). Auto-approves (`SUCCESS`) when confidence `>= 0.75` and required fields are satisfied; otherwise flags `NEEDS_REVIEW`. Processing errors persist `FAILED` (retryable).

---

## 4. Local Development & Environment Configuration

**Prerequisites**: Node.js `24.x`, npm `10+`, PostgreSQL `16+` (or Docker Compose).

```bash
cp .env.example .env
npm install
docker compose up -d postgres
npm run db:migrate
npm run generate:samples   # Generates synthetic PDFs in ./sample-pdfs (gitignored)
npm run dev                # Starts shared watcher, backend (:4000), and frontend (:5173)
```

Key scripts: `npm run build`, `npm run typecheck`, `npm run lint`, `npm run package:webapp`, `npm run package:functions`, `npm run package:all`.

When `APPLICATIONINSIGHTS_CONNECTION_STRING` is empty and `PROCESSING_PROVIDER=mock`, ClinicWorks runs locally with `MockDocumentProcessor` and `LocalStorageService` without requiring Azure credentials.

---

## 5. Deployment Guides

### Web App & Function App (ZIP Deployment)
```bash
npm ci && npm run package:all

# Linux Web App (Node.js 24, startup: npm start)
az webapp deploy \
  --resource-group rg-clinicworks-dev-centralindia \
  --name app-clinicworks-dev-cin-001 \
  --src-path artifacts/webapp.zip \
  --type zip

# Windows Consumption Function App (Node.js 24)
az functionapp deployment source config-zip \
  --resource-group rg-clinicworks-dev-centralindia \
  --name func-clinicworks-dev-cin \
  --src artifacts/functions.zip
```

### Logic App Orchestration (`logic-clinicworks-dev-cin`)
- Workflow definition: [infrastructure/azure/logic-app-workflow.json](infrastructure/azure/logic-app-workflow.json).
- Trigger: HTTP POST (`{ documentId, attemptId, attemptNumber?, triggerType? }`) → `Respond_Accepted` (`202`) → `Invoke_Process_Document_Function` (`POST /api/process-document` with `x-functions-key: @parameters('functionAppKey')`, `SecureString` parameter, `secureData.properties: ["inputs"]`, exponential retry count `2`).
- Store the generated HTTP trigger URL in `kv-clinicworks-dev-cin` and reference it via `LOGIC_APP_TRIGGER_URL` on the Web App / Container App (never exposed to the frontend).

### Docker, ACR & Container Apps
- Root multi-stage [Dockerfile](Dockerfile) (`node:24-alpine`, non-root user `clinicworks`, port `4000`, serves backend + React SPA) and [.dockerignore](.dockerignore).
```bash
docker build -t clinicworks:v1 .
az acr login --name acrclinicworksdevcin
docker tag clinicworks:v1 acrclinicworksdevcin.azurecr.io/clinicworks:v1
docker push acrclinicworksdevcin.azurecr.io/clinicworks:v1
```
- `ca-clinicworks-dev-cin` runs on `cae-clinicworks-dev-cin` (Consumption), pulls from ACR via System-Assigned Managed Identity (`AcrPull`), exposes external ingress on port `4000`, and resolves `DATABASE_URL` and `LOGIC_APP_TRIGGER_URL` via Key Vault secret references.

---

## 6. Azure DevOps CI/CD, Branching & Repository Synchronization

- Pipeline: [azure-pipelines.yml](azure-pipelines.yml).
- **Branching Strategy**: Feature branches → PR into `development` (runs `BuildAndPackage`: `npm ci`, `build`, `typecheck`, `lint`, Bicep compilation + `dev`/`test`/`prod` parameter validation, `package:webapp`, `package:functions`) → PR into `main` (runs `BuildAndPackage` + `DeployDev`).
- **Azure Repos PR Validation**: PR triggers in YAML require enabling a **Build Validation Branch Policy** on `development` and `main` in Azure DevOps (**Repos → Branches → Branch policies**).
- **OIDC / Workload Identity Federation**: `DeployDev` uses standard jobs with `AzureCLI@2` and service connection `sc-clinicworks-azure-wif` (zero embedded secrets) to deploy `webapp.zip` and `functions.zip` exclusively from `refs/heads/main`.
- **Opt-In Bicep Infrastructure Deployment**: `InfraWhatIf` and `InfraDeploy` stages are **disabled by default** (`runInfraWhatIf=false`, `deployInfrastructure=false`), restricted to `main`, require secret pipeline variables (`CLINICWORKS_PG_ADMIN_PASSWORD`, `CLINICWORKS_LOGIC_APP_FUNCTION_KEY`), and enforce a `ManualValidation@0` approval gate after reviewing `what-if`.
- **GitHub & Azure Repos Synchronization**:
  - `origin` (GitHub: `git@github.com:anujmindfire/clinicworks.git`) is the code collaboration source.
  - `azure` (Azure Repos: `https://dev.azure.com/clinicworks-devops/ClinicWorks/_git/ClinicWorks`) is the CI/CD deployment source.
  - Sync commands (never remove either remote):
    ```bash
    git push origin development
    git push azure development
    # After merging PR development -> main in Azure Repos:
    git fetch azure && git checkout main && git pull azure main && git push origin main
    ```

---

## 7. Security, Identity & Key Vault

- **Managed Identities**: System-Assigned Managed Identities enabled on `app-clinicworks-dev-cin-001`, `func-clinicworks-dev-cin`, and `ca-clinicworks-dev-cin`.
- **RBAC Assignments**:
  - `Storage Blob Data Contributor` on `stclinicworksdevcin` (Web App, Container App)
  - `Storage Blob Data Owner` on `stclinicworksdevcin` (Function App — required for identity-based `AzureWebJobsStorage__accountName` host blob leases because `stclinicworksdevcin` is shared between Function host storage and clinical PDFs)
  - `Key Vault Secrets User` on `kv-clinicworks-dev-cin` (Web App, Function App, Container App)
  - `Cognitive Services User` on `di-clinicworks-dev-cin` (Function App)
  - `Cognitive Services OpenAI User` on `oai-clinicworks-dev-sin` (Function App)
  - `AcrPull` on `acrclinicworksdevcin` (Container App)
- **Authentication & Data Protection**: Microsoft Entra ID EasyAuth protects `app-clinicworks-dev-cin-001`; PostgreSQL enforces strict TLS (`rejectUnauthorized: true`); Blob container `clinical-documents` is private; no credentials or clinical text are logged.

---

## 8. Infrastructure as Code (Modular Bicep)

Modular Bicep lives under [infrastructure/azure/](infrastructure/azure/README.md):
- Entry point: [main.bicep](infrastructure/azure/main.bicep) orchestrating 11 modules (`monitoring`, `storage`, `keyVault`, `postgres`, `aiServices`, `webApp`, `functionApp`, `logicApp`, `containers`, `rbac`, `diagnostics`).
- Environment parameter files: [dev.bicepparam](infrastructure/azure/parameters/dev.bicepparam) (references existing shared Log Analytics Workspace), [test.bicepparam](infrastructure/azure/parameters/test.bicepparam), and [prod.bicepparam](infrastructure/azure/parameters/prod.bicepparam) (HA, ZRS, purge protection, `P1v3`).
- Secure parameters (`CLINICWORKS_PG_ADMIN_PASSWORD`, `CLINICWORKS_LOGIC_APP_FUNCTION_KEY`) are read from environment variables via `readEnvironmentVariable()` — never committed.
- **Pre-Deployment Preservation**: Before running `az deployment group create` against an existing environment, preserve Entra ID EasyAuth app settings (`WEBSITE_AUTH_AAD_ALLOWED_TENANTS`, `MICROSOFT_PROVIDER_AUTHENTICATION_SECRET`) via `webAppAdditionalAppSettings` and ensure Key Vault secrets (`database-url`, `logic-app-trigger-url`) exist.

---

## 9. Monitoring, Telemetry & KQL Examples

- **Web App Telemetry**: `@azure/monitor-opentelemetry` (`v1.21.0`) initialized first in [apps/backend/src/telemetry/azureMonitor.ts](apps/backend/src/telemetry/azureMonitor.ts) when `APPLICATIONINSIGHTS_CONNECTION_STRING` is set (`OTEL_SERVICE_NAME` distinguishes `clinicworks-webapp-*`, `clinicworks-containerapp-*`, and `func-clinicworks-dev-cin`). Collects HTTP requests, duration, failures/exceptions, PostgreSQL (`pg`) dependencies, Azure SDK dependencies, sanitized Logic App dependency spans, document outcome spans (`clinicworks.document.outcome`), and Live Metrics.
- **Function App Telemetry**: Native Azure Functions v4 + `applicationinsights` reporting to `appi-clinicworks-dev-cin`.
- **Azure Monitor Alerts & Action Group**: Existing Portal-managed `ag-clinicworks-dev-cin` action group, availability test (`test-clinicworks-availability-dev-cin-appi-clinicworks-dev-cin`), and 7 metric alerts (`Http5xx > 0` for Web App and Function App, `AverageMemoryWorkingSet` for Web App, `RunsFailed > 0` for Logic App, and `cpu_percent`/`memory_percent`/`connections_failed` for PostgreSQL).

### Useful KQL Queries (`appi-clinicworks-dev-cin`)
```kql
// 1. Recent API failures and slow requests by cloud role
requests
| where timestamp > ago(24h)
| summarize total=count(), failed=countif(success == false), p95Ms=percentile(duration, 95) by cloud_RoleName, name
| order by failed desc, p95Ms desc

// 2. Internal FAILED document outcomes (including Logic App dispatch failures returning HTTP 201)
dependencies
| where timestamp > ago(24h)
| where name == "clinicworks.document.outcome"
| where tostring(customDimensions["clinicworks.outcome.failed"]) == "true"
   or tostring(customDimensions["clinicworks.document.status"]) == "FAILED"
| project
    timestamp,
    cloud_RoleName,
    documentId = tostring(customDimensions["clinicworks.document.id"]),
    attemptId = tostring(customDimensions["clinicworks.attempt.id"]),
    attemptNumber = toint(customDimensions["clinicworks.attempt.number"]),
    status = tostring(customDimensions["clinicworks.document.status"]),
    processingMode = tostring(customDimensions["clinicworks.processing.mode"]),
    triggerType = tostring(customDimensions["clinicworks.trigger.type"]),
    errorCode = tostring(customDimensions["clinicworks.error.code"])
| order by timestamp desc

// 3. Outgoing dependency latency (PostgreSQL, Blob Storage, Logic App, AI)
dependencies
| where timestamp > ago(24h)
| summarize calls=count(), failures=countif(success == false), avgMs=avg(duration) by cloud_RoleName, type, target
| order by failures desc, avgMs desc
```

---

## 10. Manual Testing & Troubleshooting

1. **Health Checks**:
   - Web App: `GET https://app-clinicworks-dev-cin-001.azurewebsites.net/api/health` → expect `database.status = "connected"`.
   - Function App: `GET https://func-clinicworks-dev-cin.azurewebsites.net/api/health` (with `x-functions-key`).
2. **End-to-End Verification**:
   - Upload `sample-pdfs/synthetic-adult-complete.pdf` → verify card shows `Document Uploaded — Processing`, auto-refreshes to `SUCCESS`, and displays BP, HbA1c, and confidence.
   - Upload `sample-pdfs/synthetic-scanned-readable.pdf` (300 DPI raster image, no text layer) → verify Document Intelligence OCR extracts `132/84 mmHg`, `6.2%` (`Diabetes`), age `45`.
   - Upload `sample-pdfs/synthetic-pediatric-under18.pdf` → verify BP is omitted for age `< 18`.
   - Test **Retry Processing** on a `FAILED` or `NEEDS_REVIEW` document → verify attempt count increments without re-uploading the PDF and concurrent retries return `409 Conflict`.
3. **Troubleshooting**:
   - Stuck in `PROCESSING`: Check Logic App run history (`logic-clinicworks-dev-cin`) and Function App logs (`func-clinicworks-dev-cin`).
   - Database TLS/firewall errors: Verify PostgreSQL firewall allows Web App & Function App outbound IPs and `DATABASE_URL` Key Vault reference resolved (green checkmark in App Service Environment Variables).

---

## 11. Known Limitations

- **Bicep validated, not deployed**: Modular Bicep templates were compiled (`az bicep build`), validated (`az deployment group validate`), and previewed (`az deployment group what-if`), but `az deployment group create` has not been executed.
- **Public networking (development limitation)**: Development resources (PostgreSQL, Storage, Key Vault, AI services, ACR) use public endpoints with TLS 1.2+, RBAC, and firewall rules rather than VNet integration or Private Endpoints.
- **Shared Function host storage & broader RBAC**: `stclinicworksdevcin` serves both Function App host storage (`AzureWebJobsStorage__accountName`) and the private `clinical-documents` container, requiring `Storage Blob Data Owner` for the Function App MI; production should separate host storage from clinical document storage.
- **No automated test suite**: Automated unit/integration tests are intentionally not implemented; verification is manual plus build/typecheck/lint checks.
- **Portal-managed alert rules outside Bicep**: The 8 existing Azure Monitor alert rules, action group (`ag-clinicworks-dev-cin`), and availability web test are managed in Azure Portal and not yet codified in Bicep.
- **Independent Container App authentication**: `ca-clinicworks-dev-cin` authentication is configured independently of Web App (`app-clinicworks-dev-cin-001`) Microsoft Entra ID EasyAuth.
- **Pending live Web App OpenTelemetry verification**: `@azure/monitor-opentelemetry` is implemented and verified locally, but live ingestion into `appi-clinicworks-dev-cin` is pending deployment of the updated Web App artifact.
- **Async processing outcomes in Web App telemetry**: In Logic App async mode, final `SUCCESS`/`NEEDS_REVIEW`/`FAILED` processing outcomes occur in the Function App (captured by Function App telemetry), whereas Web App telemetry captures upload/retry dispatch and dispatch failures.
- **Synthetic data only**: The development environment is intended exclusively for synthetic clinical PDFs, not real patient data.
