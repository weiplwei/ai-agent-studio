$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
$srcPlugin = Join-Path $root "plugin\antigravity-studio"
$destRoot = Join-Path $env:USERPROFILE ".gemini\config\plugins"
$destPlugin = Join-Path $destRoot "antigravity-studio"

$serverEntry = Join-Path $root "packages\server\dist\index.js"
$mcpEntry = Join-Path $root "packages\mcp-app\dist\mcp-server.js"
$singleHtml = Join-Path $root "packages\web\dist-single\index.html"

if (-not (Test-Path $mcpEntry) -or -not (Test-Path $serverEntry)) {
  Write-Error "Please run scripts\install.ps1 (or npm run build) before installing the Antigravity plugin."
  exit 1
}

New-Item -ItemType Directory -Force -Path $destRoot | Out-Null
New-Item -ItemType Directory -Force -Path $destPlugin | Out-Null
Get-ChildItem -Path $srcPlugin | ForEach-Object {
  Copy-Item -Path $_.FullName -Destination (Join-Path $destPlugin $_.Name) -Recurse -Force
}

# Write dynamic paths for installed plugin (works regardless of where the repo is located)
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$mcpConfig = @{
  mcpServers = @{
    studio = @{
      command = "node"
      args    = @($mcpEntry)
      env     = @{
        STUDIO_HTTP_URL     = "http://127.0.0.1:4318"
        STUDIO_APP_HTML     = $singleHtml
        STUDIO_SERVER_ENTRY = $serverEntry
      }
    }
  }
} | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText((Join-Path $destPlugin "mcp_config.json"), $mcpConfig, $utf8NoBom)

$studioPaths = @{
  repoRoot    = $root
  serverEntry = $serverEntry
  mcpEntry    = $mcpEntry
  singleHtml  = $singleHtml
} | ConvertTo-Json -Depth 3
[System.IO.File]::WriteAllText((Join-Path $destPlugin "hooks\studio-paths.json"), $studioPaths, $utf8NoBom)

Write-Host "Installed Antigravity plugin to: $destPlugin" -ForegroundColor Green
Write-Host "Lifecycle: 任务启动自动拉起本地工作室 (http://127.0.0.1:4318)，Antigravity 关闭时自动退出。" -ForegroundColor Cyan
