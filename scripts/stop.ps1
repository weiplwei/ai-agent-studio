$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $root ".studio.pid"

if (-not (Test-Path $pidFile)) {
  Write-Host "No .studio.pid file found. AI Agent Studio does not appear to be running." -ForegroundColor Yellow
  exit 0
}

$targetPid = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
if ($targetPid) {
  $proc = Get-Process -Id $targetPid -ErrorAction SilentlyContinue
  if ($proc) {
    Stop-Process -Id $targetPid -Force
    Write-Host "Stopped AI Agent Studio (PID $targetPid)." -ForegroundColor Green
  } else {
    Write-Host "Process $targetPid is no longer running." -ForegroundColor Yellow
  }
}
Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
