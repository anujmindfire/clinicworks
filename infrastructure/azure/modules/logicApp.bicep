@description('Azure region for Logic App')
param location string

@description('Logic App workflow name')
param logicAppName string

@description('Base HTTPS URL of the target Azure Function App (without trailing slash)')
param functionAppBaseUrl string

@secure()
@description('Azure Function key for processDocument endpoint (supply securely at deployment time; never hardcode)')
param functionAppKey string

@description('Common resource tags')
param tags object = {}

resource logicApp 'Microsoft.Logic/workflows@2019-05-01' = {
  name: logicAppName
  location: location
  tags: tags
  properties: {
    state: 'Enabled'
    parameters: {
      functionAppBaseUrl: {
        value: functionAppBaseUrl
      }
      functionAppKey: {
        value: functionAppKey
      }
    }
    definition: {
      '$schema': 'https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#'
      contentVersion: '1.0.0.0'
      parameters: {
        functionAppBaseUrl: {
          type: 'String'
        }
        functionAppKey: {
          type: 'SecureString'
        }
      }
      triggers: {
        When_a_HTTP_request_is_received: {
          type: 'Request'
          kind: 'Http'
          inputs: {
            method: 'POST'
            schema: {
              type: 'object'
              properties: {
                documentId: {
                  type: 'string'
                  format: 'uuid'
                }
                attemptId: {
                  type: 'string'
                  format: 'uuid'
                }
                attemptNumber: {
                  type: 'integer'
                  minimum: 1
                }
                triggerType: {
                  type: 'string'
                  enum: ['upload', 'retry']
                }
              }
              required: ['documentId', 'attemptId']
            }
          }
        }
      }
      actions: {
        Respond_Accepted: {
          type: 'Response'
          kind: 'Http'
          runAfter: {}
          inputs: {
            statusCode: 202
            headers: {
              'Content-Type': 'application/json'
            }
            body: {
              accepted: true
              documentId: '@triggerBody()?[\'documentId\']'
              attemptId: '@triggerBody()?[\'attemptId\']'
            }
          }
        }
        Invoke_Process_Document_Function: {
          type: 'Http'
          runAfter: {
            Respond_Accepted: ['Succeeded']
          }
          inputs: {
            method: 'POST'
            uri: '@{parameters(\'functionAppBaseUrl\')}/api/process-document'
            headers: {
              'Content-Type': 'application/json'
              'x-functions-key': '@parameters(\'functionAppKey\')'
            }
            body: {
              documentId: '@triggerBody()?[\'documentId\']'
              attemptId: '@triggerBody()?[\'attemptId\']'
            }
            retryPolicy: {
              type: 'exponential'
              count: 2
              interval: 'PT10S'
              minimumInterval: 'PT5S'
              maximumInterval: 'PT30S'
            }
          }
          runtimeConfiguration: {
            secureData: {
              properties: ['inputs']
            }
          }
        }
      }
      outputs: {}
    }
  }
}

output logicAppId string = logicApp.id
output logicAppName string = logicApp.name
