@description('Azure region for PostgreSQL Flexible Server (e.g. indiasouthcentral)')
param location string

@description('PostgreSQL Flexible Server name')
param serverName string

@description('PostgreSQL database name')
param databaseName string = 'clinicworks'

@description('PostgreSQL major version')
param postgresVersion string = '18'

@description('PostgreSQL SKU name (e.g. Standard_D4ds_v4, Standard_B1ms)')
param skuName string = 'Standard_D4ds_v4'

@description('PostgreSQL SKU tier')
@allowed(['Burstable', 'GeneralPurpose', 'MemoryOptimized'])
param skuTier string = 'GeneralPurpose'

@description('Storage size in GB')
param storageSizeGB int = 128

@description('Storage tier (e.g. P10)')
param storageTier string = 'P10'

@description('High availability mode')
@allowed(['Disabled', 'ZoneRedundant', 'SameZone'])
param highAvailabilityMode string = 'ZoneRedundant'

@description('Backup retention days')
@minValue(7)
@maxValue(35)
param backupRetentionDays int = 7

@description('Enable geo-redundant backup')
@allowed(['Enabled', 'Disabled'])
param geoRedundantBackup string = 'Disabled'

@description('PostgreSQL administrator login')
param administratorLogin string

@secure()
@description('PostgreSQL administrator password (supply securely via deployment parameter/Key Vault; never hardcode)')
param administratorLoginPassword string

@description('Allow public access from Azure services via 0.0.0.0 firewall rule')
param allowAzureServicesFirewallRule bool = true

@description('Common resource tags')
param tags object = {}

resource postgresServer 'Microsoft.DBforPostgreSQL/flexibleServers@2024-08-01' = {
  name: serverName
  location: location
  tags: tags
  sku: {
    name: skuName
    tier: skuTier
  }
  properties: {
    version: postgresVersion
    administratorLogin: administratorLogin
    administratorLoginPassword: administratorLoginPassword
    storage: {
      storageSizeGB: storageSizeGB
      tier: storageTier
      autoGrow: 'Disabled'
    }
    backup: {
      backupRetentionDays: backupRetentionDays
      geoRedundantBackup: geoRedundantBackup
    }
    highAvailability: {
      mode: highAvailabilityMode
    }
    network: {
      publicNetworkAccess: 'Enabled'
    }
  }
}

resource database 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2024-08-01' = {
  parent: postgresServer
  name: databaseName
  properties: {
    charset: 'UTF8'
    collation: 'en_US.utf8'
  }
}

resource allowAzureServices 'Microsoft.DBforPostgreSQL/flexibleServers/firewallRules@2024-08-01' = if (allowAzureServicesFirewallRule) {
  parent: postgresServer
  name: 'AllowAllAzureServicesAndResourcesWithinAzureIps'
  properties: {
    startIpAddress: '0.0.0.0'
    endIpAddress: '0.0.0.0'
  }
}

output postgresServerId string = postgresServer.id
output postgresServerName string = postgresServer.name
output postgresFqdn string = postgresServer.properties.fullyQualifiedDomainName
output databaseName string = database.name
