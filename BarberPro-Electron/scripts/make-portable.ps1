# Crea el portable (ZIP) a partir de dist\win-unpacked, como la app original.
# Uso: powershell -File scripts\make-portable.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'
$unpacked = Join-Path $dist 'win-unpacked'
$version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
$zip = Join-Path $dist "Barber Pro V$version-Windows.zip"

if (-not (Test-Path $unpacked)) {
    Write-Error "No existe $unpacked. Ejecuta primero: npx electron-builder --win"
    exit 1
}

if (Test-Path $zip) { Remove-Item $zip -Force }

Compress-Archive -Path (Join-Path $unpacked '*') -DestinationPath $zip -CompressionLevel Optimal -Force

$size = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Write-Output "Portable creado: $zip ($size MB)"