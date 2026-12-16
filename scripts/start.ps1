param(
  [switch]$NoBrowser,
  [int]$Port = 4318
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$pidFile = Join-Path $root ".studio.pid"
$distEntry = Join-Path $root "packages\server\dist\index.js"
$healthUrl = "http://127.0.0.1:$Port/api/health"

if (-not (Test-Path $distEntry)) {
  Write-Host "Build artifacts missing, running npm run build..." -ForegroundColor Yellow
  npm run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if (Test-Path $pidFile) {
  $oldPid = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  if ($oldPid -and (Get-Process -Id $oldPid -ErrorAction SilentlyContinue)) {
    Write-Host "AI Agent Studio is already running (PID $oldPid) at http://127.0.0.1:$Port" -ForegroundColor Green
    if (-not $NoBrowser) { Start-Process "http://127.0.0.1:$Port" }
    exit 0
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

$env:STUDIO_PORT = "$Port"
$logOut = Join-Path $root "data\studio-stdout.log"
$logErr = Join-Path $root "data\studio-stderr.log"
New-Item -ItemType Directory -Force -Path (Join-Path $root "data") | Out-Null

$proc = Start-Process -FilePath "node" -ArgumentList "`"$distEntry`"" -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput $logOut -RedirectStandardError $logErr -PassThru
$proc.Id | Out-File -FilePath $pidFile -Encoding ascii

$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Milliseconds 500
  try {
    $res = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2
    if ($res.ok) {
      $ready = $true
      break
    }
  } catch {
    # wait for startup
  }
}

if (-not $ready) {
  Write-Error "Studio server failed to respond on $healthUrl. Check $logErr"
  exit 1
}

Write-Host "AI Agent Studio running at http://127.0.0.1:$Port (PID $($proc.Id))" -ForegroundColor Green
if (-not $NoBrowser) {
  Start-Process "http://127.0.0.1:$Port"
}
