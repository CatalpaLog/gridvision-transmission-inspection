$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $ProjectRoot
$NpmCmd = (Get-Command npm.cmd -ErrorAction Stop).Source
Write-Host 'This operation clears local uploads and restores the standard workspace data.' -ForegroundColor Yellow
& $NpmCmd run workspace:reset
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host 'Workspace data restored.' -ForegroundColor Green
