@description('Azure region for Document Intelligence')
param documentIntelligenceLocation string

@description('Document Intelligence account name')
param documentIntelligenceName string

@description('Document Intelligence SKU')
@allowed(['F0', 'S0'])
param documentIntelligenceSku string = 'F0'

@description('Azure region for Azure OpenAI (e.g. southindia)')
param openAiLocation string

@description('Azure OpenAI account name')
param openAiName string

@description('Azure OpenAI SKU')
param openAiSku string = 'S0'

@description('Azure OpenAI model deployment name')
param openAiDeploymentName string = 'gpt-4.1-mini'

@description('Azure OpenAI model name')
param openAiModelName string = 'gpt-4.1-mini'

@description('Azure OpenAI model version')
param openAiModelVersion string = '2025-04-14'

@description('Azure OpenAI deployment SKU name')
param openAiDeploymentSkuName string = 'GlobalStandard'

@description('Azure OpenAI deployment capacity (TPM thousands)')
param openAiDeploymentCapacity int = 100

@description('Default network ACL action for AI Services')
@allowed(['Allow', 'Deny'])
param networkAclsDefaultAction string = 'Allow'

@description('Common resource tags')
param tags object = {}

resource documentIntelligence 'Microsoft.CognitiveServices/accounts@2024-10-01' = {
  name: documentIntelligenceName
  location: documentIntelligenceLocation
  kind: 'FormRecognizer'
  sku: {
    name: documentIntelligenceSku
  }
  tags: tags
  properties: {
    customSubDomainName: documentIntelligenceName
    publicNetworkAccess: 'Enabled'
    networkAcls: {
      defaultAction: networkAclsDefaultAction
      ipRules: []
      virtualNetworkRules: []
    }
  }
}

resource openAi 'Microsoft.CognitiveServices/accounts@2024-10-01' = {
  name: openAiName
  location: openAiLocation
  kind: 'OpenAI'
  sku: {
    name: openAiSku
  }
  tags: tags
  properties: {
    customSubDomainName: openAiName
    publicNetworkAccess: 'Enabled'
    networkAcls: {
      defaultAction: networkAclsDefaultAction
      ipRules: []
      virtualNetworkRules: []
    }
  }
}

resource openAiDeployment 'Microsoft.CognitiveServices/accounts/deployments@2024-10-01' = {
  parent: openAi
  name: openAiDeploymentName
  sku: {
    name: openAiDeploymentSkuName
    capacity: openAiDeploymentCapacity
  }
  properties: {
    model: {
      format: 'OpenAI'
      name: openAiModelName
      version: openAiModelVersion
    }
  }
}

output documentIntelligenceId string = documentIntelligence.id
output documentIntelligenceEndpoint string = documentIntelligence.properties.endpoint
output openAiId string = openAi.id
output openAiEndpoint string = openAi.properties.endpoint
output openAiDeploymentName string = openAiDeployment.name
