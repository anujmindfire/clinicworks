using '../main.bicep'

param environment = 'test'
param location = 'centralindia'
param postgresLocation = 'indiasouthcentral'
param openAiLocation = 'southindia'

// Provision dedicated Log Analytics Workspace in test
param useExistingLogAnalyticsWorkspace = false
param logAnalyticsWorkspaceName = 'law-clinicworks-test-cin'
param appInsightsName = 'appi-clinicworks-test-cin'
param appInsightsRetentionInDays = 60

// Storage
param storageAccountName = 'stclinicworkstestcin'
param storageSkuName = 'Standard_LRS'
param storageContainerName = 'clinical-documents'

// Key Vault
param keyVaultName = 'kv-clinicworks-test-cin'
param keyVaultSkuName = 'standard'
param keyVaultSoftDeleteRetentionInDays = 30
param keyVaultEnablePurgeProtection = false

// PostgreSQL Flexible Server
param postgresServerName = 'psql-clinicworks-test-isc'
param postgresDatabaseName = 'clinicworks'
param postgresVersion = '18'
param postgresSkuName = 'Standard_B2ms'
param postgresSkuTier = 'Burstable'
param postgresStorageSizeGB = 64
param postgresStorageTier = 'P6'
param postgresHighAvailabilityMode = 'Disabled'
param postgresBackupRetentionDays = 7
param postgresGeoRedundantBackup = 'Disabled'
param postgresAdminLogin = 'clinicworksadmin'
param postgresAdminPassword = readEnvironmentVariable('CLINICWORKS_PG_ADMIN_PASSWORD')

// AI Services
param documentIntelligenceName = 'di-clinicworks-test-cin'
param documentIntelligenceSku = 'S0'
param openAiName = 'oai-clinicworks-test-sin'
param openAiSku = 'S0'
param openAiDeploymentName = 'gpt-4.1-mini'
param openAiModelName = 'gpt-4.1-mini'
param openAiModelVersion = '2025-04-14'
param openAiDeploymentSkuName = 'GlobalStandard'
param openAiDeploymentCapacity = 50

// Web App
param appServicePlanName = 'asp-clinicworks-test-cin'
param appServicePlanSkuName = 'B1'
param appServicePlanSkuTier = 'Basic'
param webAppName = 'app-clinicworks-test-cin-001'
param webAppAlwaysOn = true

// Function App
param functionHostingPlanName = 'asp-func-clinicworks-test-cin'
param functionHostingPlanSkuName = 'Y1'
param functionHostingPlanSkuTier = 'Dynamic'
param functionAppName = 'func-clinicworks-test-cin'

// Logic App
param logicAppName = 'logic-clinicworks-test-cin'
param logicAppFunctionKey = readEnvironmentVariable('CLINICWORKS_LOGIC_APP_FUNCTION_KEY')

// Containers
param containerRegistryName = 'acrclinicworkstestcin'
param containerRegistrySku = 'Basic'
param containerAppsEnvironmentName = 'cae-clinicworks-test-cin'
param containerAppName = 'ca-clinicworks-test-cin'
param containerImageRepositoryAndTag = 'clinicworks:v1'
param containerCpu = '0.5'
param containerMemory = '1Gi'
param containerMinReplicas = 0
param containerMaxReplicas = 5

// Governance
param enableRbacAssignments = true
param enableDiagnosticSettings = true
