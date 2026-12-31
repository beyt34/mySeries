<#
.SYNOPSIS
Canlı kayıtların yedeğini ve JSON halini Belgeler\DbBackup\mySeries klasörüne alır (npm run backup).
.DESCRIPTION
Repodaki kodu değil, sitede açık olan sürümü çalıştırır; canlı kayıtları yalnız publish edilen sürüm açar.
#>
$ErrorActionPreference = 'Stop'
$folder = & "$PSScriptRoot\live-version.ps1"
node '--env-file=C:\Publish\mySeries\.env' "$folder\scripts\backup.ts"
exit $LASTEXITCODE
