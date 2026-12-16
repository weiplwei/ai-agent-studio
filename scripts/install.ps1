$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "== AI Agent Studio (Antigravity Edition) Windows Installer ==" -ForegroundColor Cyan

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  Write-Error "Node.js >= 20 is required. Please install Node.js LTS from https://nodejs.org/"
  exit 1
}

$nodeVer = (node -v).TrimStart('v')
$major = [int]($nodeVer.Split('.')[0])
if ($major -lt 20) {
  Write-Error "Detected Node.js v$nodeVer, but >= 20.0.0 is required."
  exit 1
}

Write-Host "[1/3] Installing npm workspace dependencies..." -ForegroundColor Yellow
npm install --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[2/3] Building shared, server, web, singlefile MCP UI, and mcp-app..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[3/3] Ensuring data directory exists..." -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path (Join-Path $root "data") | Out-Null

Write-Host "Install complete! Run scripts\start.bat to launch AI Agent Studio." -ForegroundColor Green
