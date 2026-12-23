$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
Push-Location $RootDir

try {
  if (-not (Test-Path "node_modules")) {
    Write-Host "[build-web] Instalando dependências npm..."
    npm install
  }

  Write-Host "[build-web] Compilando bundle Vite em dist\..."
  npm run build
  Write-Host "[build-web] Bundle web gerado em: $RootDir\dist"
}
finally {
  Pop-Location
}
