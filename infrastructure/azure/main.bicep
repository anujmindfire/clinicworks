// =============================================================================
// ClinicWorks Production Azure Infrastructure (Modular Bicep Entrypoint)
// Target Scope: Resource Group (e.g. rg-clinicworks-dev-centralindia)
// =============================================================================

targetScope = 'resourceGroup'

@description('Deployment environment')
@allowed(['dev', 'test', 'prod'])
param environment string = 'dev'

@description('Primary Azure region for Web App, Function App, Storage, Key Vault, Logic App, DI, ACR, Container Apps, and App Insights')
param location string = 'centralindia'

@description('Azure region for PostgreSQL Flexible Server')
param postgresLocation string = 'indiasouthcentral'

@description('Azure region for Azure OpenAI Service')
param openAiLocation string = 'southindia'

// --- Monitoring ---
@description('Application Insights resource name')
param appInsightsName string

@description('Application Insights retention in days')
param appInsightsRetentionInDays int = 90

@description('Reference an existing shared Log Analytics Workspace instead of creating a new one')
param useExistingLogAnalyticsWorkspace bool = true

@description('Existing or new Log Analytics Workspace name')
param logAnalyticsWorkspaceName string

@description('Resource group of existing Log Analytics Workspace (when useExistingLogAnalyticsWorkspace is true)')
param existingLogAnalyticsResourceGroupName string = resourceGroup().name

// --- Storage ---
@description('Storage Account name')
param storageAccountName string

@description('Storage Account SKU')
@allowed(['Standard_LRS', 'Standard_GRS', 'Standard_ZRS', 'Standard_RAGRS'])
param storageSkuName string = 'Standard_LRS'

@description('Private blob container name for clinical PDFs')
param storageContainerName string = 'clinical-documents'

// --- Key Vault ---
@description('Key Vault name')
param keyVaultName string

@description('Key Vault SKU')
@allowed(['standard', 'premium'])
param keyVaultSkuName string = 'standard'

@description('Key Vault soft delete retention days')
param keyVaultSoftDeleteRetentionInDays int = 90

@description('Enable Key Vault purge protection (recommended true for prod)')
param keyVaultEnablePurgeProtection bool = false

@description('Key Vault secret name for DATABASE_URL')
param databaseUrlSecretName string = 'database-url'

@description('Key Vault secret name for LOGIC_APP_TRIGGER_URL')
param logicAppTriggerUrlSecretName string = 'logic-app-trigger-url'

@description('Optional Key Vault secret name for Function App AzureWebJobsStorage connection string')
param functionStorageConnectionSecretName string = ''

// --- PostgreSQL Flexible Server ---
@description('PostgreSQL Flexible Server name')
param postgresServerName string

@description('PostgreSQL database name')
param postgresDatabaseName string = 'clinicworks'

@description('PostgreSQL major version')
param postgresVersion string = '18'

@description('PostgreSQL SKU name')
param postgresSkuName string = 'Standard_D4ds_v4'

@description('PostgreSQL SKU tier')
@allowed(['Burstable', 'GeneralPurpose', 'MemoryOptimized'])
param postgresSkuTier string = 'GeneralPurpose'

@description('PostgreSQL storage size in GB')
param postgresStorageSizeGB int = 128

@description('PostgreSQL storage tier')
param postgresStorageTier string = 'P10'

@description('PostgreSQL high availability mode')
@allowed(['Disabled', 'ZoneRedundant', 'SameZone'])
param postgresHighAvailabilityMode string = 'ZoneRedundant'

@description('PostgreSQL backup retention days')
param postgresBackupRetentionDays int = 7

@description('PostgreSQL geo-redundant backup')
@allowed(['Enabled', 'Disabled'])
param postgresGeoRedundantBackup string = 'Disabled'

@description('PostgreSQL administrator login')
param postgresAdminLogin string = 'clinicworksadmin'

@secure()
@description('PostgreSQL administrator password (supply securely at deploy time; never hardcode)')
param postgresAdminPassword string

// --- AI Services ---
@description('Document Intelligence account name')
param documentIntelligenceName string

@description('Document Intelligence SKU')
@allowed(['F0', 'S0'])
param documentIntelligenceSku string = 'F0'

@description('Azure OpenAI account name')
param openAiName string

@description('Azure OpenAI SKU')
@allowed(['S0'])
param openAiSku string = 'S0'

@description('Azure OpenAI deployment name')
param openAiDeploymentName string = 'gpt-4.1-mini'

@description('Azure OpenAI model name')
param openAiModelName string = 'gpt-4.1-mini'

@description('Azure OpenAI model version')
param openAiModelVersion string = '2025-04-14'

@description('Azure OpenAI deployment SKU')
param openAiDeploymentSkuName string = 'GlobalStandard'

@description('Azure OpenAI deployment capacity (TPM thousands)')
param openAiDeploymentCapacity int = 100

// --- Web App ---
@description('Linux App Service Plan name')
param appServicePlanName string

@description('Linux App Service Plan SKU name')
param appServicePlanSkuName string = 'F1'

@description('Linux App Service Plan SKU tier')
param appServicePlanSkuTier string = 'Free'

@description('Linux Web App name')
param webAppName string

@description('Enable Always On for Web App (must be false on F1)')
param webAppAlwaysOn bool = false

@description('Optional additional Web App settings to preserve (e.g. Entra ID EasyAuth)')
param webAppAdditionalAppSettings array = []

// --- Function App ---
@description('Function App hosting plan name')
param functionHostingPlanName string

@description('Function App hosting plan SKU name')
param functionHostingPlanSkuName string = 'Y1'

@description('Function App hosting plan SKU tier')
param functionHostingPlanSkuTier string = 'Dynamic'

@description('Function App name')
param functionAppName string

// --- Logic App ---
@description('Logic App workflow name')
param logicAppName string

@description('Override Function App base URL for Logic App (leave empty to derive from Function App defaultHostName)')
param logicAppFunctionBaseUrlOverride string = ''

@secure()
@description('Azure Function key for Logic App invocation (supply securely at deploy time; never hardcode)')
param logicAppFunctionKey string

// --- Container Registry & Container Apps ---
@description('Azure Container Registry name')
param containerRegistryName string

@description('Azure Container Registry SKU')
@allowed(['Basic', 'Standard', 'Premium'])
param containerRegistrySku string = 'Basic'

@description('Container Apps Environment name')
param containerAppsEnvironmentName string

@description('Container App name')
param containerAppName string

@description('Container image repository and tag')
param containerImageRepositoryAndTag string = 'clinicworks:v1'

@description('Container App CPU cores')
param containerCpu string = '0.5'

@description('Container App memory')
param containerMemory string = '1Gi'

@description('Container App minimum replicas')
param containerMinReplicas int = 0

@description('Container App maximum replicas')
param containerMaxReplicas int = 10

@description('Allowed CORS origin for Container App')
param containerAppCorsOrigin string = ''

// --- Governance Toggles & Idempotency Overrides ---
@description('Deploy least-privilege RBAC role assignments for Managed Identities')
param enableRbacAssignments bool = true

@description('Optional existing AcrPull role assignment GUID on ACR for Container Apps Environment identity')
param acrPullRoleAssignmentName string = ''

@description('Optional map of existing RBAC role assignment GUIDs to reuse in rbac.bicep')
param rbacRoleAssignmentNameOverrides object = {}

@description('Deploy Azure Monitor diagnostic settings to Log Analytics Workspace')
param enableDiagnosticSettings bool = true

@description('Logic App diagnostic setting name (override for existing environments)')
param logicAppDiagnosticSettingName string = 'diag-logic-to-law'

var commonTags = {
  application: 'clinicworks'
  environment: environment
  managedBy: 'bicep'
}

// 1. Monitoring (Existing Shared or New Log Analytics Workspace + Application Insights)
module monitoring './modules/monitoring.bicep' = {
  name: 'clinicworks-monitoring-${environment}'
  params: {
    location: location
    appInsightsName: appInsightsName
    appInsightsRetentionInDays: appInsightsRetentionInDays
    useExistingLogAnalyticsWorkspace: useExistingLogAnalyticsWorkspace
    logAnalyticsWorkspaceName: logAnalyticsWorkspaceName
    existingLogAnalyticsResourceGroupName: existingLogAnalyticsResourceGroupName
    tags: commonTags
  }
}

// 2. Storage Account + Private Blob Container
module storage './modules/storage.bicep' = {
  name: 'clinicworks-storage-${environment}'
  params: {
    location: location
    storageAccountName: storageAccountName
    skuName: storageSkuName
    containerName: storageContainerName
    tags: commonTags
  }
}

// 3. RBAC-Enabled Azure Key Vault
module keyVault './modules/keyVault.bicep' = {
  name: 'clinicworks-keyvault-${environment}'
  params: {
    location: location
    keyVaultName: keyVaultName
    skuName: keyVaultSkuName
    softDeleteRetentionInDays: keyVaultSoftDeleteRetentionInDays
    enablePurgeProtection: keyVaultEnablePurgeProtection
    tags: commonTags
  }
}

// 4. PostgreSQL Flexible Server + clinicworks Database
module postgres './modules/postgres.bicep' = {
  name: 'clinicworks-postgres-${environment}'
  params: {
    location: postgresLocation
    serverName: postgresServerName
    databaseName: postgresDatabaseName
    postgresVersion: postgresVersion
    skuName: postgresSkuName
    skuTier: postgresSkuTier
    storageSizeGB: postgresStorageSizeGB
    storageTier: postgresStorageTier
    highAvailabilityMode: postgresHighAvailabilityMode
    backupRetentionDays: postgresBackupRetentionDays
    geoRedundantBackup: postgresGeoRedundantBackup
    administratorLogin: postgresAdminLogin
    administratorLoginPassword: postgresAdminPassword
    tags: commonTags
  }
}

// 5. Document Intelligence + Azure OpenAI + gpt-4.1-mini Deployment
module aiServices './modules/aiServices.bicep' = {
  name: 'clinicworks-ai-${environment}'
  params: {
    documentIntelligenceLocation: location
    documentIntelligenceName: documentIntelligenceName
    documentIntelligenceSku: documentIntelligenceSku
    openAiLocation: openAiLocation
    openAiName: openAiName
    openAiSku: openAiSku
    openAiDeploymentName: openAiDeploymentName
    openAiModelName: openAiModelName
    openAiModelVersion: openAiModelVersion
    openAiDeploymentSkuName: openAiDeploymentSkuName
    openAiDeploymentCapacity: openAiDeploymentCapacity
    tags: commonTags
  }
}

// 6. Linux App Service Plan + Web App
module webApp './modules/webApp.bicep' = {
  name: 'clinicworks-webapp-${environment}'
  params: {
    location: location
    appServicePlanName: appServicePlanName
    appServicePlanSkuName: appServicePlanSkuName
    appServicePlanSkuTier: appServicePlanSkuTier
    webAppName: webAppName
    alwaysOn: webAppAlwaysOn
    storageAccountName: storage.outputs.storageAccountName
    storageContainerName: storage.outputs.containerName
    appInsightsConnectionString: monitoring.outputs.appInsightsConnectionString
    otelServiceName: 'clinicworks-webapp-${environment}'
    keyVaultUri: keyVault.outputs.keyVaultUri
    databaseUrlSecretName: databaseUrlSecretName
    logicAppTriggerUrlSecretName: logicAppTriggerUrlSecretName
    additionalAppSettings: webAppAdditionalAppSettings
    tags: commonTags
  }
}

// 7. Windows Consumption Plan + Function App
module functionApp './modules/functionApp.bicep' = {
  name: 'clinicworks-functionapp-${environment}'
  params: {
    location: location
    hostingPlanName: functionHostingPlanName
    hostingPlanSkuName: functionHostingPlanSkuName
    hostingPlanSkuTier: functionHostingPlanSkuTier
    functionAppName: functionAppName
    storageAccountName: storage.outputs.storageAccountName
    storageContainerName: storage.outputs.containerName
    documentIntelligenceEndpoint: aiServices.outputs.documentIntelligenceEndpoint
    openAiEndpoint: aiServices.outputs.openAiEndpoint
    openAiDeploymentName: aiServices.outputs.openAiDeploymentName
    appInsightsConnectionString: monitoring.outputs.appInsightsConnectionString
    keyVaultUri: keyVault.outputs.keyVaultUri
    databaseUrlSecretName: databaseUrlSecretName
    functionStorageConnectionSecretName: functionStorageConnectionSecretName
    tags: commonTags
  }
}

// 8. Consumption Logic App Workflow
var resolvedFunctionBaseUrl = !empty(logicAppFunctionBaseUrlOverride)
  ? logicAppFunctionBaseUrlOverride
  : 'https://${functionApp.outputs.functionAppDefaultHostName}'

module logicApp './modules/logicApp.bicep' = {
  name: 'clinicworks-logicapp-${environment}'
  params: {
    location: location
    logicAppName: logicAppName
    functionAppBaseUrl: resolvedFunctionBaseUrl
    functionAppKey: logicAppFunctionKey
    tags: commonTags
  }
}

// 9. Container Registry + Container Apps Environment + Container App
module containers './modules/containers.bicep' = {
  name: 'clinicworks-containers-${environment}'
  params: {
    location: location
    containerRegistryName: containerRegistryName
    containerRegistrySku: containerRegistrySku
    containerAppsEnvironmentName: containerAppsEnvironmentName
    containerAppName: containerAppName
    containerImageRepositoryAndTag: containerImageRepositoryAndTag
    containerCpu: containerCpu
    containerMemory: containerMemory
    minReplicas: containerMinReplicas
    maxReplicas: containerMaxReplicas
    storageAccountName: storage.outputs.storageAccountName
    storageContainerName: storage.outputs.containerName
    keyVaultUri: keyVault.outputs.keyVaultUri
    databaseUrlSecretName: databaseUrlSecretName
    logicAppTriggerUrlSecretName: logicAppTriggerUrlSecretName
    appInsightsConnectionString: monitoring.outputs.appInsightsConnectionString
    otelServiceName: 'clinicworks-containerapp-${environment}'
    corsOrigin: containerAppCorsOrigin
    enableAcrPullRoleAssignment: enableRbacAssignments
    acrPullRoleAssignmentName: acrPullRoleAssignmentName
    tags: commonTags
  }
}

// 10. Least-Privilege RBAC Assignments
module rbac './modules/rbac.bicep' = if (enableRbacAssignments) {
  name: 'clinicworks-rbac-${environment}'
  params: {
    storageAccountName: storage.outputs.storageAccountName
    keyVaultName: keyVault.outputs.keyVaultName
    documentIntelligenceName: documentIntelligenceName
    openAiName: openAiName
    webAppPrincipalId: webApp.outputs.webAppPrincipalId
    functionAppPrincipalId: functionApp.outputs.functionAppPrincipalId
    containerAppPrincipalId: containers.outputs.containerAppPrincipalId
    roleAssignmentNameOverrides: rbacRoleAssignmentNameOverrides
  }
}

// 11. Azure Monitor Diagnostic Settings
module diagnostics './modules/diagnostics.bicep' = if (enableDiagnosticSettings) {
  name: 'clinicworks-diagnostics-${environment}'
  params: {
    logAnalyticsWorkspaceId: monitoring.outputs.logAnalyticsWorkspaceId
    keyVaultName: keyVault.outputs.keyVaultName
    webAppName: webApp.outputs.webAppName
    functionAppName: functionApp.outputs.functionAppName
    logicAppName: logicApp.outputs.logicAppName
    postgresServerName: postgres.outputs.postgresServerName
    storageAccountName: storage.outputs.storageAccountName
    logicAppDiagnosticSettingName: logicAppDiagnosticSettingName
  }
}

// --- Outputs (Non-secret identifiers and endpoints only) ---
output webAppDefaultHostName string = webApp.outputs.webAppDefaultHostName
output functionAppDefaultHostName string = functionApp.outputs.functionAppDefaultHostName
output containerAppFqdn string = containers.outputs.containerAppFqdn
output containerRegistryLoginServer string = containers.outputs.containerRegistryLoginServer
output storageBlobEndpoint string = storage.outputs.blobEndpoint
output keyVaultUri string = keyVault.outputs.keyVaultUri
output postgresFqdn string = postgres.outputs.postgresFqdn
output documentIntelligenceEndpoint string = aiServices.outputs.documentIntelligenceEndpoint
output openAiEndpoint string = aiServices.outputs.openAiEndpoint
output logAnalyticsWorkspaceId string = monitoring.outputs.logAnalyticsWorkspaceId
