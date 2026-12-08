using '../main.bicep'

param environment = 'prod'
param location = 'centralindia'
param postgresLocation = 'indiasouthcentral'
param openAiLocation = 'southindia'

// Provision dedicated Log Analytics Workspace in prod
param useExistingLogAnalyticsWorkspace = false
param logAnalyticsWorkspaceName = 'law-clinicworks-prod-cin'
param appInsightsName = 'appi-clinicworks-prod-cin'
param appInsightsRetentionInDays = 90

// Storage
param storageAccountName = 'stclinicworksprodcin'
param storageSkuName = 'Standard_ZRS'
param storageContainerName = 'clinical-documents'

// Key Vault
param keyVaultName = 'kv-clinicworks-prod-cin'
param keyVaultSkuName = 'standard'
param keyVaultSoftDeleteRetentionInDays = 90
param keyVaultEnablePurgeProtection = true

// PostgreSQL Flexible Server
param postgresServerName = 'psql-clinicworks-prod-isc'
param postgresDatabaseName = 'clinicworks'
param postgresVersion = '18'
param postgresSkuName = 'Standard_D4ds_v4'
param postgresSkuTier = 'GeneralPurpose'
param postgresStorageSizeGB = 128
param postgresStorageTier = 'P10'
param postgresHighAvailabilityMode = 'ZoneRedundant'
param postgresBackupRetentionDays = 14
param postgresGeoRedundantBackup = 'Enabled'
param postgresAdminLogin = 'clinicworksadmin'
param postgresAdminPassword = readEnvironmentVariable('CLINICWORKS_PG_ADMIN_PASSWORD')

// AI Services
param documentIntelligenceName = 'di-clinicworks-prod-cin'
param documentIntelligenceSku = 'S0'
param openAiName = 'oai-clinicworks-prod-sin'
param openAiSku = 'S0'
param openAiDeploymentName = 'gpt-4.1-mini'
param openAiModelName = 'gpt-4.1-mini'
param openAiModelVersion = '2025-04-14'
param openAiDeploymentSkuName = 'GlobalStandard'
param openAiDeploymentCapacity = 150

// Web App
param appServicePlanName = 'asp-clinicworks-prod-cin'
param appServicePlanSkuName = 'P1v3'
param appServicePlanSkuTier = 'PremiumV3'
param webAppName = 'app-clinicworks-prod-cin-001'
param webAppAlwaysOn = true

// Function App
param functionHostingPlanName = 'asp-func-clinicworks-prod-cin'
param functionHostingPlanSkuName = 'Y1'
param functionHostingPlanSkuTier = 'Dynamic'
param functionAppName = 'func-clinicworks-prod-cin'

// Logic App
param logicAppName = 'logic-clinicworks-prod-cin'
param logicAppFunctionKey = readEnvironmentVariable('CLINICWORKS_LOGIC_APP_FUNCTION_KEY')

// Containers
param containerRegistryName = 'acrclinicworksprodcin'
param containerRegistrySku = 'Standard'
param containerAppsEnvironmentName = 'cae-clinicworks-prod-cin'
param containerAppName = 'ca-clinicworks-prod-cin'
param containerImageRepositoryAndTag = 'clinicworks:v1'
param containerCpu = '1.0'
param containerMemory = '2Gi'
param containerMinReplicas = 1
param containerMaxReplicas = 10

// Governance
param enableRbacAssignments = true
param enableDiagnosticSettings = true
