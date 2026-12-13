$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $ProjectRoot ".env.local"
if (Test-Path -LiteralPath $EnvFile) {
  foreach ($Line in Get-Content -LiteralPath $EnvFile) {
    if ($Line -match '^\s*(APP_HOST|APP_PORT)\s*=\s*([^#]+?)\s*$') { [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], "Process") }
  }
}
$HostAddress = if ($env:APP_HOST) { $env:APP_HOST } else { "127.0.0.1" }
$Port = if ($env:APP_PORT) { [int]$env:APP_PORT } else { 3000 }
$BaseUrl = "http://127.0.0.1:$Port"
$HealthUrl = "$BaseUrl/api/system/health"

if ($HostAddress -ne "127.0.0.1") { throw "WaveVault only starts on 127.0.0.1. Set APP_HOST=127.0.0.1." }
if ($Port -lt 1 -or $Port -gt 65535) { throw "APP_PORT must be between 1 and 65535." }

$Mutex = [System.Threading.Mutex]::new($false, "Local\WaveVaultLauncher")
if (-not $Mutex.WaitOne(0)) { Write-Host "WaveVault startup is already in progress."; exit 0 }

try {
  try {
    $Health = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 2
    if ($Health.success -and $Health.data.application -eq "WaveVault") {
      Write-Host "WaveVault is already running at $BaseUrl"
      Start-Process $BaseUrl
      exit 0
    }
  } catch { }

  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 22 or newer is required. Install Node.js LTS and try again." }
  if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) { throw "pnpm is not available. Enable pnpm with Corepack and try again." }
  $NodeVersion = (& node --version).Trim().TrimStart("v")
  if ([int]($NodeVersion.Split('.')[0]) -lt 22) { throw "Node.js 22 or newer is required. Found v$NodeVersion." }

  Set-Location $ProjectRoot
  if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot "node_modules/next"))) {
    Write-Host "Installing project dependencies…"
    & pnpm install --frozen-lockfile
    if ($LASTEXITCODE -ne 0) { throw "Dependency installation failed with exit code $LASTEXITCODE." }
  }

  $MigrationJournal = Join-Path $ProjectRoot "server/database/migrations/meta/_journal.json"
  if (-not (Test-Path -LiteralPath $MigrationJournal)) {
    Write-Host "Generating the initial SQLite migration…"
    & pnpm db:generate
    if ($LASTEXITCODE -ne 0) { throw "Migration generation failed with exit code $LASTEXITCODE." }
  }

  Write-Host "Checking local folders and database…"
  & pnpm setup
  if ($LASTEXITCODE -ne 0) { throw "WaveVault setup failed with exit code $LASTEXITCODE." }

  if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot ".next/BUILD_ID"))) {
    Write-Host "Building the production application…"
    & pnpm build
    if ($LASTEXITCODE -ne 0) { throw "The production build failed with exit code $LASTEXITCODE." }
  }

  $Listening = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  if ($Listening) { throw "Port $Port is already in use by another application. Set APP_PORT to another local port." }

  $LogDirectory = Join-Path $ProjectRoot "data/logs"
  New-Item -ItemType Directory -Force -Path $LogDirectory | Out-Null
  $Stdout = Join-Path $LogDirectory "server-out.log"
  $Stderr = Join-Path $LogDirectory "server-error.log"
  $Process = Start-Process -FilePath "node" -ArgumentList @("scripts/run-next.mjs", "start") -WorkingDirectory $ProjectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $Stdout -RedirectStandardError $Stderr

  $Ready = $false
  for ($Attempt = 0; $Attempt -lt 60; $Attempt++) {
    if ($Process.HasExited) { break }
    try {
      $Health = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 2
      if ($Health.success -and $Health.data.application -eq "WaveVault") { $Ready = $true; break }
    } catch { }
    Start-Sleep -Seconds 1
  }
  if (-not $Ready) {
    $Details = if (Test-Path -LiteralPath $Stderr) { (Get-Content -LiteralPath $Stderr -Tail 20) -join "`n" } else { "No server log was created." }
    throw "WaveVault did not become ready. See data/logs/server-error.log.`n$Details"
  }

  Set-Content -LiteralPath (Join-Path $ProjectRoot "data/wavevault.pid") -Value $Process.Id
  Write-Host "WaveVault is ready at $BaseUrl"
  Start-Process $BaseUrl
} finally {
  $Mutex.ReleaseMutex()
  $Mutex.Dispose()
}
