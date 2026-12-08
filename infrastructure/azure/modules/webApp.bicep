@description('Azure region for App Service Plan and Web App')
param location string

@description('App Service Plan name')
param appServicePlanName string

@description('App Service Plan SKU name (e.g. F1, B1, P1v3)')
param appServicePlanSkuName string = 'F1'

@description('App Service Plan SKU tier (e.g. Free, Basic, PremiumV3)')
param appServicePlanSkuTier string = 'Free'

@description('Web App name')
param webAppName string

@description('Linux runtime stack')
param linuxFxVersion string = 'NODE|24-lts'

@description('Startup command for the Web App')
param appCommandLine string = 'npm start'

@description('Enable Always On (must be false on F1 Free tier)')
param alwaysOn bool = false

@description('NODE_ENV application setting')
param nodeEnv string = 'production'

@description('Azure Storage Account name')
param storageAccountName string

@description('Private blob container name')
param storageContainerName string = 'clinical-documents'

@description('Application Insights connection string')
param appInsightsConnectionString string

@description('OpenTelemetry cloud role / service name for Application Insights')
param otelServiceName string = 'clinicworks-webapp'

@description('Key Vault URI (e.g. https://kv-clinicworks-dev-cin.vault.azure.net/)')
param keyVaultUri string

@description('Key Vault secret name storing DATABASE_URL')
param databaseUrlSecretName string = 'database-url'

@description('Key Vault secret name storing LOGIC_APP_TRIGGER_URL')
param logicAppTriggerUrlSecretName string = 'logic-app-trigger-url'

@description('Optional additional app settings to preserve (e.g. Entra ID EasyAuth settings)')
param additionalAppSettings array = []

@description('Common resource tags')
param tags object = {}

var normalizedKvUri = endsWith(keyVaultUri, '/') ? keyVaultUri : '${keyVaultUri}/'

var coreAppSettings = [
  { name: 'NODE_ENV', value: nodeEnv }
  { name: 'AZURE_STORAGE_ACCOUNT_NAME', value: storageAccountName }
  { name: 'AZURE_STORAGE_CONTAINER_NAME', value: storageContainerName }
  { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsightsConnectionString }
  { name: 'OTEL_SERVICE_NAME', value: otelServiceName }
  {
    name: 'DATABASE_URL'
    value: '@Microsoft.KeyVault(SecretUri=${normalizedKvUri}secrets/${databaseUrlSecretName})'
  }
  {
    name: 'LOGIC_APP_TRIGGER_URL'
    value: '@Microsoft.KeyVault(SecretUri=${normalizedKvUri}secrets/${logicAppTriggerUrlSecretName})'
  }
]

resource appServicePlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: appServicePlanName
  location: location
  kind: 'linux'
  tags: tags
  sku: {
    name: appServicePlanSkuName
    tier: appServicePlanSkuTier
    capacity: 1
  }
  properties: {
    reserved: true
  }
}

resource webApp 'Microsoft.Web/sites@2023-12-01' = {
  name: webAppName
  location: location
  kind: 'app,linux'
  tags: tags
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: linuxFxVersion
      appCommandLine: appCommandLine
      alwaysOn: alwaysOn
      minTlsVersion: '1.2'
      ftpsState: 'FtpsOnly'
      appSettings: concat(coreAppSettings, additionalAppSettings)
    }
  }
}

output appServicePlanId string = appServicePlan.id
output webAppId string = webApp.id
output webAppName string = webApp.name
output webAppDefaultHostName string = webApp.properties.defaultHostName
output webAppPrincipalId string = webApp.identity.principalId
