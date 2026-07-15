param(
    [switch]$VerifyOnly
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $ProjectRoot

function Write-Step([string]$Message) {
    Write-Host "[START] $Message" -ForegroundColor Cyan
}

function Stop-WithError([string]$Message) {
    Write-Host "[ERROR] $Message" -ForegroundColor Red
    exit 1
}

function Get-Executable([string]$Name) {
    $command = Get-Command $Name -ErrorAction SilentlyContinue
    if ($null -eq $command) { return $null }
    return $command.Source
}

Write-Step "Project root: $ProjectRoot"

$NodeExe = Get-Executable 'node.exe'
if (-not $NodeExe) { $NodeExe = Get-Executable 'node' }
if (-not $NodeExe) { Stop-WithError 'Node.js was not found. Install Node.js 22 LTS or 24 LTS and reopen VS Code.' }

$NodeVersion = (& $NodeExe -p "process.versions.node").Trim()
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($NodeVersion)) {
    Stop-WithError 'Node.js is installed but its version could not be read.'
}
$NodeMajor = [int](($NodeVersion -split '\.')[0])
if ($NodeMajor -lt 22) {
    Stop-WithError "Node.js $NodeVersion is too old. Node.js 22 or newer is required."
}
Write-Host "[OK] Node.js $NodeVersion"

$NpmCmd = Get-Executable 'npm.cmd'
if (-not $NpmCmd) { Stop-WithError 'npm.cmd was not found. Reinstall Node.js and reopen VS Code.' }
$NpmVersion = (& $NpmCmd --version).Trim()
if ($LASTEXITCODE -ne 0) { Stop-WithError 'npm could not be executed.' }
Write-Host "[OK] npm $NpmVersion"

$PythonExe = $null
$PythonPrefix = @()
$PythonCandidate = Get-Executable 'python.exe'
if (-not $PythonCandidate) { $PythonCandidate = Get-Executable 'python' }
if ($PythonCandidate) {
    & $PythonCandidate -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)" 2>$null
    if ($LASTEXITCODE -eq 0) { $PythonExe = $PythonCandidate }
}
if (-not $PythonExe) {
    $PyLauncher = Get-Executable 'py.exe'
    if (-not $PyLauncher) { $PyLauncher = Get-Executable 'py' }
    if ($PyLauncher) {
        & $PyLauncher -3 -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)" 2>$null
        if ($LASTEXITCODE -eq 0) {
            $PythonExe = $PyLauncher
            $PythonPrefix = @('-3')
        }
    }
}
if (-not $PythonExe) { Stop-WithError 'Python 3.10 or newer was not found. Install Python and reopen VS Code.' }
$PythonVersion = (& $PythonExe @PythonPrefix -c "import platform; print(platform.python_version())").Trim()
Write-Host "[OK] Python $PythonVersion"

$LockFile = Join-Path $ProjectRoot 'package-lock.json'
if (-not (Test-Path -LiteralPath $LockFile)) { Stop-WithError 'package-lock.json is missing.' }
$LockText = Get-Content -LiteralPath $LockFile -Raw
if ($LockText -match 'applied-caas|internal\.api\.openai\.org') {
    Stop-WithError 'package-lock.json contains a non-public package registry. Use the clean project archive.'
}

$env:NPM_CONFIG_REGISTRY = 'https://registry.npmjs.org/'
$env:NPM_CONFIG_AUDIT = 'false'
$env:NPM_CONFIG_FUND = 'false'

$ViteLauncher = Join-Path $ProjectRoot 'node_modules\.bin\vite.cmd'
$NodeDependenciesReady = Test-Path -LiteralPath $ViteLauncher
if ($NodeDependenciesReady) {
    & $NpmCmd ls --depth=0 --silent *> $null
    if ($LASTEXITCODE -ne 0) { $NodeDependenciesReady = $false }
}
if (-not $NodeDependenciesReady) {
    Write-Step 'Installing Node dependencies...'
    & $NpmCmd ci --include=dev --registry=https://registry.npmjs.org/ --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) {
        Write-Host '[WARN] npm ci failed. Retrying with npm install.' -ForegroundColor Yellow
        & $NpmCmd install --include=dev --registry=https://registry.npmjs.org/ --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { Stop-WithError 'Node dependency installation failed.' }
    }
}
if (-not (Test-Path -LiteralPath $ViteLauncher)) {
    Stop-WithError 'Vite was not installed correctly. Delete node_modules and run this launcher again.'
}
Write-Host '[OK] Node dependencies are ready.'

& $PythonExe @PythonPrefix -c "import cv2, numpy, PIL, sklearn, joblib" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Step 'Installing Python image dependencies...'
    & $PythonExe @PythonPrefix -m pip install -r (Join-Path $ProjectRoot 'inference_service\requirements.txt')
    if ($LASTEXITCODE -ne 0) { Stop-WithError 'Python dependency installation failed.' }
}
Write-Host '[OK] Python dependencies are ready.'

if ($VerifyOnly) {
    Write-Step 'Running Windows verification...'
    & $NpmCmd run benchmark
    if ($LASTEXITCODE -ne 0) { Stop-WithError 'Benchmark failed.' }
    & $NpmCmd run check
    if ($LASTEXITCODE -ne 0) { Stop-WithError 'Project verification failed.' }
    Write-Host '[OK] All verification checks passed.' -ForegroundColor Green
    exit 0
}

Write-Step 'Preparing local authentication and security configuration...'
& $NodeExe (Join-Path $ProjectRoot 'scripts\bootstrap-security.mjs')
if ($LASTEXITCODE -ne 0) { Stop-WithError 'Security initialization failed.' }

Write-Step 'Preparing the system material library...'
& $NpmCmd run materials:seed
if ($LASTEXITCODE -ne 0) { Stop-WithError 'Material library initialization failed.' }

Write-Host ''
Write-Host 'Transmission Inspection Operations Platform is starting.' -ForegroundColor Green
Write-Host 'Web:    http://localhost:5173'
Write-Host 'Health: http://localhost:3001/api/health'
Write-Host 'Keep this terminal open. Press Ctrl+C to stop the platform.'
Write-Host ''

& $NpmCmd run demo
$ExitCode = $LASTEXITCODE
if ($ExitCode -ne 0) {
    Stop-WithError "The platform stopped with exit code $ExitCode. Check whether ports 3001 or 5173 are already in use."
}
exit 0
