<#
 Active "Continuer avec Google" dans le Keycloak de Docker (realm Guidini). Peut etre relance sans risque.
 Lit GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET dans .env ; le secret n'est ni affiche, ni passe en argument.
 Adresse de retour a declarer chez Google : http://localhost:8180/realms/Guidini/broker/google/endpoint
#>
param([string]$Conteneur = '', [string]$FichierEnv = (Join-Path $PSScriptRoot '..\.env'))
$ErrorActionPreference = 'Stop'

$valeurs = @{}
if (Test-Path $FichierEnv) {
  foreach ($ligne in Get-Content $FichierEnv) {
    if ($ligne -match '^\s*(GOOGLE_CLIENT_ID|GOOGLE_CLIENT_SECRET)\s*=\s*(.*?)\s*$') { $valeurs[$Matches[1]] = $Matches[2].Trim('"', "'") }
  }
}
if (-not $valeurs['GOOGLE_CLIENT_ID'] -or -not $valeurs['GOOGLE_CLIENT_SECRET']) {
  throw 'Ajoutez GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET dans le fichier .env, puis relancez ce script.'
}
if ($valeurs['GOOGLE_CLIENT_ID'] -notlike '*.apps.googleusercontent.com') {
  throw 'GOOGLE_CLIENT_ID doit se terminer par .apps.googleusercontent.com'
}
if (-not $Conteneur) {
  $Conteneur = docker compose -f (Join-Path $PSScriptRoot '..\docker-compose.yml') ps -q keycloak
  if (-not $Conteneur) { throw 'Keycloak ne tourne pas : lancez docker compose up -d keycloak' }
}

$fournisseur = @{
  alias = 'google'; providerId = 'google'; enabled = $true; trustEmail = $true; storeToken = $false
  firstBrokerLoginFlowAlias = 'first broker login'
  config = @{
    clientId = $valeurs['GOOGLE_CLIENT_ID']; clientSecret = $valeurs['GOOGLE_CLIENT_SECRET']
    defaultScope = 'openid profile email'; syncMode = 'IMPORT'
    prompt = 'select_account' # Google propose toujours le choix du compte
  }
} | ConvertTo-Json -Depth 4 -Compress

# Pas de guillemets doubles ici : Windows PowerShell les retire des arguments transmis a docker.
$commande = 'K=/opt/keycloak/bin/kcadm.sh; C=/tmp/activer-google.cfg; trap ''rm -f /tmp/activer-google.cfg'' EXIT; ' +
  '$K config credentials --config $C --server http://localhost:8180 --realm master --user $KC_BOOTSTRAP_ADMIN_USERNAME --password $KC_BOOTSTRAP_ADMIN_PASSWORD >/dev/null 2>&1 || exit 2; ' +
  'if $K get identity-provider/instances/google --config $C -r Guidini >/dev/null 2>&1; ' +
  'then $K update identity-provider/instances/google --config $C -r Guidini -f -; ' +
  'else $K create identity-provider/instances --config $C -r Guidini -f -; fi'
$fournisseur | docker exec -i $Conteneur sh -c $commande
if ($LASTEXITCODE -eq 2) { throw 'Connexion administrateur a Keycloak refusee (mot de passe change dans la console ?).' }
if ($LASTEXITCODE -ne 0) { throw 'Keycloak a refuse la configuration.' }
Write-Host 'Google est active dans Keycloak. Testez le bouton : http://localhost:4200/register'
