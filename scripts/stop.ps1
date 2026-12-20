$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $root ".studio.pid"

if (-not (Test-Path $pidFile)) {
  Write-Host "No .studio.pid file found. AI Agent Studio does not appear to be running." -ForegroundColor Yellow
  exit 0
}

$rawLine = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
if ($rawLine) {
  $targetPid = 0
  [void][int]::TryParse($rawLine.Trim().Split(':')[0], [ref]$targetPid)
  if ($targetPid -gt 0) {
    $procInfo = Get-CimInstance Win32_Process -Filter "ProcessId=$targetPid" -ErrorAction SilentlyContinue
    if ($procInfo) {
      $isStudioNode = ($procInfo.Name -like "node*") -and (
        ($procInfo.CommandLine -like "*packages\server\dist\cli.js*") -or
        ($procInfo.CommandLine -like "*packages/server/dist/cli.js*")
      )
      if ($isStudioNode) {
        Stop-Process -Id $targetPid -Force
        Write-Host "Stopped AI Agent Studio (PID $targetPid)." -ForegroundColor Green
      } else {
        Write-Warning "PID $targetPid does not belong to AI Agent Studio ($($procInfo.Name)); refusing to kill unrelated process."
      }
    } else {
      Write-Host "Process $targetPid is no longer running." -ForegroundColor Yellow
    }
  }
}
Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
