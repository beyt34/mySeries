<#
.SYNOPSIS
http://dizi.localhost sitesini bu bilgisayardaki IIS'te kurar ya da kaldırır.
.DESCRIPTION
Bir kez çalıştırılır, ardından portal publish.ps1 ile publish edilir. Yönetici yetkisi ister; yetki yoksa Windows onay penceresi çıkar.
Gereken Microsoft HttpPlatformHandler modülü kurulu değilse indirilip kurulur.
Yeniden çalıştırmak siteyi baştan kurar. Kayıtlar ve publish edilmiş sürümler yerinde kalır.
.EXAMPLE
./iis-setup.ps1
.EXAMPLE
./iis-setup.ps1 -Remove
#>
param([switch]$Remove)
$ErrorActionPreference = 'Stop'

$name = 'mySeries'
$hostName = 'dizi.localhost'
$moduleUrl = 'https://download.microsoft.com/download/8/1/3/813AC4E6-9203-4F7A-8DD5-F3D54D10C5CD/httpPlatformHandler_amd64.msi'
$site = "C:\Publish\$name\site"
$log = "C:\Publish\$name\setup.log"
$appcmd = "$env:SystemRoot\System32\inetsrv\appcmd.exe"

$identity = New-Object Security.Principal.WindowsPrincipal ([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $identity.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    # Klasör burada açılır ki sahibi yönetici değil, publish eden kullanıcı olsun.
    New-Item -ItemType Directory -Force $site | Out-Null
    $arguments = "-NoProfile -ExecutionPolicy RemoteSigned -File `"$PSCommandPath`""
    if ($Remove) { $arguments += ' -Remove' }
    $process = Start-Process powershell.exe -Verb RunAs -ArgumentList $arguments -Wait -PassThru
    if ($process.ExitCode) { throw "Tamamlanamadı. Ayrıntısı: $log" }
    Write-Host "Tamamlandı. Ayrıntısı: $log"
    return
}

function Invoke-Appcmd {
    & $appcmd @args | Out-Host
    if ($LASTEXITCODE) { throw "IIS ayarı yapılamadı: appcmd $args" }
}

function Install-PlatformHandler {
    if (& $appcmd list module /name:httpPlatformHandler) { return }

    $folder = Join-Path $env:TEMP "mySeries-$([guid]::NewGuid())"
    New-Item -ItemType Directory $folder | Out-Null
    try {
        $file = Join-Path $folder 'httpPlatformHandler_amd64.msi'
        $ProgressPreference = 'SilentlyContinue'
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        Invoke-WebRequest $moduleUrl -OutFile $file -UseBasicParsing

        $signature = Get-AuthenticodeSignature $file
        if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') {
            throw "İndirilen dosyanın Microsoft imzası doğrulanamadı ($($signature.Status)); kurulmadı."
        }
        $setup = Start-Process msiexec.exe -ArgumentList "/i `"$file`" /quiet /norestart" -Wait -PassThru
        if ($setup.ExitCode -notin 0, 3010) { throw "Modül kurulamadı (msiexec $($setup.ExitCode))." }
    }
    finally {
        Remove-Item -Recurse -Force $folder
    }
    if (-not (& $appcmd list module /name:httpPlatformHandler)) { throw 'Modül kuruldu ama IIS listesinde görünmüyor.' }
    Write-Host 'HttpPlatformHandler modülü kuruldu.'
}

New-Item -ItemType Directory -Force $site | Out-Null
Start-Transcript -Path $log -Force | Out-Null
try {
    if (-not (Test-Path $appcmd)) { throw 'Bu bilgisayarda IIS kurulu değil.' }
    if (-not $Remove) { Install-PlatformHandler }

    if (& $appcmd list site /name:$name) { Invoke-Appcmd delete site $name }
    if (& $appcmd list apppool /name:$name) { Invoke-Appcmd delete apppool $name }
    if ($Remove) {
        Write-Host 'Site kaldırıldı. Kayıtlar ve publish edilmiş sürümler yerinde duruyor.'
        return
    }

    # Boşta kalınca ya da belirli aralıklarla kapanmaz.
    Invoke-Appcmd add apppool /name:$name /managedRuntimeVersion: /enable32BitAppOnWin64:false /startMode:AlwaysRunning `
        /processModel.idleTimeout:00:00:00 /recycling.periodicRestart.time:00:00:00
    # Tarayıcı .localhost adreslerini kendisi bu bilgisayara çevirir; hosts dosyasına kayıt gerekmez.
    Invoke-Appcmd add site /name:$name /physicalPath:$site "/bindings:http/127.0.0.1:80:$hostName,http/[::1]:80:$hostName"
    # preloadEnabled: IIS açılınca portalı ilk isteği beklemeden başlatır; 20.00 yedeği için portalın açık olması gerekir.
    Invoke-Appcmd set app "$name/" /applicationPool:$name /preloadEnabled:true
    # web.config'teki bu iki bölüme yalnız bu site için izin verir.
    foreach ($section in 'handlers', 'modules') {
        Invoke-Appcmd unlock config $name "/section:system.webServer/$section" /commit:apphost
    }
    Write-Host "Site hazır: http://$hostName"
}
catch {
    Write-Host "HATA: $_"
    exit 1
}
finally {
    Stop-Transcript | Out-Null
}
