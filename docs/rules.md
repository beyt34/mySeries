# Davranış kuralları

Ekranların ve günlük güncellemenin uyduğu kurallar. Hesaplar `packages/core/src/rules.ts` dosyasında, her birinin testi yanındaki `rules.test.ts` dosyasındadır.

## Bölümler

- "Bugün", Türkiye saatine göre bugündür.
- Yayın tarihi bugün ya da daha eski olan bölüm **yayınlanmış** sayılır. Tarihi bilinmeyen bölüm, dizi bittiyse ya da ondan sonraki bir bölüm yayınlandıysa yayınlanmış sayılır; özel bölümde yalnız dizinin bitmiş olmasına bakılır.
- Özel bölümler (TMDB'de sezon 0) tek tek işaretlenebilir; ilerlemeye, sıradaki bölüme ve Yeni çıkanlar'a girmez.
- Dizinin süresi, bölümlerinin bilinen sürelerinin ortancasıdır; uzun bir final bunu değiştirmez.
- **Toplam süre**, "Bölümler" başlığında dizi için, sezon satırında o sezon için yazar. Yayınlanmış bölümleri sayar, yayınlanacak olanlar girmez; başlıktaki süreye özel bölümler de girmez. Süresi bilinmeyen bölüm dizinin olağan bölüm süresiyle sayılır ve sonuç "yaklaşık" yazılır. Süresi eksik özel bölüm varsa o satırda süre yazılmaz.
- **Sıradaki bölüm**, en ileri izlenen bölümden sonraki ilk yayınlanmış bölümdür. İleride izlenecek bölüm kalmadıysa atlanmış ilk bölüm, o da yoksa tarihi belli olan gelecek bölüm gösterilir.
- Dizi ortadan izlenmeye başlanmış olabilir. İzlenen ilk bölümün sezonundan önceki sezonlar atlanmış sayılmaz: sıradaki bölüm olarak önerilmez, dizinin "Bitti" olmasını engellemez ve "Bitti" altındaki izlenmemiş bölüm sayısına girmez. İlerlemede ("20 / 200") sayılırlar; **Hepsini izledim** onları da işaretler; dizi "Bitti" iken bu düğme gösterilmez, eski sezonlar kutularından işaretlenir.

## Arama

- Diziler TMDB'de Türkçe, özgün ve diğer bilinen adlarıyla aranır. Kelimeyi yarım yazmak yeterlidir.
- TMDB, içinde "ı", "ş", "é" gibi harf olan kelimeyi yalnız tam yazılınca bulur ("altıya" gelir, "altı" gelmez); sade yazılışı ("alti") yarımken de bulur. Bu yüzden böyle bir arama iki yazılışla birlikte yapılır.
- Yazıldığı gibi eşleşen diziler başta, sade yazılışla bulunanlar arkalarında durur. Yalnız sade yazılış aransaydı ilgisiz diziler öne geçerdi ("sır" yazınca "Sir" dizileri gibi).
- Yazılan ad gelen sonuçların hiçbirinde geçmiyorsa yanlış yazılmış olabilir; altta **Adı benzeyen diziler** çıkar, en çok altı tane ve en yakını başta. Kelime başına 4-7 harfte bir, daha uzununda iki harf hatasına izin verilir; daha kısa kelime doğru yazılmış olmalıdır. Beş ve daha çok harfli kelime yarım da yazılmış olabilir. Boşluğu unutulan ad da bulunur ("breakingbad").
- Benzer adlar için TMDB'de kelimeler ve başlarındaki 3-4 harf aranır; bu yüzden ilk harfleri yanlış yazılan dizi yalnız kütüphanedeyse bulunur.
- Yazılan adla hiç dizi bulunamazsa ya da sonuçlar bir sayfaya sığıyor ve hiçbiri tam yazılan adda değilse arama, adın İngilizcesiyle yinelenir ("hukuk düzen" için "law order", "hukuk" için "law"). Yazılan adla bulunanlar üstte kalır, İngilizcesiyle bulunanlar altta ayrı durur ve hangi adla arandığı üstlerinde yazar. Kullanıcının verdiği adla dizi bulunduysa yinelenmez. Çeviriyi Chrome bu bilgisayarda yapar; çeviremeyen ya da 3 saniyede yanıt vermeyen tarayıcıda arama yinelenmez.

## Dizinin adı

- Kütüphanedeki diziye, dizi sayfasındaki **Portalda görünen ad** kutusundan başka ad verilebilir. O ad portalın her yerinde görünür; günlük güncelleme değiştirmez. Kutu boşaltılınca ya da TMDB'deki ad yazılınca TMDB'deki ada dönülür.
- Verilen adla arama yapılınca dizi sonuçların başında çıkar. TMDB'deki adlarıyla da bulunmaya devam eder.

## Platformdaki bölüm numarası

- Bazı platformlar iki parçalık ilk bölümü iki bölüm sayar; TMDB tek bölüm sayıyorsa 1. sezonda numaralar bir kayar. Dizi sayfasındaki **Platformda ilk bölüm iki parça** kutusu işaretlenince platformdaki numara da yazılır: 1. bölümde "1. ve 2. bölüm", sonrakilerde bir fazlası.
- Numara; bölüm listesinde, sıradaki bölümün yazdığı yerlerde ve **Sezon seç** penceresinde görünür. Diğer sezonlar ve özel bölümler etkilenmez.
- Bölüm sayıları, ilerleme ve bildirimler portalın kendi numarasıyla kalır. İki parçalık ilk bölüm tek kutudur; ikisi de izlenince işaretlenir.

## Oyuncular

- **Başrol**, dizide en çok oynayanın en az yarısı kadar bölümde görünenlerin jenerik sırasındaki ilk altısıdır. Konuk oyuncu başrol sayılmaz; TMDB'de yalnız konuklar yazılıysa onlardan seçilir.
- Diğer oyuncular, oynadıkları bölüm sayısına göre dizilir. Dizi başına en çok 40 oyuncu saklanır.
- Oyuncu sayfasında diziler yeniden eskiye sıralanır. Bir iki bölümünde oynadıkları ayrı başlıktadır; son 60 günde başlayan dizi, bölüm sayısı henüz az olduğu için buna girmez.
- Sohbet ve haber programları ile oyuncunun kendisi olarak çıktığı yapımlar gösterilmez.
- Yaş bugüne göre hesaplanır; ölen oyuncuda ölüm günündeki yaş yazılır. TMDB'de olmayan bilginin satırı çizilmez.
- Türkçe biyografi yoksa İngilizcesi alınır ve sayfa açılınca Türkçeye çevrilir ("Otomatik çeviri" başlığı). Uzun biyografinin yalnız başı görünür, kalanı **Devamını oku** ile açılır.
- Oyuncu sayfası her açılışta TMDB'den okunur, saklanmaz.

## Otomatik çeviri

- Türkçesi olmayan bölüm konusu ve oyuncu biyografisi Türkçeye çevrilir ve altına "Otomatik çeviri" yazılır; İngilizcesi aynı yerden açılır. Dizi adları ve dizi özetleri çevrilmez.
- Türkçesi olmayan bölüm adı da çevrilir; çeviri kısa adlarda yanılabildiği için İngilizcesi yanında yazar. Çevrilemeyen ad uyarısız İngilizce kalır.
- Çeviriyi Chrome'un yerleşik çevirisi bu bilgisayarda yapar: sonuç saklanmaz, metin dışarı gönderilmez. Bu özelliği olmayan tarayıcıda metin İngilizce kalır.
- Çeviri yapılamazsa İngilizcesi durur ve **Yeniden dene** çıkar. Chrome, silinmiş dil paketini yalnız bir tıklamadan sonra yeniden indirir; bu düğme onu da sağlar.

## Bölüm adları, konuları ve resimler

- Bölümün konusu kapalı durur; **Konusu**'na basınca sahne fotoğrafıyla birlikte açılır. İzlenmemiş bölümün konusu kendiliğinden görünmez. Fotoğrafa basınca büyüğü açılır; öteki bölümlerin fotoğrafı sürpriz bozabileceği için pencereden onlara geçilmez.
- Türkçe adı ya da konusu olmayan bölümde İngilizcesi gösterilir. Konu iki dilde de yoksa düğme çıkmaz; ad iki dilde de yoksa ("3. Bölüm", "Episode 3" gibi yalnız kendi numarası ad sayılmaz) bölüm numarasıyla yazılır.
- TMDB'nin Türkçe kaydına İngilizcesi yazılmış ad ve konu İngilizce sayılır. Bunun için yabancı dizinin bölümleri iki dilde de çekilip karşılaştırılır; harf büyüklüğü ve noktalama farkı sayılmaz. Türkçe çekilen dizide bakılmaz.
- İngilizce konu, **Konusu**'na basınca çevrilir.
- TMDB'ye sonradan girilen Türkçe ad ve konu, bölüm listesi yeniden çekilince gelir ("Günlük güncelleme" başlığındaki süreler).
- Dizi başına en çok 24 resim saklanır: önce yazısız olanlar, sonra üstünde Türkçe yazı bulunanlar.
- Dizide ilk altı resim, oyuncuda ilk sekiz fotoğraf sayfada durur; basınca hepsi ekrana sığan en büyük boyda açılıp gezilir. Büyük resim TMDB'deki özgün boyutuyla gelir; inene kadar yerinde küçüğü durur. Tek resim varsa galeri çizilmez, çünkü o resim sayfanın başındadır.
- Dizi sayfasının başındaki afiş ve geniş kapak resmi de basınca aynı pencerede, tek başına büyük açılır.

## Eklenen platformlar

- Kütüphanedeki diziye, TMDB'nin göstermediği platform eklenebilir. TMDB'nin Türkiye listesinden seçilir ya da adı yazılır; yazılan ad listedekiyle aynıysa (büyük küçük harf ve Türkçe harf farkı sayılmaz) listedeki kullanılır.
- Adı yazılan platform listeye girer, sonraki dizilerde seçilebilir ve silinmez.
- Kaydedince yalnız pencerede değiştirilen platformlar yazılır; o sırada başka sekmede eklenen kalır.
- Eklenen platform, TMDB'nin verdiklerinden önce ve bağlantısız gösterilir; kütüphanedeki platform filtresine de girer. Aynı platformu TMDB de vermeye başlarsa yalnız TMDB'nin kaydı görünür.

## İzlendi işareti

- Toplu işaretler (hepsi, sezon, buraya kadar) yalnız yayınlanmış bölümleri kapsar ve zaten izlenmiş bölüme ikinci kayıt açmaz.
- **Buraya kadar izledim**, bu bölümden önce izlenen varsa ilk izlenenin sezonundan başlar; dizi ortadan izlenmeye başlandıysa eski sezonlar işaretlenmez. Önce izlenen yoksa ve bölüm sonraki sezonlardaysa hangi sezondan başlandığı sorulur. **Sezon seç** penceresinde yarıda kalınan sezon seçilince kendiliğinden işaretlenen sezonlar da ilk izlenen sezondan başlar.
- **Tekrar izledim**, tek bölüm için yeni bir izleme kaydı açar.
- Ana sayfadaki **İzledim** ve dizi sayfasındaki **Bugün izledim** bugünün tarihini yazar. Diğer işaretler seçili izleme tarihini yazar; seçim başta "bilinmiyor"dur ve sekme kapanana kadar bütün sayfalarda geçerlidir.
- İzleme tarihi bilindiği kadar tutulur: gün, ay, yıl ya da bilinmiyor. Tarih bugünse kaydın kaynağı `live`, değilse `backfill` olur.
- Bir bölümün son izlenme tarihi, girilenlerin en yenisidir. Son girilen kaydın tarihi bilinmiyorsa son izlenme tarihi de bilinmiyor sayılır.
- Çift tıklama ve basılı tutulan tuş tek basış sayılır. Resim penceresindeki **Önceki** ve **Sonraki** bunun dışındadır; art arda basılabilir.

## Geri alma

- İşaretler, durum, eklenen platform, platformdaki bölüm numarası ayarı ve kütüphane değişiklikleri bildirimdeki **Geri al** ya da Ctrl+Z ile geri alınır. Ctrl+Z, bildirimi ekranda duran son işlemden başlar; bir pencere açıkken ya da son işlemin yanıtı beklenirken çalışmaz. Not, dizi adı, arama ve platform adı kutusunun içindeyken yazılan metni geri alır.
- Bildirim 8 saniye durur. Kayıt silen işlemin bildirimi 30 saniye durur; o ekrandayken aynı dizinin diğer bildirimleri de 30 saniyeye uzar ve her yeni işlem süreyi baştan başlatır.
- Ekranda en çok üç bildirim olur; yer açmak için önce kısa süreli olanların en eskisi kalkar. Fare bildirimlerin üzerindeyken hiçbiri kalkmaz.
- Bir işlem geri alınınca aynı dizide sonradan yapılanlar korunur. Hepsi geri alınınca, sırası ne olursa olsun, dizi ilk durumuna döner. Geri alınan işaretin bölümü, sonraki toplu işaret onu zaten izlenmiş diye atlamış olsa da işaretsiz kalır.
- Kayıt silen işlemler (işaret kaldırma, kütüphaneden çıkarma) sondan başa doğru geri alınır. Puan, not, dizinin adı, platform ve platformdaki bölüm numarası ayarı bu sıraya girmez.
- Geri alma bilgisi portal açık kaldıkça bellekte durur (son 100 işlem).

## Dizinin durumu

| Olay | Yeni durum |
| --- | --- |
| Bölüm işaretlendi, izlenecek ya da tarihi belli bölüm kaldı | İzleniyor |
| Bölüm işaretlendi, izlenecek bölüm kalmadı | Bitti |
| Yalnız özel bölümler işaretli | İzleniyor |
| Ara verilen dizide bölüm işaretlendi | Yukarıdaki üç satır geçerlidir; dizi yeniden izleniyor ya da bitti olur |
| Son işaret kaldırıldı | İzlenecek |
| Bitti durumundayken bir işaret kaldırıldı (özel bölüm dışında) | İzleniyor; geriye izlenecek bölüm kalmadıysa (izlenen ilk sezonun bütün işaretleri kaldırıldıysa) Bitti |
| Bitti durumundaki diziye, izlemeye başlanan ya da sonraki bir sezonda yeni bölüm geldi | İzleniyor |

Durum elle de değiştirilebilir. Bırakılan dizinin durumunu işaret kaldırmak ve günlük güncelleme değiştirmez. "Ara verdim" durumu yalnız elle verilir; uzun süre izlenmeyen dizi kendiliğinden bu duruma geçmez.

## Ana sayfadaki listeler

| Liste | Hangi diziler |
| --- | --- |
| Şu an izlediklerim | İzleniyor durumunda, izlenecek bölümü olanlar |
| Ara verdiklerim | Ara verdim durumunda, izlenecek bölümü olanlar |
| Henüz başlamadıklarım | İzlenecek durumundakilerin hepsi |
| Yeni bölümü beklenenler | İzleniyor ya da Ara verdim durumunda, yayınlanmış bütün bölümleri izlenmiş olanlar |

- Biten ve bırakılan diziler ana sayfada durmaz.
- Ana sayfadaki bütün liste başlıkları aynı boydadır; öncelik boyla değil sırayla gösterilir.
- Karttaki **Ara ver**, **İzlemeye devam et**, **İzlemeye başla** ve **Bıraktım** dizinin durumunu değiştirir; dizi hemen yeni listesine geçer. Hiç izlenmemiş dizi "Şu an izlediklerim"deyken **Ara ver** yerine **Sonra izleyeceğim** görünür ve dizi "Henüz başlamadıklarım"a döner.
- **İzledim** ile işaretlenen dizi, sayfadan ayrılana kadar listesinde ve sırasında kalır; yoksa imlecin altına başka dizinin düğmesi gelirdi. Alttaki listelerden işaretlenen dizi **Yukarı taşı** ile hemen, basılmazsa sayfa yeniden açılınca "Şu an izlediklerim"e geçer.

## Yeni çıkanlar

- Önceki güncellemede yayınlanmamış olup şimdi yayınlanmış ve izlenmemiş bölümler girer. Dizi kütüphaneye eklendiğinde zaten yayında olan bölümler yeni sayılmaz; TMDB'ye sonradan girilen bölüm, eklenme gününden en çok 7 gün önce yayınlandıysa sayılır.
- Yeni başlayan sezon tek kayıttır ("3. sezon geldi"); süren sezonda her bölüm ayrı sayılır ("2 yeni bölüm"). Kartta yeni sezonun ilk bölümünün, süren sezonda en son çıkan bölümün tarihi yazar.
- Yayını ertelenen bölümün kaydı listeden kalkar, yeni tarihinde yeniden bildirilir.
- Bölüm izlenince, **Gördüm** düğmesine basılınca ya da dizinin sayfası açılınca görülmüş sayılır.

## Günlük güncelleme

- Devam eden diziler ve takviminde yayınlanacak bölümü kalan diziler her gün, bitmiş ya da iptal edilmiş diziler haftada bir yoklanır. Bırakılan dizinin bilgisi 50 günde bir yenilenir; yeni bölümü bildirilmez.
- Platform bilgisi, izlenecek, izleniyor ve ara verdim durumundaki bütün diziler için her gün yenilenir.
- Oyuncular, dizinin bilgisiyle birlikte yenilenir. Oyuncuları hiç çekilmemiş dizi, durumu ne olursa olsun ilk güncellemede yenilenir.
- Eklenebilecek platformların listesi haftada bir yenilenir. TMDB'nin listesinden kalkan platform silinir; bir diziye eklenmişse kalır.
- Bölüm listesi, değişen sezon için yeniden çekilir. Son 14 günde ya da ileri tarihte bölümü olan sezon ile süren dizide tarihi belirsiz bölümü olan son sezon her yoklamada çekilir. 120 günden eski liste her durumda yenilenir.
- TMDB koşulları verinin 6 aydan uzun saklanmasına izin vermiyor; 50 ve 120 günlük süreler birlikte bu sınırın altında kalır.
- TMDB'den kalkan bölüm silinir; izlenmişse kaydıyla birlikte kalır.
- Bir dizideki hata diğerlerini durdurmaz. Anahtar geçersizse ya da üst üste üç dizide TMDB'ye ulaşılamazsa kalanlar denenmez.

## Yedek

- Her gün 20.00'de bir yedek alınır. Portal beş dakikada bir, son 20.00'den beri günlük yedek alınıp alınmadığına bakar; bilgisayar o saatte kapalıysa yedek açılınca alınır ve o akşam 20.00'de yenilenir.
- Günde tek günlük yedek tutulur; yeni yedek, aynı gün alınmış olanın yerine geçer. Kayıt değişikliği ve günlük güncelleme yedek almaz.
- Her publish'ten hemen önce adında saat de olan ayrı bir yedek alınır; günlük yedeğin yerini tutmaz.
- Son 30 günün yedekleri ve daha eskilerde her ayın ilk günlük yedeği saklanır. Publish öncesi yedekler 30 günden sonra silinir.
- Eski yedekler yalnız yeni yedek alındıktan sonra silinir. Adı `myseries-backup-<tarih>.db` ya da `myseries-backup-<tarih>-<saat>.db` kalıbına uymayan dosya hiçbir zaman silinmez.
- Yedek alınamazsa portal çalışmayı sürdürür, hata log'a yazılır ve beş dakika sonra yeniden denenir.

## Kütüphanede olmayan diziler

- Dizinin bilgisi, sayfası açıldıkça günde en çok bir kez yenilenir; TMDB'ye ulaşılamazsa eldeki bilgi gösterilir. Kütüphaneden çıkarılan dizi, geri alınabilsin diye ilk 24 saatte yenilenmez; yeniden eklenirken de eldeki bilgi kullanılır. O bilgide olmayan bölüm, sonraki güncellemede TMDB'ye sonradan girilmiş sayılır.
- Sayfası açılmış ama eklenmemiş diziler ve kütüphaneden çıkarılan diziler bir hafta sonra silinir.
