$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
$distPlugin = Join-Path $root "dist-plugin"
$destRoot = Join-Path $env:USERPROFILE ".gemini\config\plugins"
$destPlugin = Join-Path $destRoot "antigravity-studio"

if (-not (Test-Path (Join-Path $distPlugin "dist\mcp-server.mjs")) -or -not (Test-Path (Join-Path $distPlugin "sidecars\studio\main.mjs"))) {
  Write-Host "Self-contained plugin bundle missing; building and packaging first..." -ForegroundColor Yellow
  Push-Location $root
  try {
    npm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    npm run package:plugin
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  } finally {
    Pop-Location
  }
}

New-Item -ItemType Directory -Force -Path $destRoot | Out-Null
New-Item -ItemType Directory -Force -Path $destPlugin | Out-Null

# Remove legacy studio-paths.json if upgrading from earlier dev install
Remove-Item (Join-Path $destPlugin "hooks\studio-paths.json") -Force -ErrorAction SilentlyContinue

Get-ChildItem -Path $distPlugin | ForEach-Object {
  Copy-Item -Path $_.FullName -Destination (Join-Path $destPlugin $_.Name) -Recurse -Force
}

Write-Host "Installed self-contained Antigravity plugin to: $destPlugin" -ForegroundColor Green
Write-Host "Includes: Native Sidecar (Aux Pane), MCP App (open_studio), Lifecycle Hooks, and full CrossPet sprites." -ForegroundColor Cyan
