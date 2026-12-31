<#
.SYNOPSIS
Günlük güncelleme görevini Task Scheduler'a kaydeder ya da kaldırır.
.DESCRIPTION
Görev her sabah, sitede açık olan sürümü çalıştırır. Bilgisayar o saatte kapalıysa oturum açıldıktan sonra çalışır.
publish.ps1 bu script'i her sürüm değişikliğinde kendisi çalıştırır; görevin saati değişmez.
Yalnız bu kullanıcı için kaydedilir, yönetici yetkisi istemez.
.EXAMPLE
./scripts/daily-task.ps1 -Time 08:30
.EXAMPLE
./scripts/daily-task.ps1 -Remove
#>
#Requires -Version 7.4
param(
    [ValidatePattern('^([01]\d|2[0-3]):[0-5]\d$')]
    [string]$Time,
    [switch]$Remove
)
$ErrorActionPreference = 'Stop'

$name = 'mySeries daily update'
$publish = 'C:\Publish\mySeries'

if ($Remove) {
    Unregister-ScheduledTask -TaskName $name -Confirm:$false
    Write-Host "Görev kaldırıldı: $name. Sonraki publish yeniden kaydeder."
    return
}

$folder = & "$PSScriptRoot\live-version.ps1"
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source

# conhost --headless, görev çalışırken ekranda pencere açılmasını önler.
$task = @{
    TaskName = $name
    Action   = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\conhost.exe" -WorkingDirectory $publish `
        -Argument "--headless `"$node`" `"--env-file=$publish\.env`" `"$folder\scripts\sync.ts`" --retry"
}

if (Get-ScheduledTask -TaskName $name -ErrorAction Ignore) {
    if ($Time) { $task.Trigger = New-ScheduledTaskTrigger -Daily -At $Time }
    Set-ScheduledTask @task | Out-Null
}
else {
    $task.Trigger = New-ScheduledTaskTrigger -Daily -At ($Time ? $Time : '07:00')
    $task.Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
        -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 45)
    $task.Principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
    $task.Description = 'Takip edilen dizilerin yeni bölümlerini, IMDb puanlarını ve platform bilgisini günceller.'
    Register-ScheduledTask @task | Out-Null
}
Write-Host "Günlük görev hazır: $name (sürüm $(Split-Path $folder -Leaf)). Log: $publish\logs\sync.log"
