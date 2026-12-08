@description('Storage Account name')
param storageAccountName string

@description('Key Vault name')
param keyVaultName string

@description('Document Intelligence account name')
param documentIntelligenceName string

@description('Azure OpenAI account name')
param openAiName string

@description('Web App System-Assigned Managed Identity principal ID')
param webAppPrincipalId string

@description('Function App System-Assigned Managed Identity principal ID')
param functionAppPrincipalId string

@description('Container App System-Assigned Managed Identity principal ID')
param containerAppPrincipalId string

@description('Optional map of existing RBAC role assignment GUIDs to reuse for idempotent deployments against manually provisioned infrastructure')
param roleAssignmentNameOverrides object = {}

// Built-in Azure RBAC Role Definition IDs
var roleStorageBlobDataContributor = subscriptionResourceId(
  'Microsoft.Authorization/roleDefinitions',
  'ba92f5b4-2d11-453d-a403-e96b0029c9fe'
)
var roleStorageBlobDataOwner = subscriptionResourceId(
  'Microsoft.Authorization/roleDefinitions',
  'b7e6dc6d-f1e8-4753-8033-0f276bb0955b'
)
var roleKeyVaultSecretsUser = subscriptionResourceId(
  'Microsoft.Authorization/roleDefinitions',
  '4633458b-17de-408a-b874-0445c86b69e6'
)
var roleCognitiveServicesUser = subscriptionResourceId(
  'Microsoft.Authorization/roleDefinitions',
  'a97b65f3-24c7-4388-baec-2e87135dc908'
)
var roleCognitiveServicesOpenAiUser = subscriptionResourceId(
  'Microsoft.Authorization/roleDefinitions',
  '5e0bd9bd-7b93-4f28-af87-19fc36ad61bd'
)

resource storageAccount 'Microsoft.Storage/storageAccounts@2023-05-01' existing = {
  name: storageAccountName
}

resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: keyVaultName
}

resource documentIntelligence 'Microsoft.CognitiveServices/accounts@2024-10-01' existing = {
  name: documentIntelligenceName
}

resource openAi 'Microsoft.CognitiveServices/accounts@2024-10-01' existing = {
  name: openAiName
}

// Storage Blob Data Contributor -> Web App, Container App
// Storage Blob Data Owner -> Function App (required for identity-based AzureWebJobsStorage__accountName host leases)
resource webAppStorageRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: !empty(roleAssignmentNameOverrides.?webAppStorage ?? '')
    ? roleAssignmentNameOverrides.webAppStorage
    : guid(storageAccount.id, webAppPrincipalId, roleStorageBlobDataContributor)
  scope: storageAccount
  properties: {
    roleDefinitionId: roleStorageBlobDataContributor
    principalId: webAppPrincipalId
    principalType: 'ServicePrincipal'
  }
}

resource functionAppStorageRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: !empty(roleAssignmentNameOverrides.?functionAppStorage ?? '')
    ? roleAssignmentNameOverrides.functionAppStorage
    : guid(storageAccount.id, functionAppPrincipalId, roleStorageBlobDataOwner)
  scope: storageAccount
  properties: {
    roleDefinitionId: roleStorageBlobDataOwner
    principalId: functionAppPrincipalId
    principalType: 'ServicePrincipal'
  }
}

resource containerAppStorageRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: !empty(roleAssignmentNameOverrides.?containerAppStorage ?? '')
    ? roleAssignmentNameOverrides.containerAppStorage
    : guid(storageAccount.id, containerAppPrincipalId, roleStorageBlobDataContributor)
  scope: storageAccount
  properties: {
    roleDefinitionId: roleStorageBlobDataContributor
    principalId: containerAppPrincipalId
    principalType: 'ServicePrincipal'
  }
}

// Key Vault Secrets User -> Web App, Function App, Container App
resource webAppKvRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: !empty(roleAssignmentNameOverrides.?webAppKv ?? '')
    ? roleAssignmentNameOverrides.webAppKv
    : guid(keyVault.id, webAppPrincipalId, roleKeyVaultSecretsUser)
  scope: keyVault
  properties: {
    roleDefinitionId: roleKeyVaultSecretsUser
    principalId: webAppPrincipalId
    principalType: 'ServicePrincipal'
  }
}

resource functionAppKvRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: !empty(roleAssignmentNameOverrides.?functionAppKv ?? '')
    ? roleAssignmentNameOverrides.functionAppKv
    : guid(keyVault.id, functionAppPrincipalId, roleKeyVaultSecretsUser)
  scope: keyVault
  properties: {
    roleDefinitionId: roleKeyVaultSecretsUser
    principalId: functionAppPrincipalId
    principalType: 'ServicePrincipal'
  }
}

resource containerAppKvRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: !empty(roleAssignmentNameOverrides.?containerAppKv ?? '')
    ? roleAssignmentNameOverrides.containerAppKv
    : guid(keyVault.id, containerAppPrincipalId, roleKeyVaultSecretsUser)
  scope: keyVault
  properties: {
    roleDefinitionId: roleKeyVaultSecretsUser
    principalId: containerAppPrincipalId
    principalType: 'ServicePrincipal'
  }
}

// Cognitive Services User -> Function App on Document Intelligence
resource functionAppDiRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: !empty(roleAssignmentNameOverrides.?functionAppDi ?? '')
    ? roleAssignmentNameOverrides.functionAppDi
    : guid(documentIntelligence.id, functionAppPrincipalId, roleCognitiveServicesUser)
  scope: documentIntelligence
  properties: {
    roleDefinitionId: roleCognitiveServicesUser
    principalId: functionAppPrincipalId
    principalType: 'ServicePrincipal'
  }
}

// Cognitive Services OpenAI User -> Function App on Azure OpenAI
resource functionAppOpenAiRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: !empty(roleAssignmentNameOverrides.?functionAppOpenAi ?? '')
    ? roleAssignmentNameOverrides.functionAppOpenAi
    : guid(openAi.id, functionAppPrincipalId, roleCognitiveServicesOpenAiUser)
  scope: openAi
  properties: {
    roleDefinitionId: roleCognitiveServicesOpenAiUser
    principalId: functionAppPrincipalId
    principalType: 'ServicePrincipal'
  }
}
