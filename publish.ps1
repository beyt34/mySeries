<#
.SYNOPSIS
Portalı test eder, derler ve http://dizi.localhost sitesini yeni sürüme geçirir.
.DESCRIPTION
Her sürüm C:\Publish\mySeries\versions altında kendi klasörüne çıkar; son beşi saklanır. Yeni sürüm açılmazsa site önceki sürüme döner.
Sürüm değişmeden hemen önce kayıtların yedeği Belgeler\DbBackup\mySeries klasörüne alınır. Günlük güncelleme görevi de aynı sürüme geçirilir.
Site bir kez iis-setup.ps1 ile kurulur.
.PARAMETER Version
Derleme yapmadan, saklanan bir sürüme geçer. Sürümün adı, versions altındaki klasörün adıdır.
.EXAMPLE
./publish.ps1
.EXAMPLE
./publish.ps1 -Version 2026-12-31-211500
#>
#Requires -Version 7.4
param([string]$Version)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$url = 'http://dizi.localhost'
$publish = 'C:\Publish\mySeries'
$versions = "$publish\versions"
$config = "$publish\site\web.config"
$settings = "$publish\.env"
# Belgeler klasörünü OneDrive eşitler.
$backups = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'DbBackup\mySeries'
$siteUser = 'IIS APPPOOL\mySeries'
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source

# Yarım yazılmış dosya okunmasın diye yeni içerik tek adımda yerine geçer.
function Set-File([string]$path, [string]$content) {
    Set-Content "$path.new" $content -NoNewline
    Move-Item "$path.new" $path -Force
}

function New-Version([string]$folder) {
    Push-Location $PSScriptRoot
    try {
        # npm bu dosyayı kurulum bitince yazar; yoksa ya da eskiyse paketler yarım ya da güncel değildir.
        $installed = Get-Item node_modules/.package-lock.json -Force -ErrorAction Ignore
        if (-not $installed -or $installed.LastWriteTime -lt (Get-Item package-lock.json).LastWriteTime) { npm ci --no-audit --no-fund }
        npm test
        npm run typecheck
        npm run build

        foreach ($path in '.npmrc', 'package.json', 'package-lock.json', 'apps/api/package.json', 'apps/api/src', 'apps/web/package.json', 'apps/web/dist',
            'packages/core/package.json', 'packages/core/src', 'packages/core/drizzle', 'scripts/sync.ts', 'scripts/backup.ts') {
            New-Item -ItemType Directory -Force (Split-Path "$folder/$path") | Out-Null
            Copy-Item $path "$folder/$path" -Recurse
        }
        Remove-Item "$folder/apps/api/src/demo", "$folder/packages/core/src/testing" -Recurse
        Get-ChildItem $folder -Recurse -Filter *.test.ts | Remove-Item
        Set-Content "$folder/apps/web/dist/version.txt" (Split-Path $folder -Leaf) -NoNewline

        # Paketler kopyalanmaz: repodaki @myseries bağlantıları repoyu gösterir, sürüm repodaki kodu çalıştırırdı.
        Set-Location $folder
        npm ci --omit=dev --workspace=@myseries/api --no-audit --no-fund
        $links = @(Get-ChildItem node_modules/@myseries)
        if ('core' -notin $links.Name -or ($links | Where-Object { -not "$($_.ResolvedTarget)".StartsWith("$folder\") })) {
            throw "Sürümün paket bağlantıları kendi klasörünü göstermiyor: $folder\node_modules\@myseries"
        }
    }
    finally { Pop-Location }
}

# Siteye ve günlük göreve verilen ortam değişkenleri. TMDB anahtarı repodaki .env dosyasından, orada yoksa bu dosyanın eskisinden gelir.
function New-Settings {
    $token = @(Get-Content "$PSScriptRoot\.env", $settings -ErrorAction Ignore) -match '^\s*TMDB_TOKEN\s*=\s*\S' | Select-Object -First 1
    if (-not $token) { Write-Warning 'TMDB_TOKEN tanımlı değil: arama ve güncelleme çalışmaz. Repodaki .env dosyasına ekleyip yeniden publish et.' }
    @"
# publish.ps1 üretir; elle değiştirme.
DB_DIR='$publish\db'
BACKUP_DIR='$backups'
LOG_DIR='$publish\logs'
$token
"@
}

function New-SiteConfig([string]$folder) {
    # PORT'u her açılışta IIS seçer.
    # WebDAV kurulu bilgisayarda PUT ve DELETE isteklerini portala bırakmaz.
    # PassThrough olmazsa IIS, portalın hata iletilerinin yerine kendi hata sayfasını koyar.
    @"
<?xml version="1.0" encoding="utf-8"?>
<!-- publish.ps1 üretir; elle değiştirme. -->
<configuration>
  <system.webServer>
    <modules>
      <remove name="WebDAVModule" />
    </modules>
    <handlers>
      <add name="mySeries" path="*" verb="*" modules="httpPlatformHandler" resourceType="Unspecified" />
    </handlers>
    <httpPlatform processPath="$node" arguments="&quot;--env-file=$settings&quot; &quot;$folder\apps\api\src\server.ts&quot;" startupTimeLimit="60"
        stdoutLogEnabled="true" stdoutLogFile="$publish\logs\mySeries">
      <environmentVariables>
        <environmentVariable name="PORT" value="%HTTP_PLATFORM_PORT%" />
      </environmentVariables>
    </httpPlatform>
    <httpErrors existingResponse="PassThrough" />
  </system.webServer>
</configuration>
"@
}

function Wait-Version([string]$name) {
    foreach ($i in 1..60) {
        try {
            if ((Invoke-RestMethod "$url/version.txt" -TimeoutSec 5) -eq $name) {
                Invoke-RestMethod "$url/api/library" -TimeoutSec 5 | Out-Null
                return $true
            }
        }
        catch { }
        Start-Sleep 1
    }
    $false
}

try { [Security.Principal.NTAccount]::new($siteUser).Translate([Security.Principal.SecurityIdentifier]) | Out-Null }
catch { throw 'Site kurulu değil; önce iis-setup.ps1 çalıştır.' }

New-Item -ItemType Directory -Force $versions, "$publish\site", "$publish\db", "$publish\logs" | Out-Null

$isNew = -not $Version
if ($isNew) {
    $Version = Get-Date -Format 'yyyy-MM-dd-HHmmss'
    $built = $false
    try {
        New-Version "$versions\$Version"
        $built = $true
    }
    finally { if (-not $built) { Remove-Item "$versions\$Version" -Recurse -Force -ErrorAction Ignore } }
}
$folder = (Resolve-Path "$versions\$Version").Path

New-Item -ItemType Directory -Force $backups | Out-Null
# Site IIS'in kendi kullanıcısıyla çalışır; kullanıcının klasörlerinden yalnız buna yazabilir.
icacls $backups /grant "${siteUser}:(OI)(CI)M" | Out-Null

Set-File $settings (New-Settings)
if (Test-Path "$publish\db\myseries.db") {
    try { node "--env-file=$settings" "$folder\scripts\backup.ts" --before-publish | ForEach-Object { Write-Host "Yedek alındı: $_" } }
    # Açılmayan siteyi düzeltmek için de publish edilir; bu yüzden publish durmaz.
    catch { Write-Warning "Publish öncesi yedek alınamadı: $_" }
}

Write-Host "Sürüm $Version açılıyor..."
$previous = Get-Content $config -Raw -ErrorAction Ignore
$started = $false
try {
    # IIS, web.config değişince çalışan portalı kapatır ve yenisini başlatır.
    Set-File $config (New-SiteConfig $folder)
    $started = Wait-Version $Version
}
# Beklerken Ctrl+C'ye basılırsa da site açılmayan sürümde kalmaz.
finally { if (-not $started -and $previous) { Set-File $config $previous } }

if (-not $started) {
    $restored = $previous -and (Wait-Version (Split-Path (& "$PSScriptRoot\scripts\live-version.ps1") -Leaf))
    if ($isNew) {
        # Açılmayan sürüm, saklanan beş sürümden birinin yerini almasın. Süreci kapanana kadar dosyaları silinemez.
        foreach ($i in 1..15) {
            Remove-Item $folder -Recurse -Force -ErrorAction Ignore
            if (-not (Test-Path $folder)) { break }
            Start-Sleep 1
        }
        if (Test-Path $folder) { Write-Warning "Açılmayan sürümün klasörü silinemedi, elle sil: $folder" }
    }
    throw "Sürüm $Version açılmadı$(if ($restored) { ', site önceki sürüme döndü' }). Portalın log'u: $publish\logs"
}

& "$PSScriptRoot\scripts\daily-task.ps1"

Get-ChildItem $versions -Directory | Sort-Object Name -Descending | Select-Object -Skip 5 |
    Where-Object FullName -ne $folder | Remove-Item -Recurse -Force -ErrorAction Continue
Write-Host "Publish edildi: $url (sürüm $Version)"
