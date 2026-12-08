@description('Azure region for Container Registry and Container Apps')
param location string

@description('Azure Container Registry name (alphanumeric, 5-50 chars)')
param containerRegistryName string

@description('Azure Container Registry SKU')
@allowed(['Basic', 'Standard', 'Premium'])
param containerRegistrySku string = 'Basic'

@description('Container Apps Environment name')
param containerAppsEnvironmentName string

@description('Container App name')
param containerAppName string

@description('Container image repository and tag (e.g. clinicworks:v1)')
param containerImageRepositoryAndTag string = 'clinicworks:v1'

@description('Container CPU allocation')
param containerCpu string = '0.5'

@description('Container memory allocation')
param containerMemory string = '1Gi'

@description('Minimum container replicas')
param minReplicas int = 0

@description('Maximum container replicas')
param maxReplicas int = 10

@description('NODE_ENV value')
param nodeEnv string = 'production'

@description('Storage Account name')
param storageAccountName string

@description('Private blob container name')
param storageContainerName string = 'clinical-documents'

@description('Key Vault URI for Container App secret references')
param keyVaultUri string

@description('Key Vault secret name for DATABASE_URL')
param databaseUrlSecretName string = 'database-url'

@description('Key Vault secret name for LOGIC_APP_TRIGGER_URL')
param logicAppTriggerUrlSecretName string = 'logic-app-trigger-url'

@description('Application Insights connection string')
param appInsightsConnectionString string

@description('OpenTelemetry cloud role / service name for Application Insights')
param otelServiceName string = 'clinicworks-containerapp'

@description('Allowed CORS origin for Container App')
param corsOrigin string = ''

@description('Assign AcrPull role to Container Apps Environment system-assigned identity before deploying Container App')
param enableAcrPullRoleAssignment bool = true

@description('Optional existing AcrPull role assignment GUID to reuse (leave empty to generate deterministically)')
param acrPullRoleAssignmentName string = ''

@description('Common resource tags')
param tags object = {}

var normalizedKvUri = endsWith(keyVaultUri, '/') ? keyVaultUri : '${keyVaultUri}/'
var roleAcrPull = subscriptionResourceId(
  'Microsoft.Authorization/roleDefinitions',
  '7f951dda-4ed3-4680-a7ca-43fe172d538d'
)

resource containerRegistry 'Microsoft.ContainerRegistry/registries@2023-07-01' = {
  name: containerRegistryName
  location: location
  tags: tags
  sku: {
    name: containerRegistrySku
  }
  properties: {
    adminUserEnabled: false
    publicNetworkAccess: 'Enabled'
  }
}

resource containerAppsEnvironment 'Microsoft.App/managedEnvironments@2025-01-01' = {
  name: containerAppsEnvironmentName
  location: location
  tags: tags
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    appLogsConfiguration: {
      destination: 'azure-monitor'
    }
    workloadProfiles: [
      {
        name: 'Consumption'
        workloadProfileType: 'Consumption'
      }
    ]
  }
}

resource containerAppsEnvironmentAcrPullRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (enableAcrPullRoleAssignment) {
  name: !empty(acrPullRoleAssignmentName)
    ? acrPullRoleAssignmentName
    : guid(containerRegistry.id, containerAppsEnvironment.id, roleAcrPull)
  scope: containerRegistry
  properties: {
    roleDefinitionId: roleAcrPull
    principalId: containerAppsEnvironment.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

resource containerApp 'Microsoft.App/containerApps@2025-01-01' = {
  name: containerAppName
  location: location
  tags: tags
  dependsOn: [
    containerAppsEnvironmentAcrPullRole
  ]
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    managedEnvironmentId: containerAppsEnvironment.id
    workloadProfileName: 'Consumption'
    configuration: {
      ingress: {
        external: true
        targetPort: 4000
        transport: 'auto'
      }
      registries: [
        {
          server: containerRegistry.properties.loginServer
          identity: 'system-environment'
        }
      ]
      secrets: [
        {
          name: 'database-url'
          keyVaultUrl: '${normalizedKvUri}secrets/${databaseUrlSecretName}'
          identity: 'system'
        }
        {
          name: 'logic-app-trigger-url'
          keyVaultUrl: '${normalizedKvUri}secrets/${logicAppTriggerUrlSecretName}'
          identity: 'system'
        }
      ]
    }
    template: {
      containers: [
        {
          name: containerAppName
          image: '${containerRegistry.properties.loginServer}/${containerImageRepositoryAndTag}'
          resources: {
            cpu: json(containerCpu)
            memory: containerMemory
          }
          env: [
            { name: 'NODE_ENV', value: nodeEnv }
            { name: 'PORT', value: '4000' }
            { name: 'SERVE_FRONTEND_STATIC', value: 'true' }
            { name: 'AZURE_STORAGE_ACCOUNT_NAME', value: storageAccountName }
            { name: 'AZURE_STORAGE_CONTAINER_NAME', value: storageContainerName }
            { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsightsConnectionString }
            { name: 'OTEL_SERVICE_NAME', value: otelServiceName }
            { name: 'DATABASE_URL', secretRef: 'database-url' }
            { name: 'LOGIC_APP_TRIGGER_URL', secretRef: 'logic-app-trigger-url' }
            { name: 'CORS_ORIGIN', value: corsOrigin }
          ]
        }
      ]
      scale: {
        minReplicas: minReplicas
        maxReplicas: maxReplicas
      }
    }
  }
}

output containerRegistryId string = containerRegistry.id
output containerRegistryName string = containerRegistry.name
output containerRegistryLoginServer string = containerRegistry.properties.loginServer
output containerAppsEnvironmentId string = containerAppsEnvironment.id
output containerAppsEnvironmentPrincipalId string = containerAppsEnvironment.identity.principalId
output containerAppId string = containerApp.id
output containerAppFqdn string = containerApp.properties.configuration.ingress.fqdn
output containerAppPrincipalId string = containerApp.identity.principalId
