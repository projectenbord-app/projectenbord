# Koppelt bestanden op deze pc aan projecten op het bord. Alleen voor je eigen Windows-account, zonder beheerrechten.
#   .\koppel.ps1 -Lijst mijn-bestanden.txt    regels als: repo:naam=C:\map\bestand.xlsm
#   .\koppel.ps1 -Weg                         haalt alles weer weg
param([string]$Lijst, [switch]$Weg)
$ErrorActionPreference = 'Stop'
$map = Join-Path $env:LOCALAPPDATA 'Projectenbord'
$sleutel = 'HKCU:\Software\Classes\projectenbord'
if ($Weg) {
  if (Test-Path $sleutel) { Remove-Item $sleutel -Recurse }
  foreach ($f in 'openen.js', 'bestanden.txt') { $p = Join-Path $map $f; if (Test-Path $p) { Remove-Item $p } }
  'Ontkoppeld. Open het bord een keer met #pc= achter het adres om het ook daar te vergeten.'
  return
}
$regels = @(Get-Content $Lijst -Encoding UTF8 | ForEach-Object { $_.Trim() } | Where-Object { $_ -match '^(repo|eigen|groep):[\w.-]+=.+' })
if (-not $regels) { throw 'Geen bruikbare regels in de lijst.' }
$regels = $regels | ForEach-Object { $id, $pad = $_ -split '=', 2; "$id=" + [Environment]::ExpandEnvironmentVariables($pad) }
foreach ($r in $regels) { $pad = ($r -split '=', 2)[1]; if (-not (Test-Path -LiteralPath $pad -PathType Leaf)) { throw "Bestand niet gevonden: $pad" } }
New-Item -ItemType Directory -Force $map | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'openen.js') $map -Force
$regels | Set-Content (Join-Path $map 'bestanden.txt') -Encoding Unicode
New-Item "$sleutel\shell\open\command" -Force | Out-Null
Set-ItemProperty $sleutel '(default)' 'URL:Projectenbord'
Set-ItemProperty $sleutel 'URL Protocol' ''
Set-ItemProperty "$sleutel\shell\open\command" '(default)' ('"{0}\System32\wscript.exe" "{1}" "%1"' -f $env:SystemRoot, (Join-Path $map 'openen.js'))
'Gekoppeld. Zet dit een keer achter het adres van je bord, in de browser waarin je het gebruikt:'
'#pc=' + (($regels | ForEach-Object { ($_ -split '=', 2)[0] }) -join ',')
