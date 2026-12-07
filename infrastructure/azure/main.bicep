// =============================================================================
// ClinicWorks Azure Infrastructure Blueprint (Bicep)
// Preferred starting region: centralindia (verify per-service SKU/availability & pricing before deployment)
// NOTE: Blueprint only — do NOT deploy without reviewing security, networking, and budget settings.
// =============================================================================

@description('Environment name (dev, staging, prod)')
@allowed(['dev', 'staging', 'prod'])
param environment string = 'dev'

@description('Preferred Azure region. Verify availability for Azure OpenAI and Document Intelligence before deployment.')
param location string = 'centralindia'

@description('Base naming prefix for ClinicWorks resources')
param projectPrefix string = 'clinicworks'

@description('PostgreSQL administrator login (store password in Azure Key Vault / deployment secret)')
param pgAdminLogin string = 'cwadmin'

@secure()
@description('PostgreSQL administrator password')
param pgAdminPassword string

var uniqueSuffix = take(uniqueString(resourceGroup().id), 6)
var namePrefix = '${projectPrefix}-${environment}'

// 1. Log Analytics Workspace & Application Insights
resource logAnalytics 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: '${namePrefix}-law-${uniqueSuffix}'
  location: location
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
  }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: '${namePrefix}-appi-${uniqueSuffix}'
  location: location
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: logAnalytics.id
  }
}

// 2. Azure Key Vault (RBAC-enabled for Managed Identity access)
resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: take('kv-${projectPrefix}-${environment}-${uniqueSuffix}', 24)
  location: location
  properties: {
    tenantId: subscription().tenantId
    sku: {
      family: 'A'
      name: 'standard'
    }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 7
  }
}

// 3. Azure Blob Storage for Clinical PDF Documents
resource storageAccount 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: toLower(take('st${projectPrefix}${environment}${uniqueSuffix}', 24))
  location: location
  sku: { name: 'Standard_LRS' }
  kind: 'StorageV2'
  properties: {
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: false
    supportsHttpsTrafficOnly: true
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storageAccount
  name: 'default'
}

resource pdfContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: 'clinical-documents'
  properties: {
    publicAccess: 'None'
  }
}

// 4. Azure Database for PostgreSQL Flexible Server
resource postgresServer 'Microsoft.DBforPostgreSQL/flexibleServers@2023-12-01-preview' = {
  name: '${namePrefix}-pg-${uniqueSuffix}'
  location: location
  sku: {
    name: 'Standard_B1ms'
    tier: 'Burstable'
  }
  properties: {
    version: '16'
    administratorLogin: pgAdminLogin
    administratorLoginPassword: pgAdminPassword
    storage: {
      storageSizeGB: 32
    }
    backup: {
      backupRetentionDays: 7
      geoRedundantBackup: 'Disabled'
    }
    highAvailability: {
      mode: 'Disabled'
    }
  }
}

resource clinicworksDb 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2023-12-01-preview' = {
  parent: postgresServer
  name: 'clinicworks'
  properties: {
    charset: 'UTF8'
    collation: 'en_US.utf8'
  }
}

// 5. Azure Container Registry (for Container Apps & App Service container exercises)
resource containerRegistry 'Microsoft.ContainerRegistry/registries@2023-07-01' = {
  name: toLower(take('acr${projectPrefix}${environment}${uniqueSuffix}', 50))
  location: location
  sku: { name: 'Basic' }
  properties: {
    adminUserEnabled: false
  }
}

// 6. Azure App Service Plan + Backend Web App (with System-Assigned Managed Identity)
resource appServicePlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: '${namePrefix}-asp-${uniqueSuffix}'
  location: location
  kind: 'linux'
  sku: {
    name: 'B1'
    tier: 'Basic'
  }
  properties: {
    reserved: true
  }
}

resource backendApp 'Microsoft.Web/sites@2023-12-01' = {
  name: '${namePrefix}-api-${uniqueSuffix}'
  location: location
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'NODE|22-lts'
      minTlsVersion: '1.2'
      ftpsState: 'Disabled'
      appSettings: [
        { name: 'NODE_ENV', value: 'production' }
        { name: 'AZURE_REGION', value: location }
        { name: 'AZURE_STORAGE_ACCOUNT_URL', value: storageAccount.properties.primaryEndpoints.blob }
        { name: 'AZURE_STORAGE_CONTAINER_NAME', value: 'clinical-documents' }
        { name: 'AZURE_KEY_VAULT_URL', value: keyVault.properties.vaultUri }
        { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsights.properties.ConnectionString }
      ]
    }
  }
}

output storageAccountBlobEndpoint string = storageAccount.properties.primaryEndpoints.blob
output keyVaultUri string = keyVault.properties.vaultUri
output postgresHost string = postgresServer.properties.fullyQualifiedDomainName
output backendAppDefaultHostname string = backendApp.properties.defaultHostName
output containerRegistryLoginServer string = containerRegistry.properties.loginServer
