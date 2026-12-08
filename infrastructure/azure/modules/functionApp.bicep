@description('Azure region for Function App and hosting plan')
param location string

@description('Function App hosting plan name')
param hostingPlanName string

@description('Function App hosting plan SKU name (Y1 for Consumption)')
param hostingPlanSkuName string = 'Y1'

@description('Function App hosting plan SKU tier (Dynamic for Consumption)')
param hostingPlanSkuTier string = 'Dynamic'

@description('Function App name')
param functionAppName string

@description('NODE_ENV application setting')
param nodeEnv string = 'production'

@description('Storage Account name used for Function App host storage and clinical PDFs')
param storageAccountName string

@description('Private blob container name for clinical PDFs')
param storageContainerName string = 'clinical-documents'

@description('Azure AI Document Intelligence endpoint')
param documentIntelligenceEndpoint string

@description('Azure OpenAI endpoint')
param openAiEndpoint string

@description('Azure OpenAI deployment name')
param openAiDeploymentName string = 'gpt-4.1-mini'

@description('Application Insights connection string')
param appInsightsConnectionString string

@description('Key Vault URI')
param keyVaultUri string

@description('Key Vault secret name storing DATABASE_URL')
param databaseUrlSecretName string = 'database-url'

@description('Key Vault secret name storing AzureWebJobsStorage connection string (leave empty to use Managed Identity host storage setting)')
param functionStorageConnectionSecretName string = ''

@description('Common resource tags')
param tags object = {}

var normalizedKvUri = endsWith(keyVaultUri, '/') ? keyVaultUri : '${keyVaultUri}/'

var hostStorageSetting = !empty(functionStorageConnectionSecretName)
  ? [
      {
        name: 'AzureWebJobsStorage'
        value: '@Microsoft.KeyVault(SecretUri=${normalizedKvUri}secrets/${functionStorageConnectionSecretName})'
      }
    ]
  : [
      {
        name: 'AzureWebJobsStorage__accountName'
        value: storageAccountName
      }
    ]

var baseAppSettings = [
  { name: 'FUNCTIONS_EXTENSION_VERSION', value: '~4' }
  { name: 'FUNCTIONS_WORKER_RUNTIME', value: 'node' }
  { name: 'WEBSITE_NODE_DEFAULT_VERSION', value: '~24' }
  { name: 'WEBSITE_RUN_FROM_PACKAGE', value: '1' }
  { name: 'AzureWebJobsSecretStorageType', value: 'files' }
  { name: 'SCM_DO_BUILD_DURING_DEPLOYMENT', value: 'false' }
  { name: 'WEBSITE_ENABLE_SYNC_UPDATE_SITE', value: 'true' }
  { name: 'NODE_ENV', value: nodeEnv }
  { name: 'AZURE_STORAGE_ACCOUNT_NAME', value: storageAccountName }
  { name: 'AZURE_STORAGE_CONTAINER_NAME', value: storageContainerName }
  { name: 'AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT', value: documentIntelligenceEndpoint }
  { name: 'AZURE_OPENAI_ENDPOINT', value: openAiEndpoint }
  { name: 'AZURE_OPENAI_DEPLOYMENT_NAME', value: openAiDeploymentName }
  { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsightsConnectionString }
  {
    name: 'DATABASE_URL'
    value: '@Microsoft.KeyVault(SecretUri=${normalizedKvUri}secrets/${databaseUrlSecretName})'
  }
]

resource hostingPlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: hostingPlanName
  location: location
  kind: 'functionapp'
  tags: tags
  sku: {
    name: hostingPlanSkuName
    tier: hostingPlanSkuTier
  }
  properties: {}
}

resource functionApp 'Microsoft.Web/sites@2023-12-01' = {
  name: functionAppName
  location: location
  kind: 'functionapp'
  tags: tags
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: hostingPlan.id
    httpsOnly: true
    siteConfig: {
      minTlsVersion: '1.2'
      ftpsState: 'FtpsOnly'
      use32BitWorkerProcess: false
      appSettings: concat(hostStorageSetting, baseAppSettings)
    }
  }
}

output hostingPlanId string = hostingPlan.id
output functionAppId string = functionApp.id
output functionAppName string = functionApp.name
output functionAppDefaultHostName string = functionApp.properties.defaultHostName
output functionAppPrincipalId string = functionApp.identity.principalId
