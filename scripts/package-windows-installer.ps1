param(
  [string]$Version = "",
  [switch]$SkipWeb,
  [string]$FromExe = "",
  [string]$OutDir = ""
)

$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
if (-not $OutDir) { $OutDir = Join-Path $RootDir "dist-release" }
$NsiFile = Join-Path $RootDir "packaging\windows\o3r.nsi"
$IconFile = Join-Path $RootDir "packaging\icons\o3r.ico"

if (-not (Get-Command makensis -ErrorAction SilentlyContinue)) {
  throw "[win-installer] Erro: 'makensis' (NSIS) não encontrado no PATH. Instale o NSIS (https://nsis.sourceforge.io/)."
}

if (-not $Version -and (Test-Path (Join-Path $RootDir "package.json"))) {
  $pkg = Get-Content (Join-Path $RootDir "package.json") -Raw | ConvertFrom-Json
  if ($pkg.version) { $Version = $pkg.version.TrimStart("v") }
}
if (-not $Version) { $Version = "0.1.0" }

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$StageDir = Join-Path ([System.IO.Path]::GetTempPath()) ("o3r-nsis-" + [System.Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $StageDir | Out-Null

try {
  if ($FromExe) {
    Copy-Item $FromExe (Join-Path $StageDir "o3r.exe")
  } else {
    if (-not $SkipWeb) {
      & "$PSScriptRoot\build-web.ps1"
    }
    $env:OUTPUT_WINDOWS = Join-Path $StageDir "o3r.exe"
    & "$PSScriptRoot\build-go.ps1" -Target windows
    Remove-Item Env:\OUTPUT_WINDOWS -ErrorAction SilentlyContinue
  }

  Copy-Item $IconFile (Join-Path $StageDir "o3r.ico")
  $OutExe = Join-Path $OutDir "o3r-windows-amd64-setup.exe"
  if (Test-Path $OutExe) { Remove-Item $OutExe -Force }

  Write-Host "[win-installer] Gerando instalador NSIS v$Version em $OutExe..."
  makensis -V2 `
    "-DAPP_VERSION=$Version" `
    "-DBUNDLE_DIR=$StageDir" `
    "-DICON_FILE=$IconFile" `
    "-DOUT_FILE=$OutExe" `
    $NsiFile

  Write-Host "[win-installer] Instalador gerado com sucesso: $OutExe"
}
finally {
  Remove-Item -Recurse -Force $StageDir -ErrorAction SilentlyContinue
}
