param(
  [switch]$NoBrowser,
  [int]$Port = 4318
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$pidFile = Join-Path $root ".studio.pid"
$distEntry = Join-Path $root "packages\server\dist\cli.js"
$webIndex = Join-Path $root "packages\web\dist\index.html"
$healthUrl = "http://127.0.0.1:$Port/api/health"

function Test-StudioNodeProcess {
  param([int]$ProcessId)
  try {
    $procInfo = Get-CimInstance Win32_Process -Filter "ProcessId=$ProcessId" -ErrorAction SilentlyContinue
    if (-not $procInfo) { return $false }
    if ($procInfo.Name -notlike "node*") { return $false }
    return ($procInfo.CommandLine -like "*packages\server\dist\cli.js*") -or ($procInfo.CommandLine -like "*packages/server/dist/cli.js*")
  } catch {
    return $false
  }
}

if (-not (Test-Path $distEntry) -or -not (Test-Path $webIndex)) {
  Write-Host "Build artifacts missing, running npm run build..." -ForegroundColor Yellow
  npm run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if (Test-Path $pidFile) {
  $rawLine = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  if ($rawLine) {
    $parts = $rawLine.Trim().Split(':')
    $oldPid = 0
    $oldPort = $Port
    [void][int]::TryParse($parts[0], [ref]$oldPid)
    if ($parts.Length -ge 2) { [void][int]::TryParse($parts[1], [ref]$oldPort) }
    if ($oldPid -gt 0 -and (Test-StudioNodeProcess -ProcessId $oldPid)) {
      Write-Host "AI Agent Studio is already running (PID $oldPid) at http://127.0.0.1:$oldPort" -ForegroundColor Green
      if (-not $NoBrowser) { Start-Process "http://127.0.0.1:$oldPort" }
      exit 0
    }
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

$env:STUDIO_PORT = "$Port"
$logOut = Join-Path $root "data\studio-stdout.log"
$logErr = Join-Path $root "data\studio-stderr.log"
New-Item -ItemType Directory -Force -Path (Join-Path $root "data") | Out-Null

$proc = Start-Process -FilePath "node" -ArgumentList "`"$distEntry`"" -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput $logOut -RedirectStandardError $logErr -PassThru
"$($proc.Id):$Port" | Out-File -FilePath $pidFile -Encoding ascii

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
  if ($proc -and -not $proc.HasExited) {
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  Write-Error "Studio server failed to respond on $healthUrl. Check $logErr"
  exit 1
}

Write-Host "AI Agent Studio running at http://127.0.0.1:$Port (PID $($proc.Id))" -ForegroundColor Green
if (-not $NoBrowser) {
  Start-Process "http://127.0.0.1:$Port"
}
