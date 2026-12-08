@description('Azure region for monitoring resources')
param location string

@description('Application Insights resource name')
param appInsightsName string

@description('Application Insights retention in days')
param appInsightsRetentionInDays int = 90

@description('Whether to reference an existing shared Log Analytics Workspace instead of creating a new one')
param useExistingLogAnalyticsWorkspace bool = true

@description('Existing or new Log Analytics Workspace name')
param logAnalyticsWorkspaceName string

@description('Resource group of the existing Log Analytics Workspace (used when useExistingLogAnalyticsWorkspace is true)')
param existingLogAnalyticsResourceGroupName string = resourceGroup().name

@description('Log Analytics Workspace retention in days (used only when provisioning a new workspace)')
param logAnalyticsRetentionInDays int = 30

@description('Common resource tags')
param tags object = {}

resource existingLogAnalytics 'Microsoft.OperationalInsights/workspaces@2023-09-01' existing = if (useExistingLogAnalyticsWorkspace) {
  name: logAnalyticsWorkspaceName
  scope: resourceGroup(existingLogAnalyticsResourceGroupName)
}

resource newLogAnalytics 'Microsoft.OperationalInsights/workspaces@2023-09-01' = if (!useExistingLogAnalyticsWorkspace) {
  name: logAnalyticsWorkspaceName
  location: location
  tags: tags
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: logAnalyticsRetentionInDays
  }
}

var resolvedWorkspaceId = useExistingLogAnalyticsWorkspace
  ? existingLogAnalytics.id
  : newLogAnalytics.id

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: appInsightsName
  location: location
  kind: 'web'
  tags: tags
  properties: {
    Application_Type: 'web'
    RetentionInDays: appInsightsRetentionInDays
    WorkspaceResourceId: resolvedWorkspaceId
  }
}

output logAnalyticsWorkspaceId string = resolvedWorkspaceId
output appInsightsId string = appInsights.id
output appInsightsName string = appInsights.name
output appInsightsConnectionString string = appInsights.properties.ConnectionString
