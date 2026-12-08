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

### Manual / Post-Deployment Prerequisites (Cannot Be Reproduced by Bicep Alone)

1. **Key Vault Secrets Population**: Populate `database-url` and `logic-app-trigger-url` in Key Vault after provisioning PostgreSQL and Logic App (Logic App's SAS callback URL is generated post-deployment).
2. **Function App Key Bootstrap**: On a brand-new environment, deploy the Function App code first, retrieve the `processDocument` Function Key, then supply `CLINICWORKS_LOGIC_APP_FUNCTION_KEY` to bind the Logic App.
3. **Database Schema Migrations**: Run `npm run db:migrate` against the provisioned `clinicworks` PostgreSQL database to create the 4 schema tables.
4. **Container Image Push**: Build and push `clinicworks:v1` to the target ACR before the Container App revision can pull the image.
5. **Entra ID EasyAuth (App Service Authentication)**: App registration client IDs, tenant allow-lists (`WEBSITE_AUTH_AAD_ALLOWED_TENANTS`), and `MICROSOFT_PROVIDER_AUTHENTICATION_SECRET` are managed via Microsoft Entra ID and should be passed via `webAppAdditionalAppSettings` or preserved outside Bicep.
6. **Azure Monitor Alert Rules & Availability Tests**: Existing alert rules, action group (`ag-clinicworks-dev-cin`), and web availability tests in `dev` are operational monitoring artifacts outside the core compute/data modules.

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
