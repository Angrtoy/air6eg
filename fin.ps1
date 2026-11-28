$ErrorActionPreference = "Continue"
$MainPs1 = Join-Path $PSScriptRoot "scripts\flash_windows.ps1"
if (Test-Path $MainPs1) {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $MainPs1 @args
    exit $LASTEXITCODE
}
$WinBoot = Join-Path $PSScriptRoot "win.ps1"
if (Test-Path $WinBoot) {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $WinBoot @args
    exit $LASTEXITCODE
}
Write-Host "[ERROR] Missing scripts\flash_windows.ps1" -ForegroundColor Red
exit 1
