<#
.SYNOPSIS
Sitede açık olan sürümün klasörünü döndürür. Sürümü publish.ps1 yazdığı web.config belirler.
#>
$ErrorActionPreference = 'Stop'
if ((Get-Content 'C:\Publish\mySeries\site\web.config' -Raw -ErrorAction Ignore) -notmatch '&quot;([^&]+)\\apps\\api\\src\\server\.ts&quot;') {
    throw 'Publish edilmiş sürüm yok; önce publish.ps1 çalıştır.'
}
$Matches[1]
