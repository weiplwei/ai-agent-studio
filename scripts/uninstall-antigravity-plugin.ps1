$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$destPlugin = Join-Path $env:USERPROFILE ".gemini\config\plugins\antigravity-studio"
if (Test-Path $destPlugin) {
  Remove-Item $destPlugin -Recurse -Force
  Write-Host "Removed Antigravity plugin from: $destPlugin" -ForegroundColor Green
} else {
  Write-Host "Plugin is not installed at $destPlugin" -ForegroundColor Yellow
}
