<#
.SYNOPSIS
  Levanta Capas 3D en modo desarrollo: el panel web (Vite) y la app móvil (Expo).

.DESCRIPTION
  El panel web corre en una ventana aparte (http://localhost:5173) y Expo en esta, porque
  necesita la terminal para mostrar el QR y recibir teclas (a = Android, w = web, r = recargar).
  Al cerrar Expo (Ctrl+C) también se cierra el panel web.

.EXAMPLE
  .\dev.ps1            # web + móvil
  .\dev.ps1 -Web       # solo el panel web
  .\dev.ps1 -Mobile    # solo Expo
  .\dev.ps1 -Tunnel    # Expo por túnel, si el celular no está en la misma red Wi-Fi
#>
param(
  [switch]$Web,
  [switch]$Mobile,
  [switch]$Tunnel
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

# Sin -Web ni -Mobile se levantan las dos.
if (-not $Web -and -not $Mobile) { $Web = $true; $Mobile = $true }

function Write-Step($text) { Write-Host "`n> $text" -ForegroundColor Magenta }

# Requisitos -------------------------------------------------------------------------------

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Falta Node.js (versión 20 o más nueva): https://nodejs.org' -ForegroundColor Red
  exit 1
}

if (-not (Test-Path 'node_modules')) {
  Write-Step 'Instalando dependencias (solo la primera vez)...'
  npm install
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$missing = @()
if ($Web -and -not (Test-Path 'apps/web/.env.local')) { $missing += 'apps/web/.env.local' }
if ($Mobile -and -not (Test-Path 'apps/mobile/.env.local')) { $missing += 'apps/mobile/.env.local' }
if ($missing) {
  Write-Host 'Faltan los datos de conexión a Supabase:' -ForegroundColor Red
  $missing | ForEach-Object { Write-Host "  $_  (copiá el .env.example de la misma carpeta y completalo)" }
  exit 1
}

# Panel web --------------------------------------------------------------------------------

$webWindow = $null
if ($Web) {
  if ($Mobile) {
    Write-Step 'Panel web en otra ventana: http://localhost:5173'
    $webWindow = Start-Process powershell -PassThru -WorkingDirectory $PSScriptRoot -ArgumentList @(
      '-NoExit', '-Command', "`$Host.UI.RawUI.WindowTitle = 'Capas 3D - web'; npm run dev"
    )
  } else {
    Write-Step 'Panel web: http://localhost:5173  (Ctrl+C para cortar)'
    npm run dev
    exit $LASTEXITCODE
  }
}

# App móvil --------------------------------------------------------------------------------

try {
  Write-Step 'Expo: escaneá el QR con Expo Go. Teclas: a = Android, w = web, r = recargar, Ctrl+C = salir'
  $expoArgs = @('run', 'start', '-w', '@inv3d/mobile')
  if ($Tunnel) { $expoArgs += @('--', '--tunnel') }
  npm @expoArgs
}
finally {
  # Al salir de Expo se cierra también la ventana del panel web, con su servidor.
  if ($webWindow -and -not $webWindow.HasExited) {
    Write-Step 'Cerrando el panel web...'
    taskkill /PID $webWindow.Id /T /F | Out-Null
  }
}
