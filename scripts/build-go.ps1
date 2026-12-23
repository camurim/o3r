param(
  [ValidateSet("windows", "linux", "all")]
  [string]$Target = "windows"
)

$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
Push-Location $RootDir

try {
  if (-not (Test-Path "dist\index.html")) {
    throw "[build-go] dist\ não encontrado. Execute .\scripts\build-web.ps1 primeiro."
  }

  function Build-Windows {
    $out = if ($env:OUTPUT_WINDOWS) { $env:OUTPUT_WINDOWS } else { "o3r.exe" }
    Write-Host "[build-go] Compilando executável nativo Windows ($out) com dist\ embutido..."
    $env:CGO_ENABLED = "0"
    $env:GOOS = "windows"
    $env:GOARCH = "amd64"
    go build -trimpath -ldflags="-s -w -H=windowsgui" -o $out .
    Write-Host "[build-go] Binário Windows gerado: $RootDir\$out"
  }

  function Build-Linux {
    $out = if ($env:OUTPUT_LINUX) { $env:OUTPUT_LINUX } else { "o3r" }
    Write-Host "[build-go] Compilando executável nativo Linux ($out) com dist\ embutido..."
    $env:CGO_ENABLED = "0"
    $env:GOOS = "linux"
    $env:GOARCH = "amd64"
    go build -trimpath -ldflags="-s -w" -o $out .
    Write-Host "[build-go] Binário Linux gerado: $RootDir\$out"
  }

  switch ($Target) {
    "windows" { Build-Windows }
    "linux"   { Build-Linux }
    "all"     { Build-Windows; Build-Linux }
  }
}
finally {
  Pop-Location
}
