# Durum ve kararlar

Portalın uygulanırken aldığı kararlar, nedenleri ve kalan işler.

## Kararlar

| Tarih | Karar |
| --- | --- |
| 22.12.2026 | Bütün belgeler bu repoda durur. |
| 22.12.2026 | TMDB anahtarı olmadan da örnek veriyle (`npm run demo`) geliştirilip denenebilir. |
| 25.12.2026 | Dizilere iki özellik eklendi: oyuncular ve kullanıcının eklediği platformlar. |
| 25.12.2026 | Film bölümü yapılmayacak; portal yalnız dizileri takip eder. |
| 25.12.2026 | Oyuncu sayfasına biyografi, doğum bilgisi, yaş ve fotoğraflar; dizi sayfasına bölüm konuları ve resimler eklendi. |
| 25.12.2026 | Türkçe adı olmayan bölümde İngilizce adı gösterilir. |
| 25.12.2026 | İngilizce bölüm konuları ve oyuncu biyografileri Chrome'un yerleşik çevirisiyle Türkçeye çevrilir. DeepL gibi hesap ve anahtar isteyen servisler kullanılmaz. |
| 25.12.2026 | Toplu ekleme (dizi listesini yapıştırıp bir seferde ekleme) beklemeye alındı; şimdilik gerek görülmedi. |
| 28.12.2026 | Dizinin portalda görünen adı elle değiştirilebilir (Law & Order için "Hukuk ve Düzen" gibi). İngilizce bölüm adları da otomatik çevrilir, İngilizcesi yanında durur. |
| 28.12.2026 | Ana sayfa üç listeye ayrılır: şu an izlenenler, ara verilenler, henüz başlanmayanlar. Taşıma sürükleyerek değil düğmeyle yapılır. |
| 28.12.2026 | Platform ilk bölümü iki bölüm sayıyorsa, diziye konan bir işaretle platformdaki bölüm numarası da gösterilir. |
| 30.12.2026 | Portal, bilgisayardaki IIS'te `http://dizi.localhost` adresiyle çalışır; `npm start` penceresini açık tutmak gerekmez. Adresin sonu `.localhost`, çünkü Chrome'un çevirisi başka adlarda HTTPS ister. |
| 31.12.2026 | Kodda, script'lerde, dosya, klasör, görev ve sayfa adreslerinde bütün adlar İngilizcedir; test adları da. Ekran metinleri, iletiler, yorumlar, belgelerin içeriği ve dizi verisi Türkçedir. Eski sayfa adresleri (`/dizi/…`, `/kutuphane`) yönlendirilmez. |
| 31.12.2026 | Portal `C:\Publish\mySeries` klasöründen çalışır; db, log ve yedek repoda durmaz. Deneme sürümü ve testler canlı kayıtları açmaz. |
| 31.12.2026 | Yedekler OneDrive'ın eşitlediği `Belgeler\DbBackup\mySeries` klasöründedir: her gün 20.00'de ve her publish'ten önce. Günlük güncelleme yedek almaz. IIS'in `mySeries` kullanıcısına, Belgeler içinde yalnız bu klasör için yazma izni verilir. |
| 31.12.2026 | Repo public'tir. Kişisel bilgi (izlenen diziler, kayıt sayıları, e-posta, başka projeler) koda, belgelere ve commit'lere yazılmaz. |

## Veritabanı

- `sync_runs` tablosu güncellemenin geçmişini tutar ve iki güncellemenin aynı anda çalışmasını önler.
- `titles` tablosunda özet, geniş görsel, TMDB izleme sayfası ve kütüphaneden çıkarılma anı; `availability` tablosunda platform sırası durur. Çıkarılma anı, dizinin geri alma için bir hafta daha durmasını sağlar.
- Oyuncular `titles.cast_members` sütununda, diziye eklenen platformlar `library.my_providers` sütununda durur. `providers` tablosu, eklenebilecek platformların listesidir: TMDB'nin Türkiye listesi ve kullanıcının adını yazdıkları (numarası eksi olanlar).
- Dizinin resimleri `titles.image_paths`, bölümün konusu ve karesi `episodes.overview` ve `episodes.still_path` sütunlarındadır. Konunun İngilizce olduğu `episodes.overview_in_english`, adın İngilizce olduğu `episodes.name_in_english` sütununda yazar; çevirileri saklanmaz. Kullanıcının diziye verdiği ad `library.my_name` sütunundadır. Görsellerin kendisi indirilmez, TMDB'den gösterilir.
- `0003`, `0004`, `0005` ve `0006` migration'ları, Türkçe ya da İngilizce adı ve konusu eksik olabilecek dizileri bir kez yeniden çektirir.

## Bilinen sınırlar

- **Platformlar:** TMDB bazı yerli platformları göstermez; elle eklenir. GAİN, TRT İzle ve YouTube gibi TMDB listesinde olmayanların adı yazılır. Platform adları TMDB'den geldiği gibi gösterilir ("Apple TV Store" gibi).
- **Otomatik çeviri:** Denenen konuların çoğunda ana olay doğru geçti; bazılarında bir cümlenin kişileri karıştı, deyimler ve özel adlar bozuldu. Uzun biyografilerde hangi rolün hangi dizide olduğu karışabiliyor. Kısa bölüm adlarında yanılabiliyor ve ad platformlardakiyle aynı olmayabilir. Bu yüzden İngilizcesi hep bir tık uzakta durur.
- **Türkçe harfli arama:** TMDB, Türkçe harfli kelimeyi yalnız tam yazılınca bulur; arama bu yüzden sade yazılışla da yapılır. Gerçek TMDB ile 76 yazılış denendi, boş dönen kalmadı.
- **İngilizcesiyle arama:** Yazılan ad tam olarak bir dizinin adıysa yapılmaz. Chrome "yalı çapkını"nı "lick" diye çeviriyor ve ilgisiz diziler geliyor.
- **Yazım hatalı arama:** TMDB yazım hatasını düzeltmez; `similar.ts` düzeltir. Gerçek TMDB'de denenen 42 yazılışın 32'sinde aranan dizi bulundu; "vitcher" ve "blek miror" gibi yazılışlarda bulunamadı.
- **Toplam süre:** TMDB'de süresi olmayan bölüm varsa "yaklaşık" yazar.

## Publish düzeni

- `publish.ps1`, her sürümü `C:\Publish\mySeries\versions` altında kendi klasörüne kurar. Paketler kopyalanmaz, sürüm klasöründe `npm ci` ile kurulur: `node_modules\@myseries` altındaki bağlantılar mutlak yolludur, kopyalansaydı sürüm repodaki kodu çalıştırırdı.
- Db, yedek ve log klasörleri `DB_DIR`, `BACKUP_DIR` ve `LOG_DIR` ortam değişkenleriyle verilir. Site ve günlük görev bunları ve TMDB anahtarını `C:\Publish\mySeries\.env` dosyasından alır (`node --env-file`); anahtar `web.config`'e yazılmaz. Değişken yoksa repodaki `db/dev` kullanılır.
- Bir yedeğe bakarken dosyayı `file:…?mode=ro&immutable=1` ile açın; yoksa OneDrive klasöründe `-shm` ve `-wal` dosyaları kalır.
- `.npmrc`: npm, better-sqlite3'ü baştan derlemeye kalkıp C++ araçları istiyordu; oysa derlenmiş hali paketin içinde. `ignore-scripts=true` bunu önler.
- Denenenler: günlük görevin elle çalıştırılması, portal açıkken ve açılışta kaçmış yedeğin kendiliğinden alınması, bilerek bozulan sürümde önceki sürüme dönüş, `-Version` ile eski sürüme geçiş.

## Kalan işler

Bugünkü kapsam tamam. Aşağıdakilere istenmeden başlanmaz; sıra bağlayıcı değildir.

- Telefondan erişim (PWA ve Tailscale)
- Yayın takvimi
- İstatistikler
- Özel listeler
- Tema seçimi. Bugün portal bilgisayarın açık ya da koyu ayarını izler, portalın içinden seçilemez. Kapsam (yalnız açık ve koyu mu, renk seçenekleri de olacak mı) başlarken sorulur.
- Telefondan erişime bağlı olanlar: yeni bölüm bildirimi, sunucuya taşıma, telefon uygulaması

Beklemede: toplu ekleme.
