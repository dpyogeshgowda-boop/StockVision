$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$vbsPath = Join-Path $PSScriptRoot "run_silent_startup.vbs"

if (-not (Test-Path $vbsPath)) {
    throw "Missing startup script: $vbsPath"
}

$taskName = "StockVisionAutoUpdateOnLogon"
$action = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$vbsPath`"" -WorkingDirectory $projectRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 15)

try {
    Register-ScheduledTask `
        -TaskName $taskName `
        -Action $action `
        -Trigger $trigger `
        -Settings $settings `
        -Description "Automatically updates StockVision NIFTY 50 stock data and starts backend on system logon." `
        -Force | Out-Null
    Write-Host "Registered Windows Scheduled Task: $taskName"
} catch {
    Write-Warning "Scheduled Task registration failed ($($_.Exception.Message)). Falling back to Startup folder shortcut."
}

$startupDir = [Environment]::GetFolderPath("Startup")
$shortcutPath = Join-Path $startupDir "StockVision Auto Update.lnk"
$wsh = New-Object -ComObject WScript.Shell
$shortcut = $wsh.CreateShortcut($shortcutPath)
$shortcut.TargetPath = "wscript.exe"
$shortcut.Arguments = "`"$vbsPath`""
$shortcut.WorkingDirectory = $projectRoot
$shortcut.Description = "StockVision Automatic Market Data Sync on System Startup"
$shortcut.Save()

Write-Host "Created Startup shortcut: $shortcutPath"
