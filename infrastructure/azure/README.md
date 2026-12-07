# ClinicWorks — Microsoft Azure Deployment Plan

> **Important:** No Azure resources are provisioned during local development. Always verify **service availability, regional model quotas, and pricing** in **Central India (`centralindia`)** before deploying.

## Target Azure Services Mapping

| Concern                 | Local Implementation                     | Future Azure Service                                  | Adapter / Module                                                             |
| ----------------------- | ---------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| Web Hosting             | Vite + Express                           | Azure App Service (and Azure Container Apps exercise) | `Dockerfile`, `apps/*/Dockerfile`                                            |
| PDF File Storage        | `LocalStorageService` (`./uploads`)      | Azure Blob Storage (private container)                | `apps/backend/src/services/storage/azureBlobStorageAdapter.ts`               |
| Relational Database     | Local PostgreSQL 16 (Docker + Sequelize) | Azure Database for PostgreSQL Flexible Server         | `packages/shared/src/database/connection.ts` & `packages/shared/src/models/` |
| OCR / Layout Analysis   | `MockDocumentProcessor`                  | Azure AI Document Intelligence                        | `apps/backend/src/services/processing/azureDocumentProcessorAdapter.ts`      |
| Structured Extraction   | `MockDocumentProcessor`                  | Azure OpenAI Service                                  | `apps/backend/src/services/processing/azureDocumentProcessorAdapter.ts`      |
| Async Worker Processing | Synchronous service call                 | Azure Functions (Blob/Queue triggered)                | `DocumentService` + `clinicalRulesEngine`                                    |
| Workflow Orchestration  | Direct retry endpoint                    | Azure Logic Apps (review notifications & retries)     | REST `/api/documents/:id/retry`                                              |
| Secrets Management      | `.env` (gitignored)                      | Azure Key Vault (RBAC + Managed Identity)             | `ISecretProvider`                                                            |
| Identity & Auth         | Open local dev                           | Microsoft Entra ID + Managed Identity                 | `IAuthenticatedUser`                                                         |
| Observability           | Pino structured logs                     | Azure Monitor + Application Insights + Log Analytics  | `ITelemetryService`                                                          |
| Container Registry      | Local Docker images                      | Azure Container Registry (ACR)                        | `Dockerfile`                                                                 |
| CI/CD                   | GitHub Actions template                  | Azure DevOps Pipelines / GitHub Actions               | `.github/workflows/ci.yml`                                                   |
| IaC                     | —                                        | Bicep (`infrastructure/azure/main.bicep`)             | `infrastructure/azure/`                                                      |

## Regional Verification Checklist (`centralindia`)

Before provisioning:

1. Verify **Azure OpenAI** model availability and quota in `centralindia` (or nearest compliant paired region if a specific model SKU is unavailable).
2. Verify **Azure AI Document Intelligence** pricing tier (`F0` vs `S0`) in `centralindia`.
3. Confirm **Azure Database for PostgreSQL Flexible Server** burstable SKU (`Standard_B1ms`) availability in `centralindia`.
4. Confirm **Azure Container Apps** and **Azure App Service** Linux plan availability and cost estimates via the Azure Pricing Calculator.
5. Enforce **Managed Identity** RBAC roles (`Storage Blob Data Contributor`, `Key Vault Secrets User`, `Cognitive Services User`) so zero static secrets are stored in App Settings.
