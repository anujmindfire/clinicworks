using './main.bicep'

param environment = 'dev'
param location = 'centralindia'
param projectPrefix = 'clinicworks'
param pgAdminLogin = 'cwadmin'
// Supply pgAdminPassword securely via CLI override or Key Vault reference — never commit real secrets!
param pgAdminPassword = 'CHANGE_ME_VIA_KEY_VAULT_OR_CLI'
