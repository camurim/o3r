param(
  [ValidateSet("all", "windows", "linux")]
  [string]$Target = "all"
)

$ErrorActionPreference = "Stop"

Write-Host "[build-all] Iniciando build completo do O3R — OutOfOffice Racers ($Target)..."
& "$PSScriptRoot\build-web.ps1"
& "$PSScriptRoot\build-go.ps1" -Target $Target
Write-Host "[build-all] Todos os builds foram concluídos com sucesso."
