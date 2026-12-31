# mySeries

Kişisel dizi takip portalı: ne izlediğinizi, nerede kaldığınızı ve yeni bölüm çıkıp çıkmadığını gösterir.

Adres: **http://dizi.localhost**. Portal IIS'te çalışır, bilgisayarla birlikte açılır ve yalnız bu bilgisayardan erişilebilir. Kayıtlar `C:\Publish\mySeries\db` klasöründeki SQLite dosyasındadır; repoda durmaz.

## Kurulum

Gerekenler: IIS, Node.js 24 ya da üstü, PowerShell 7.4 ve ücretsiz bir TMDB hesabı.

1. [themoviedb.org](https://www.themoviedb.org) hesabınızda **Ayarlar > API** sayfasını açın. İlk kez alıyorsanız oradan başvurup kullanım koşullarını kabul edin; kişisel kullanım ücretsizdir. Sayfadaki **API Read Access Token** değerini kopyalayın (uzun olan), `.env.example` dosyasını `.env` adıyla çoğaltın ve değeri `TMDB_TOKEN=` satırına yapıştırın:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

2. Siteyi bir kez kurun. Windows yönetici onayı ister; Microsoft HttpPlatformHandler modülü yoksa indirip kurar:

   ```powershell
   ./iis-setup.ps1
   ```

3. Portalı publish edin:

   ```powershell
   ./publish.ps1
   ```

Siteyi kaldırmak için `./iis-setup.ps1 -Remove`; kayıtlar yerinde kalır.

## Publish

```powershell
./publish.ps1
```

Testleri ve tip kontrolünü çalıştırır, arayüzü derler, kayıtların yedeğini alır ve siteyi yeni sürüme geçirir. Yönetici onayı istemez. Her sürüm `C:\Publish\mySeries\versions` altında kendi klasöründedir, son beşi saklanır. Yeni sürüm açılmazsa site önceki sürüme döner. Eski bir sürüme elle dönmek için: `./publish.ps1 -Version <klasör adı>`.

Repodaki değişiklik publish edilene kadar siteyi etkilemez. `.env` dosyasındaki TMDB anahtarı değişirse de publish etmek gerekir; publish, anahtarı `C:\Publish\mySeries\.env` dosyasına yazar.

## Kısayollar

| Tuş | Ne yapar |
| --- | --- |
| `/` | Arama kutusuna geçer |
| `Esc` | Arama kutusundayken, aramadan önceki sayfaya döner |
| `Ctrl+Z` | Bildirimi hâlâ ekranda olan son işlemi, not ya da arama kutusundayken yazılan metni geri alır; sezon seçme penceresi açıkken çalışmaz |
| `Ctrl+Enter` | Yazılan notu kaydeder; nottan çıkınca da kaydedilir |

## Günlük güncelleme

Yeni bölümler, IMDb puanları ve platform bilgisi her sabah 07:00'de yenilenir. Bunu Task Scheduler'daki `mySeries daily update` görevi yapar; görevi `publish.ps1` kurar ve her sürüm değişikliğinde yeni sürüme geçirir. Bilgisayar o saatte kapalıysa görev sonraki açılışta çalışır. Portalın açık olması gerekmez. Sonuçlar `C:\Publish\mySeries\logs\sync.log` dosyasına yazılır.

Aynı işi ana sayfadaki **Şimdi güncelle** düğmesi de yapar. Görevi hemen çalıştırmak ya da saatini değiştirmek için:

```powershell
Start-ScheduledTask 'mySeries daily update'
```

```powershell
./scripts/daily-task.ps1 -Time 08:30
```

`./scripts/daily-task.ps1 -Remove` görevi kaldırır, ama sonraki publish yeniden kurar. Kalıcı olarak durdurmak için görevi Task Scheduler'da devre dışı bırakın.

## Yedek

Yedekler OneDrive'ın eşitlediği `Belgeler\DbBackup\mySeries` klasörüne yazılır:

| Dosya | Ne zaman |
| --- | --- |
| `myseries-backup-<tarih>.db` | Her gün saat 20.00'de. Bilgisayar o saatte kapalıysa açılınca alınır, o akşam 20.00'de yenilenir. **Ayarlar** sayfasındaki **Şimdi yedek al** da bu dosyayı yazar. |
| `myseries-backup-<tarih>-<saat>.db` | Her publish'ten hemen önce |
| `myseries-backup-<tarih>.json` | Yalnız `npm run backup` çalıştırılınca, günün yedeğiyle birlikte |

Son 30 günün yedekleri ve daha eskilerde her ayın ilk günlük yedeği saklanır; publish öncesi yedekler 30 günden sonra silinir. Adı bu kalıba uymayan dosyalara dokunulmaz. Son yedeğin zamanı **Ayarlar** sayfasında görünür. Aynı sayfadan kendi kayıtlarınızı JSON olarak indirebilirsiniz.

**Yedekten dönme:** Yönetici PowerShell'inde siteyi durdurun:

```powershell
C:\Windows\System32\inetsrv\appcmd stop apppool mySeries
```

Bugünkü kayıtları tarihli bir klasöre taşıyıp yedeği yerine koyun (yedeğin tarihini değiştirin):

```powershell
$old = "C:\Publish\mySeries\db\old-$(Get-Date -Format yyyyMMdd-HHmmss)"
New-Item -ItemType Directory $old
Move-Item C:\Publish\mySeries\db\myseries.db* $old
Copy-Item "$([Environment]::GetFolderPath('MyDocuments'))\DbBackup\mySeries\myseries-backup-2026-12-31.db" C:\Publish\mySeries\db\myseries.db
```

Siteyi yeniden başlatın:

```powershell
C:\Windows\System32\inetsrv\appcmd start apppool mySeries
```

## Geliştirme

Deneme sürümü gerçek kayıtlara dokunmaz; verisi repodaki `db/dev` klasöründedir ve git'e girmez. `npm install` ve `npm run build` sonrasında `npm start` ile <http://localhost:4310> adresinde açılır. Gerçek kayıtların kopyasıyla denemek için, deneme sürümü kapalıyken son yedeği kopyalayın:

```powershell
New-Item db/dev -ItemType Directory -Force; Remove-Item db/dev/myseries.db*; Get-ChildItem "$([Environment]::GetFolderPath('MyDocuments'))\DbBackup\mySeries\myseries-backup-*.db" | Sort-Object LastWriteTime | Select-Object -Last 1 | Copy-Item -Destination db/dev/myseries.db
```

TMDB anahtarı olmadan denemek için `npm run demo` komutunu çalıştırıp <http://localhost:4311> adresini açın. Kurgusal dizilerle çalışır, yaptığınız değişiklikler kapanınca silinir.

| Komut | Ne yapar |
| --- | --- |
| `npm start` | Deneme sürümünü açar |
| `npm run demo` | Örnek veriyle açar |
| `npm run dev` | Geliştirme sunucuları; arayüz <http://localhost:5173> |
| `npm run build` | Arayüzü derler |
| `npm test` | Testler |
| `npm run typecheck` | Tip kontrolü |
| `npm run sync` | Günlük güncellemeyi deneme kayıtlarında çalıştırır |
| `npm run backup` | Gerçek kayıtların yedeğini ve JSON halini yedek klasörüne alır |
| `npm run db:generate -- --name <ad>` | `schema.ts` değişince migration üretir; adı İngilizce verin |

Kodda, script'lerde, dosya ve sayfa adreslerinde adlar İngilizcedir. Ekran metinleri, hata ve script iletileri, yorumlar ve belgeler Türkçedir.

## Klasörler

| Yol | İçerik |
| --- | --- |
| `packages/core` | Veritabanı, kurallar, TMDB ve IMDb, güncelleme, yedek |
| `apps/api` | HTTP katmanı; derlenmiş arayüzü de sunar |
| `apps/web` | React arayüzü |
| `scripts` | Günlük güncelleme, yedek ve görev |
| `publish.ps1`, `iis-setup.ps1` | Publish ve bir kerelik site kurulumu |
| `docs/rules.md` | Ekranların ve güncellemenin uyduğu kurallar |
| `docs/status.md` | Kararlar ve kalan işler |
| `db/dev` | Deneme kayıtları, yedekleri ve log'u; repoya girmez |
| `C:\Publish\mySeries\db` | Gerçek kayıtlar ve IMDb puan dosyası |
| `C:\Publish\mySeries\logs` | Portalın (`mySeries_…log`) ve günlük güncellemenin (`sync.log`) log'u |
| `C:\Publish\mySeries\versions` | Publish edilmiş son beş sürüm |
| `C:\Publish\mySeries\site` | IIS'in okuduğu `web.config` |

## Veri kaynakları

- This product uses the TMDB API but is not endorsed or certified by TMDB.
- Information courtesy of IMDb (https://www.imdb.com). Used with permission.
- Nerede izlenir bilgisi TMDB aracılığıyla JustWatch'tan gelir.

Bu izinler kişisel ve ticari olmayan kullanım içindir.
