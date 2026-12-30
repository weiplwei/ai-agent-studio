param(
  [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
$distPlugin = Join-Path $root "dist-plugin"
$destRoot = Join-Path $env:USERPROFILE ".gemini\config\plugins"
$destPlugin = Join-Path $destRoot "antigravity-studio"

$bundleReady = (Test-Path (Join-Path $distPlugin "dist\mcp-server.mjs")) -and (Test-Path (Join-Path $distPlugin "sidecars\studio\main.mjs"))
if (-not ($SkipBuild -and $bundleReady)) {
  Write-Host "Building and packaging self-contained plugin bundle..." -ForegroundColor Yellow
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

# Mirror self-contained bundle in-place without deleting $destPlugin root (Antigravity holds a handle on it)
robocopy "$distPlugin" "$destPlugin" /MIR /XD data /R:2 /W:1 /NFL /NDL /NJH /NJS /NC /NS /NP | Out-Null
if ($LASTEXITCODE -ge 8) {
  Write-Error "Failed to mirror plugin files to $destPlugin (robocopy exit code $LASTEXITCODE)"
  exit $LASTEXITCODE
}
$global:LASTEXITCODE = 0

# Gracefully ask any currently running host-bound Studio server on port 4318 to hand off cleanly
try {
  $userTag = ($env:USERNAME -replace '[^a-zA-Z0-9_-]', '_')
  if (-not $userTag) { $userTag = 'default' }
  $metaPath = Join-Path ([System.IO.Path]::GetTempPath()) "ai-agent-studio-runtime-$userTag-4318.json"
  if (Test-Path $metaPath) {
    $meta = Get-Content $metaPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($meta.hostBound -and $meta.shutdownSecret) {
      Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:4318/api/lifecycle/shutdown" `
        -Headers @{ 'X-Studio-Shutdown-Secret' = $meta.shutdownSecret } `
        -ContentType 'application/json' -Body '{"reason":"plugin_reinstall"}' -TimeoutSec 2 -ErrorAction SilentlyContinue | Out-Null
    }
  }
} catch {
  # Ignore if no server is running
}

Write-Host "Installed self-contained Antigravity plugin to: $destPlugin" -ForegroundColor Green
Write-Host "Includes: Native Sidecar (Aux Pane), MCP App (open_studio), Lifecycle Hooks, and full CrossPet sprites." -ForegroundColor Cyan
Write-Host "Tip: Reopen Antigravity (or toggle the Sidecar pane) to load the freshly installed version." -ForegroundColor DarkGray
