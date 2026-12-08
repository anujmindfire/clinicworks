# ClinicWorks — Azure Infrastructure as Code (Bicep)

Modular, production-oriented Azure Bicep templates for the ClinicWorks clinical document processing platform.

## Directory Structure

```text
infrastructure/azure/
├── main.bicep                      # Root orchestrator (resourceGroup scope)
├── bicepconfig.json                # Bicep linter rules (secure params enforced)
├── logic-app-workflow.json         # Standalone Logic App workflow definition
├── parameters/
│   ├── dev.bicepparam              # Matches rg-clinicworks-dev-centralindia
│   ├── test.bicepparam             # Testing environment configuration
│   └── prod.bicepparam             # Production HA & hardened configuration
└── modules/
    ├── monitoring.bicep            # Existing/new Log Analytics Workspace + App Insights
    ├── storage.bicep               # Storage Account + private clinical-documents container
    ├── keyVault.bicep              # RBAC-enabled Key Vault
    ├── postgres.bicep              # PostgreSQL Flexible Server + clinicworks DB + firewall
    ├── aiServices.bicep            # Document Intelligence + Azure OpenAI + gpt-4.1-mini
    ├── webApp.bicep                # Linux App Service Plan + Web App (Node 24 LTS)
    ├── functionApp.bicep           # Windows Consumption Plan + Function App (Node 24)
    ├── logicApp.bicep              # Consumption Logic App workflow
    ├── containers.bicep            # ACR + Container Apps Environment + Container App
    ├── rbac.bicep                  # Least-privilege Managed Identity RBAC assignments
    └── diagnostics.bicep           # Azure Monitor diagnostic settings -> Log Analytics
```

## Existing Shared Resources vs. Provisioned Resources

- **Existing Shared Resource (`dev`)**: `DefaultWorkspace-9931554f-1623-4a4b-b4be-7588bdd31f9b-CID` in `DefaultResourceGroup-CID` is referenced as an `existing` Log Analytics Workspace when `useExistingLogAnalyticsWorkspace = true` (used in `dev.bicepparam`).
- **Provisioned Resources (`test`, `prod`)**: Setting `useExistingLogAnalyticsWorkspace = false` provisions a dedicated Log Analytics Workspace inside the target resource group.
- **Multi-Region Layout**:
  - `centralindia`: Web App, Function App, Storage, Key Vault, Logic App, Document Intelligence, Application Insights, ACR, Container Apps Environment, Container App.
  - `indiasouthcentral`: PostgreSQL Flexible Server (`psql-clinicworks-dev-isc`).
  - `southindia`: Azure OpenAI (`oai-clinicworks-dev-sin`, deployment `gpt-4.1-mini`).

## Secret Handling & Prerequisites

No passwords, function keys, Logic App callback URLs, or connection strings are stored in Bicep or `.bicepparam` files.

1. Supply deployment-time secure parameters via environment variables (read by `readEnvironmentVariable()` in `.bicepparam`):
   - `CLINICWORKS_PG_ADMIN_PASSWORD` — PostgreSQL administrator password (only applied on initial server creation).
   - `CLINICWORKS_LOGIC_APP_FUNCTION_KEY` — Function key for `processDocument` passed into the Logic App `SecureString` parameter.
2. Runtime application secrets (`DATABASE_URL`, `LOGIC_APP_TRIGGER_URL`) are referenced via **Key Vault references** (`@Microsoft.KeyVault(SecretUri=...)` and Container Apps Key Vault secret refs) using System-Assigned Managed Identities with `Key Vault Secrets User`.

### Manual / Post-Deployment Prerequisites & Operational Limitations

1. **Bicep Validation vs. Deployment**: Templates are compiled (`az bicep build`), validated (`az deployment group validate`), and previewed (`az deployment group what-if`) — `az deployment group create` has **not** been executed against `rg-clinicworks-dev-centralindia`. In CI/CD ([azure-pipelines.yml](../../azure-pipelines.yml)), `InfraWhatIf` and `InfraDeploy` are disabled by default, restricted to `main`, and require manual approval after `what-if` review plus Contributor + User Access Administrator RBAC on `sc-clinicworks-azure-wif` (when `enableRbacAssignments=true`).
2. **Preserve Existing EasyAuth & Runtime Secrets**: `app-clinicworks-dev-cin-001` currently has Entra ID EasyAuth settings (`WEBSITE_AUTH_AAD_ALLOWED_TENANTS`, `MICROSOFT_PROVIDER_AUTHENTICATION_SECRET`). Pass them via `webAppAdditionalAppSettings` before any Bicep deployment so they are not overwritten. Populate `database-url` and `logic-app-trigger-url` in Key Vault post-provisioning.
3. **Shared Function Host Storage & RBAC**: In `dev`, `stclinicworksdevcin` serves both Function App host storage (`AzureWebJobsStorage__accountName`) and the private `clinical-documents` container, so [rbac.bicep](modules/rbac.bicep) assigns `Storage Blob Data Owner` to the Function App MI. For strict production isolation, use a dedicated Function host storage account.
4. **Public Networking (Dev Limitation)**: Development services use public endpoints with TLS 1.2+, RBAC, and firewall rules rather than VNet integration or Private Endpoints.
5. **Function App Key Bootstrap, Migrations & ACR Image**: On greenfield environments, deploy Function App code first to obtain the `processDocument` key for `CLINICWORKS_LOGIC_APP_FUNCTION_KEY`, run `npm run db:migrate`, and push `clinicworks:v1` to ACR.
6. **Portal-Managed Alerts Outside Bicep**: The 8 existing Azure Monitor alert rules, action group (`ag-clinicworks-dev-cin`), and availability web test are managed in Azure Portal and are not yet codified in Bicep.
7. **Azure Repos PR Branch Policy**: PR validation in `azure-pipelines.yml` requires configuring a Build Validation Branch Policy on `development` and `main` in Azure DevOps.

## Validation & Deployment Commands

### 1. Compile & Lint Bicep

```bash
az bicep build --file infrastructure/azure/main.bicep --stdout > /dev/null
```

### 2. Validate Parameter Files

```bash
CLINICWORKS_PG_ADMIN_PASSWORD='<placeholder>' \
CLINICWORKS_LOGIC_APP_FUNCTION_KEY='<placeholder>' \
az bicep build-params --file infrastructure/azure/parameters/dev.bicepparam --stdout > /dev/null
```

### 3. Dry-Run Validation & What-If (Read-Only)

```bash
export CLINICWORKS_PG_ADMIN_PASSWORD='<secret>'
export CLINICWORKS_LOGIC_APP_FUNCTION_KEY='<secret>'

az deployment group validate \
  --resource-group rg-clinicworks-dev-centralindia \
  --template-file infrastructure/azure/main.bicep \
  --parameters infrastructure/azure/parameters/dev.bicepparam

az deployment group what-if \
  --resource-group rg-clinicworks-dev-centralindia \
  --template-file infrastructure/azure/main.bicep \
  --parameters infrastructure/azure/parameters/dev.bicepparam
```

### 4. Future Deployment (Run Only After Reviewing What-If)

```bash
az deployment group create \
  --resource-group rg-clinicworks-dev-centralindia \
  --template-file infrastructure/azure/main.bicep \
  --parameters infrastructure/azure/parameters/dev.bicepparam
```
