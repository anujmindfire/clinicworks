# ClinicWorks System Architecture

## Modular Local + Azure-Ready Design

ClinicWorks centralizes common platform infrastructure (`models/`, `database/`, `config/`, `middleware/`, `repositories/`, `validation/`, `schemas/`, `types/`, `constants/`, `utils/`) inside `packages/shared`, while `apps/backend` owns HTTP routes, controllers, clinical business rules, and storage/AI adapters, and `apps/frontend` renders the React SPA.

```mermaid
flowchart TB
    User["Clinician / Operator Browser"] --> Frontend["apps/frontend (React + TypeScript + Tailwind)"]
    Frontend -->|"REST JSON + Multipart PDF"| API["apps/backend (Express Routes & Controllers)"]

    subgraph Shared["packages/shared (@clinicworks/shared)"]
        Validation["Joi Validation (validation/ & schemas/)"]
        Middleware["Express Middleware (Joi, Multer, Pino, Error)"]
        Models["Sequelize Models (models/)"]
        DB["Database Connection & SQL Migrations (database/)"]
        Repo["Repositories (Sequelize + In-Memory)"]
        Config["Config & Pino Logger (config/)"]
    end

    subgraph Backend["apps/backend"]
        API --> Validation
        API --> Middleware
        API --> DocService["DocumentService & DashboardService"]
        DocService --> ClinicalEngine["Clinical Rules Engine (BP, HbA1c, Confidence)"]
        DocService --> StorageIface["IStorageService"]
        DocService --> ProcIface["IDocumentProcessor"]
        DocService --> Repo
    end

    subgraph LocalAdapters["Local Development (Active)"]
        StorageIface --> LocalFS["LocalStorageService (./uploads)"]
        ProcIface --> MockProc["MockDocumentProcessor (Selectable Text + Mock Scanned)"]
        Repo --> LocalPG["PostgreSQL 16 (Sequelize + pg)"]
    end

    subgraph AzureAdapters["Future Microsoft Azure (Central India)"]
        StorageIface -.-> Blob["Azure Blob Storage (Managed Identity)"]
        ProcIface -.-> DocIntel["Azure AI Document Intelligence + Azure OpenAI"]
        Repo -.-> AzurePG["Azure Database for PostgreSQL"]
        API -.-> AppInsights["Azure Monitor / App Insights"]
        API -.-> KeyVault["Azure Key Vault + Entra ID"]
        DocService -.-> AsyncFlow["Azure Functions + Logic Apps"]
    end
```

## Document Upload & Retry Sequence

```mermaid
sequenceDiagram
    participant UI as React Frontend
    participant API as Express Backend
    participant Storage as IStorageService
    participant Proc as IDocumentProcessor
    participant Rules as ClinicalRulesEngine
    participant DB as PostgreSQL (Sequelize)

    UI->>API: POST /api/documents/upload (PDF)
    API->>Storage: saveFile(buffer, documentId)
    API->>DB: DocumentModel.create (PENDING)
    API->>DB: ProcessingAttemptModel.create (#1, PROCESSING)
    API->>Proc: extract(buffer, context)
    alt Extraction Succeeds
        Proc-->>API: RawDocumentExtraction
        API->>Rules: evaluateClinicalExtraction()
        Rules-->>API: ClinicalEvaluationResult
        API->>DB: ExtractedResultModel.upsert + update attempt & document
    else Extraction Fails
        Proc-->>API: Error
        API->>DB: Update attempt & document (FAILED)
    end
    API-->>UI: 201 Created (DocumentWithDetails)

    Note over UI,DB: Later retry on FAILED document
    UI->>API: POST /api/documents/:id/retry
    API->>Storage: getFile(original file_path)
    API->>DB: ProcessingAttemptModel.create (#2, PROCESSING)
    API->>Proc: extract(originalBuffer, attemptNumber=2)
    API->>DB: ExtractedResultModel.upsert + update attempt #2 & existing document
    API-->>UI: 200 OK (Updated DocumentWithDetails)
```
