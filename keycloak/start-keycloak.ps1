<#
 Demarre Keycloak en local (Windows, sans Docker) pour Guidini : http://localhost:8180, realm Guidini.
 Prerequis (variables d'environnement, jamais dans le depot) :
   KEYCLOAK_HOME                  dossier qui contient bin\kc.bat
   KC_BOOTSTRAP_ADMIN_USERNAME    compte administrateur Keycloak (cree au premier demarrage seulement)
   KC_BOOTSTRAP_ADMIN_PASSWORD
 Le realm est importe au premier demarrage ; s'il existe deja, l'import est ignore (rien n'est ecrase).
#>
$ErrorActionPreference = 'Stop'
foreach ($v in 'KEYCLOAK_HOME', 'KC_BOOTSTRAP_ADMIN_USERNAME', 'KC_BOOTSTRAP_ADMIN_PASSWORD') {
  if (-not (Get-Item "env:$v" -ErrorAction SilentlyContinue)) { throw "Variable d'environnement $v manquante." }
}
$kc = Join-Path $env:KEYCLOAK_HOME 'bin\kc.bat'
if (-not (Test-Path $kc)) { throw "kc.bat introuvable dans $env:KEYCLOAK_HOME\bin" }

$ici = $PSScriptRoot
New-Item -ItemType Directory -Force (Join-Path $env:KEYCLOAK_HOME 'data\import') | Out-Null
Copy-Item (Join-Path $ici 'guidini-realm.json') (Join-Path $env:KEYCLOAK_HOME 'data\import\Guidini-realm.json') -Force
Copy-Item (Join-Path $ici 'themes\guidini') (Join-Path $env:KEYCLOAK_HOME 'themes') -Recurse -Force

& $kc start-dev --http-port=8180 --hostname=http://localhost:8180 --import-realm
