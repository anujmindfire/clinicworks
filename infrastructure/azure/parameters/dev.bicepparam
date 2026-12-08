using '../main.bicep'

param environment = 'dev'
param location = 'centralindia'
param postgresLocation = 'indiasouthcentral'
param openAiLocation = 'southindia'

// Existing shared Log Analytics Workspace (not recreated by this template)
param useExistingLogAnalyticsWorkspace = true
param existingLogAnalyticsResourceGroupName = 'DefaultResourceGroup-CID'
param logAnalyticsWorkspaceName = 'DefaultWorkspace-9931554f-1623-4a4b-b4be-7588bdd31f9b-CID'
param appInsightsName = 'appi-clinicworks-dev-cin'
param appInsightsRetentionInDays = 90

// Storage
param storageAccountName = 'stclinicworksdevcin'
param storageSkuName = 'Standard_LRS'
param storageContainerName = 'clinical-documents'

// Key Vault
param keyVaultName = 'kv-clinicworks-dev-cin'
param keyVaultSkuName = 'standard'
param keyVaultSoftDeleteRetentionInDays = 90
param keyVaultEnablePurgeProtection = false

// PostgreSQL Flexible Server
param postgresServerName = 'psql-clinicworks-dev-isc'
param postgresDatabaseName = 'clinicworks'
param postgresVersion = '18'
param postgresSkuName = 'Standard_D4ds_v4'
param postgresSkuTier = 'GeneralPurpose'
param postgresStorageSizeGB = 128
param postgresStorageTier = 'P10'
param postgresHighAvailabilityMode = 'ZoneRedundant'
param postgresBackupRetentionDays = 7
param postgresGeoRedundantBackup = 'Disabled'
param postgresAdminLogin = 'clinicworksadmin'
param postgresAdminPassword = readEnvironmentVariable('CLINICWORKS_PG_ADMIN_PASSWORD')

// AI Services
param documentIntelligenceName = 'di-clinicworks-dev-cin'
param documentIntelligenceSku = 'F0'
param openAiName = 'oai-clinicworks-dev-sin'
param openAiSku = 'S0'
param openAiDeploymentName = 'gpt-4.1-mini'
param openAiModelName = 'gpt-4.1-mini'
param openAiModelVersion = '2025-04-14'
param openAiDeploymentSkuName = 'GlobalStandard'
param openAiDeploymentCapacity = 100

// Web App
param appServicePlanName = 'asp-clinicworks-dev-cin'
param appServicePlanSkuName = 'F1'
param appServicePlanSkuTier = 'Free'
param webAppName = 'app-clinicworks-dev-cin-001'
param webAppAlwaysOn = false

// Function App
param functionHostingPlanName = 'ASP-rgclinicworksdevcentralindia-a65d'
param functionHostingPlanSkuName = 'Y1'
param functionHostingPlanSkuTier = 'Dynamic'
param functionAppName = 'func-clinicworks-dev-cin'

// Logic App
param logicAppName = 'logic-clinicworks-dev-cin'
param logicAppFunctionBaseUrlOverride = 'https://func-clinicworks-dev-cin-fsc0dyfmasa7hjbt.centralindia-01.azurewebsites.net'
param logicAppFunctionKey = readEnvironmentVariable('CLINICWORKS_LOGIC_APP_FUNCTION_KEY')

// Containers
param containerRegistryName = 'acrclinicworksdevcin'
param containerRegistrySku = 'Basic'
param containerAppsEnvironmentName = 'cae-clinicworks-dev-cin'
param containerAppName = 'ca-clinicworks-dev-cin'
param containerImageRepositoryAndTag = 'clinicworks:v1'
param containerCpu = '0.5'
param containerMemory = '1Gi'
param containerMinReplicas = 0
param containerMaxReplicas = 10

// Governance
param enableRbacAssignments = true
param enableDiagnosticSettings = true
