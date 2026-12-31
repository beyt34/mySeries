// Örnek veri: kurgusal diziler ve kütüphanedeki halleri. Bütün tarihler bugüne göre hesaplanır; böylece
// portal hangi gün açılırsa açılsın süren sezonlar sürüyor, yeni bölümler yeni görünür.
import { addDays, type UpdateLibraryInput, type WatchDate } from '@myseries/core';
import {
  episodesFrom,
  type FakeCastMember,
  type FakePerson,
  type FakeProvider,
  type FakeSeason,
  type FakeShow,
} from '@myseries/core/testing';
import { backdropSvg, logoSvg, portraitSvg, posterSvg, SHOT_COUNT, shotSvg, type SceneName } from './artwork.ts';

/**
 * Kütüphane bu kadar gün öncesinin verisiyle kurulur. O günden sonra yayınlanan bölümler "Yeni çıkanlar"a düşer;
 * izleme tarihleri o günden yeni olamaz.
 */
export const SEED_DAYS_AGO = 8;

/** Önce izlenen bölümler işaretlenir, sonra durum, puan ve not yazılır. Boşsa dizi izleneceklere eklenir. */
interface DemoSeed extends UpdateLibraryInput {
  /** Dizinin başından bu bölüme kadar; önceki satırın kapsadığı bölümler kendi tarihinde kalır. */
  watched?: { season: number; episode: number; date: WatchDate }[];
}

export type DemoShow = FakeShow & {
  /** Yoksa dizinin görselleri ve IMDb kaydı da yoktur. */
  scene?: SceneName;
  /** Yoksa dizi kütüphanede değildir, yalnız aramada çıkar. */
  seed?: DemoSeed;
};

interface Platform extends FakeProvider {
  logoPath: string;
  mark: string;
  color: string;
}

const platform = (id: number, name: string, mark: string, color: string): Platform => ({
  id,
  name,
  mark,
  color,
  logoPath: `/logo-${id}.svg`,
});
const flow = platform(901, 'Akış+', 'A+', '#0f6b5c');
const curtain = platform(902, 'Perde', 'P', '#a3222f');
const showcase = platform(903, 'Vitrin', 'V', '#1f3a68');
const flowerpot = platform(904, 'Saksı TV', 'S', '#b84a14');
const nineEight = platform(905, 'Dokuz Sekiz', '9/8', '#2f2a26');

const ACTORS = [
  'Selin Karadere', 'Onat Bilgiç', 'Mualla Tunar', 'Kerem Asrak',
  'Deniz Ulukaya', 'İlber Sönmezay', 'Ferhan Çeliktuğ', 'Yekta Ormanlı',
] as const;
type Actor = (typeof ACTORS)[number];

/** Oyuncu fotoğraflarının zemin ve çizim renkleri. */
const PORTRAITS = [
  ['#c8d5cf', '#1f3a36'], ['#1f3a36', '#e2542d'], ['#e2a72e', '#2a2018'],
  ['#2a2018', '#f4e6c8'], ['#b5412a', '#f7ecd8'], ['#7db9bf', '#23333a'],
  ['#f1d6a2', '#12464a'], ['#3a1d4d', '#ffd447'], ['#e58fa0', '#2a1718'],
] as const;
const portraitPath = (index: number) => `/portrait-${index}.svg`;

/** Burada olmayan oyuncunun bilgisi kaynakta eksiktir. */
const ABOUT: Partial<Record<Actor, FakePerson>> = {
  'Selin Karadere': {
    birthday: '1984-10-17',
    birthplace: 'Ayvalık, Balıkesir, Türkiye',
    biography:
      'Ayvalık’ta bir balıkçı ailesinin en küçük çocuğu olarak doğdu. Lisede okulun tiyatro koluna, yağmurlu günlerde ' +
      'salon sıcak olduğu için katıldığını anlatır. Üniversitede gemi inşaatı okurken amatör bir toplulukla turneye ' +
      'çıktı ve bir daha tersaneye dönmedi.\n\n' +
      'İlk televizyon rolünü iki bölümlük bir konuk oyunculukla aldı. Asıl çıkışını Çığ Nöbeti’ndeki telsizci Ayça ile ' +
      'yaptı; rolün büyük bölümünü bir kulaklığın başında, tek başına oynadı.\n\n' +
      '23.40 Vapuru’ndaki Kaptan Feride için kaptanlık ehliyeti aldı. Boş zamanlarında eski deniz fenerlerinin ' +
      'fotoğrafını çekiyor.',
    photoPaths: PORTRAITS.map((_, i) => portraitPath(i)),
  },
  'Onat Bilgiç': {
    birthday: '1951-03-02',
    deathday: '2025-06-14',
    birthplace: 'Rize, Türkiye',
    biography: 'Kırk yıl şehir tiyatrolarında çalıştıktan sonra televizyona geçti. En çok suskun karakterleriyle sevildi.',
  },
  'Kerem Asrak': {
    birthday: '1990-01-08',
    englishBiography:
      'Kerem Asrak grew up above a watch repair shop in Eskişehir and learned to read from the backs of clock catalogues. ' +
      'He joined a travelling puppet theatre at sixteen, where he played every role that was too tall for the puppets.\n\n' +
      'He is best known for playing patient men in a hurry. Between shoots he restores railway clocks, and claims that ' +
      'none of them has ever been more than a minute late.',
  },
};

/** Bölüm sayısı verilmeyen oyuncu 20 bölümde oynamıştır. */
const cast = (...roles: [name: Actor, character: string, episodes?: number][]): FakeCastMember[] =>
  roles.map(([name, character, episodes = 20]) => {
    const about = ABOUT[name] ?? {};
    return { id: 701 + ACTORS.indexOf(name), name, character, episodes, about, photoPath: about.photoPaths?.[0] ?? null };
  });

const posterPath = (id: number) => `/poster-${id}.svg`;
const backdropPath = (id: number) => `/backdrop-${id}.svg`;
const shotPath = (id: number, shot: number) => `/shot-${id}-${shot}.svg`;
const SHOTS = Array.from({ length: SHOT_COUNT }, (_, shot) => shot);

const WEEKDAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'];
const WEATHER = [
  'Sis', 'Lodos', 'Dolu', 'Kırağı', 'Açık', 'Sulusepken', 'Poyraz',
  'Çiy', 'Parçalı Bulutlu', 'Tipi', 'Ayaz', 'Sağanak', 'Gökkuşağı',
];
/** 5 gün ile 13 hava durumu 65 bölüm boyunca aynı adı vermez. */
const LOGBOOK_PAGES = Array.from({ length: 65 }, (_, i) => `${WEEKDAYS[i % 5]}, ${WEATHER[i % 13]}`);

interface SeasonOptions {
  /** Bölümler arasındaki gün; 0 ise sezonun tamamı aynı gün yayınlanır. */
  every?: number;
  runtime?: number;
  names?: string[];
  /** Türkçe adı olmayan bölümlerin İngilizce adları. */
  englishNames?: string[];
  plots?: string[];
  /** Türkçe konusu olmayan bölümlerin numarası ve İngilizce konusu. */
  englishPlots?: Record<number, string>;
}

export function demoShows(today: string): DemoShow[] {
  const ago = (days: number) => addDays(today, -days);
  const on = (daysAgo: number): WatchDate => ({ precision: 'day', value: ago(daysAgo) });
  const inMonth = (daysAgo: number): WatchDate => ({ precision: 'month', value: ago(daysAgo).slice(0, 7) });
  const inYear = (daysAgo: number): WatchDate => ({ precision: 'year', value: ago(daysAgo).slice(0, 4) });

  const season = (
    number: number,
    firstDay: string,
    count: number,
    { every = 7, runtime = 45, names = [], englishNames = [], plots = [], englishPlots = {} }: SeasonOptions = {},
  ): FakeSeason => ({
    number,
    episodes: episodesFrom(firstDay, count, every).map((episode, i) => ({
      ...episode,
      runtime,
      name: names[i],
      englishName: englishNames[i],
      overview: plots[i] ?? '',
      englishOverview: englishPlots[episode.number],
    })),
  });

  const shows: DemoShow[] = [
    {
      id: 101,
      name: '23.40 Vapuru',
      overview:
        'Günün son vapuruna her gece aynı altı yolcu biner. Bir gece iskeleye beş kişi iner; kaptan da seyir ' +
        'defterinde kendi el yazısıyla yazılmış, hatırlamadığı bir not bulur.',
      scene: 'ferry',
      rating: 8.3,
      votes: 12480,
      providers: { flatrate: [flow], buy: [showcase] },
      cast: cast(
        ['Selin Karadere', 'Kaptan Feride'],
        ['Onat Bilgiç', 'Çımacı Rıza'],
        ['Mualla Tunar', 'Altıncı yolcu'],
        ['Kerem Asrak', 'Doktor Haldun', 14],
        ['Deniz Ulukaya', 'Biletçi Sevda', 9],
        ['İlber Sönmezay', 'Makinist', 6],
        ['Ferhan Çeliktuğ', 'Balıkçı', 3],
        ['Yekta Ormanlı', 'Müfettiş', 1],
      ),
      seasons: [
        season(1, ago(400), 10, {
          names: [
            'Son Sefer', 'Altıncı Yolcu', 'Can Simidi', 'Sis Düdüğü', 'Karşı Kıyı',
            'Boş İskele', 'Çımacı', 'Rota Dışı', 'Kaptanın El Yazısı', 'İnmeyenler',
          ],
          plots: [
            'Feride, son seferde altı yolcu alır, karşı kıyıda beş yolcu indirir. Seyir defterinde kendi yazısıyla bir not vardır.',
            'Kayıp yolcunun oturduğu sırada bir kasket bulunur. Rıza, kasketin sahibini yıllardır tanıdığını söyler.',
            'Can simitlerinden birinin üstünde başka bir geminin adı yazılıdır.',
            'Sis yüzünden motor durur. Kıyıdan gelen düdük sesine, vapurdan biri cevap verir.',
            'Feride ilk kez yolcu olarak biner ve karşı kıyıda kimsenin onu beklemediğini görür.',
          ],
        }),
        // Yayını sürüyor: izlenmeyi bekleyen iki bölümün üstüne üç gün önce bir bölüm daha geldi.
        season(2, ago(45), 10, {
          names: [
            'Sabah Vapuru', 'Kayıp Kasket', 'Akıntı', 'Üst Güverte',
            'Makine Dairesi', 'Demir Al', 'Köprü Altı',
          ],
          plots: [
            'Tarife değişir, son vapur ilk vapur olur. Aynı altı yolcu bu kez sabaha karşı iskelededir.',
            'Müfettiş, kayıp eşya bürosundan gelen kasketi kaptan köşküne bırakır.',
            'Akıntı vapuru haritada olmayan bir iskeleye sürükler.',
            'Üst güvertedeki yolcu, deftere yazılacak bir sonraki notu önceden bilir.',
            'Makinist, kapalı duran bölmenin içeriden kilitlendiğini fark eder.',
            'Feride demir almayı reddeder; vapur yine de tam saatinde hareket eder.',
          ],
          englishPlots: { 7: 'Under the bridge, the passengers find the ferry that sank forty years ago. Its lights are still on.' },
        }),
      ],
      seed: {
        watched: [
          { season: 1, episode: 10, date: inMonth(300) },
          { season: 2, episode: 4, date: on(9) },
        ],
      },
    },
    {
      id: 102,
      name: 'Aidat Meselesi',
      status: 'Ended',
      overview:
        'Kırk yıllık apartmanın yöneticisi, aidat borçları için çağırdığı toplantının ortasında kaybolur. ' +
        'Karar defterinin son sayfasında on altı dairenin de imzası vardır.',
      scene: 'windows',
      rating: 7.6,
      votes: 3140,
      providers: { flatrate: [curtain], ads: [flowerpot] },
      seasons: [
        season(1, ago(40), 6, {
          every: 0,
          runtime: 38,
          names: ['Gündem', 'Asansör', 'Çatı Katı', 'Vekâlet', 'Karar Defteri', 'Karar Yeter Sayısı'],
        }),
      ],
      seed: { watched: [{ season: 1, episode: 2, date: on(11) }] },
    },
    {
      id: 103,
      name: 'Buluntu Dairesi',
      overview:
        'Belediyenin kayıp eşya bürosunda çalışan Nermin, sahibi aranmayan eşyaların peşine düşer. ' +
        'Rafa kaldırdığı her buluntu, kapanmış bir dosyayı yeniden açar.',
      scene: 'umbrella',
      rating: 7.9,
      votes: 8620,
      providers: { flatrate: [nineEight, flow] },
      cast: cast(
        ['Mualla Tunar', 'Nermin'],
        ['Yekta Ormanlı', 'Şef Cavit'],
        ['Selin Karadere', 'Kayıp yolcu', 1],
      ),
      seasons: [
        season(1, ago(250), 24, {
          runtime: 43,
          names: [
            'Kırmızı Şemsiye', 'Tek Eldiven', 'Keman Kutusu', 'Bozuk Saat', 'Islak Zarf', 'Takma Diş',
            'Boş Bavul', 'Satranç Atı', 'Yabancı Anahtar', 'Çocuk Ayakkabısı', 'Yarım Roman',
            'Kırık Baston', 'Gelin Teli', 'Kuş Kafesi', 'Pirinç Düğme', 'Radyo Lambası',
          ],
        }),
      ],
      seed: {
        watched: [
          { season: 1, episode: 12, date: inMonth(40) },
          { season: 1, episode: 13, date: on(12) },
        ],
      },
    },
    {
      id: 104,
      name: 'Sessiz Yörünge',
      overview:
        "Boşaltılan istasyonda tek başına kalan bakım görevlisi, Dünya'dan gelen günlük mesajların altı aydır " +
        'kendi sesiyle okunduğunu fark eder.',
      scene: 'orbit',
      rating: 8.6,
      votes: 41250,
      providers: { flatrate: [flow] },
      cast: cast(
        ['Kerem Asrak', 'Bakım görevlisi Eren'],
        ['Deniz Ulukaya', 'Yer istasyonu (voice)'],
      ),
      seasons: [
        season(1, ago(800), 8, {
          every: 0,
          runtime: 51,
          names: [
            'Vardiya', 'Gecikme', 'Kendi Sesim', 'Kör Nokta',
            'Basınç', 'Yedek Parça', 'Karanlık Yüz', 'Cevap',
          ],
        }),
        season(2, ago(430), 8, {
          every: 0,
          runtime: 54,
          names: [
            'Uyanma Sırası', 'İkinci Mürettebat', 'Sürüklenme', 'Işık Hızı',
            'Enkaz', 'Hava Kilidi', "Dünya'ya Not", 'Dönüş Penceresi',
          ],
        }),
        // Kütüphane kurulduğu gün henüz yayınlanmamıştı; bitti olarak duran diziyi yeniden izleniyor yapar.
        season(3, ago(2), 8, {
          every: 0,
          runtime: 56,
          names: [
            'Yer Çekimi', 'Karantina', 'Eski Frekans', 'Üçüncü İstasyon',
            'Paslı Kapı', 'Çift Kayıt', 'Geri Sayım', 'Telsiz Sessizliği',
          ],
        }),
      ],
      seed: {
        watched: [
          { season: 1, episode: 8, date: inYear(700) },
          { season: 2, episode: 8, date: inMonth(400) },
        ],
        state: 'completed',
        myRating: 8,
      },
    },
    {
      id: 105,
      name: 'Tuz & Barut',
      overview:
        "1930'larda sınır köylerine gizlice tuz taşıyan iki kardeşin peşindeki kolcubaşı, çocukluk arkadaşlarıdır. " +
        'Dağ yolu her kış biraz daha daralır.',
      scene: 'fuse',
      rating: 8.1,
      votes: 9730,
      providers: { flatrate: [curtain], free: [flowerpot] },
      cast: cast(
        ['Onat Bilgiç', 'Yusuf'],
        ['Ferhan Çeliktuğ', 'İdris'],
        ['İlber Sönmezay', 'Kolcubaşı Salih'],
      ),
      seasons: [
        season(1, ago(400), 10, {
          runtime: 58,
          names: [
            'Kantar', 'Gece Yükü', 'Kolcular', 'Kar Geçidi', 'Mühür',
            'İki Katır', 'Tuz Ocağı', 'İhbar', 'Sözleşme', 'Barut',
          ],
        }),
        // Yayınlanan her bölümü izlenmişti; o günden beri iki bölüm çıktı, biri bugün.
        season(2, ago(35), 10, {
          runtime: 58,
          names: ['Dönenler', 'Yeni Kolcubaşı', 'Kaya Tuzu', 'Çürük Köprü', 'Fitil', 'Sınır Taşı'],
        }),
      ],
      seed: {
        watched: [
          { season: 1, episode: 10, date: inMonth(300) },
          { season: 2, episode: 4, date: on(10) },
        ],
        myRating: 9,
      },
    },
    {
      id: 106,
      name: 'Suflör',
      overview:
        'Kapanmak üzere olan bir şehir tiyatrosunda suflör, oyunculara metinde olmayan replikler fısıldamaya ' +
        'başlar. Seyirci her gece artar, oyuncu her gece azalır.',
      scene: 'stage',
      rating: 7.4,
      votes: 1265,
      providers: { flatrate: [curtain] },
      cast: cast(
        ['Mualla Tunar', 'Suflör'],
        ['Kerem Asrak', 'Başrol oyuncusu'],
      ),
      seasons: [
        // On dört günde bir yayınlanıyor; beşinci bölüm dört gün sonra.
        season(1, ago(52), 8, {
          every: 14,
          runtime: 62,
          names: ['Birinci Perde', 'Unutulan Replik', 'Kulis', 'Boş Koltuk', 'Antrakt'],
        }),
      ],
      seed: {
        watched: [
          { season: 1, episode: 3, date: inMonth(20) },
          { season: 1, episode: 4, date: on(9) },
        ],
        // Kaynakta görünmeyen, kullanıcının eklediği platform.
        myProviders: { newName: 'Şehir Tiyatrosu TV' },
      },
    },
    {
      // Kaynakta eksik kalmış dizi: poster, özet, puan ve platform yok, üçüncü sezonun tarihi belli değil.
      id: 107,
      name: 'Bant Cızırtısı',
      seasons: [
        season(1, ago(700), 6),
        season(2, ago(330), 6),
        {
          number: 3,
          episodes: [
            { number: 1, airDate: null },
            { number: 2, airDate: null },
          ],
        },
      ],
      seed: {
        watched: [{ season: 2, episode: 6, date: { precision: 'unknown' } }],
        state: 'watching',
        note: 'Bölüm sırası her kaynakta farklı, yayın tarihine göre izledim.',
      },
    },
    {
      id: 108,
      name: 'Rasat Defteri',
      status: 'Ended',
      overview:
        'Dağ başındaki meteoroloji istasyonunda iki rasatçı, her bölümde defterin bir sayfasını doldurur. ' +
        'Hava değişir, çay demlenir, kimse asıl söyleyeceğini söylemez.',
      scene: 'station',
      rating: 6.9,
      votes: 2310,
      providers: { ads: [flowerpot] },
      seasons: [season(1, ago(300), 128, { every: 1, runtime: 24, names: LOGBOOK_PAGES })],
      seed: { watched: [{ season: 1, episode: 64, date: inMonth(30) }], state: 'paused' },
    },
    {
      id: 109,
      name: 'Harita Memuru',
      status: 'Ended',
      overview:
        'Kadastro memuru Sabri, hiçbir kayıtta görünmeyen bir köyü ölçmeye gönderilir. ' +
        'Vardığında köylüler onu adıyla karşılar.',
      scene: 'map',
      rating: 8,
      votes: 5480,
      providers: { flatrate: [curtain] },
      cast: cast(
        ['İlber Sönmezay', 'Sabri'],
        ['Selin Karadere', 'Muhtar'],
      ),
      seasons: [
        season(1, ago(520), 8, {
          runtime: 49,
          names: ['Pafta', 'Kayıp Parsel', 'Nirengi', 'Dere Yatağı', 'Muhtar', 'Ölçek', 'Sınır Davası', 'Lejant'],
        }),
      ],
      seed: {},
    },
    {
      id: 110,
      name: 'Turunç Zamanı',
      overview:
        'İki küs kız kardeş, babalarından kalan turunç bahçesini satmak için bir araya gelir. ' +
        'Ağaçlar o yıl beklenenden üç hafta erken çiçek açmıştır.',
      scene: 'citrus',
      rating: 7.1,
      votes: 1890,
      providers: { flatrate: [nineEight] },
      seasons: [season(1, ago(95), 6, { names: ['Erken Çiçek', 'Eski Kuyu', 'Kabuk', 'Aşı', 'Reçel', 'Hasat'] })],
      seed: { note: 'Ablam önerdi.' },
    },
    {
      id: 111,
      name: 'Kimsenin Uğramadığı Bir Sahil Kasabasında Geçen Olağanüstü Sıradan Yazın Eksiksiz Tutanağı',
      overview:
        'Nüfusu 212 olan kasabanın yeni zabıta memuru, can sıkıntısından gördüğü her şeyi tutanağa geçirir. ' +
        'Yaz ilerledikçe tutanaklar kasabanın en çok okunan yayını olur.',
      scene: 'beach',
      rating: 7.8,
      votes: 960,
      providers: { free: [flowerpot], ads: [flowerpot] },
      seasons: [
        season(1, ago(240), 10, {
          runtime: 31,
          names: [
            'Tutanak 1: Sahipsiz Havlu', 'Tutanak 2: Martı Şikâyeti', 'Tutanak 3: Dondurma Kuyruğu',
            'Tutanak 4: Rüzgârın Yönü', 'Tutanak 5: Gürültü Yapmayan Gençler',
          ],
        }),
      ],
      seed: {},
    },
    {
      // Türkçe çevirisi olmayan dizide TMDB, Türkçe ad yerine özgün adı döndürür.
      id: 112,
      name: '夜行列車の時計屋',
      originalName: '夜行列車の時計屋',
      language: 'ja',
      englishName: 'The Night Train Watchmaker',
      status: 'Ended',
      overview:
        'Gece treninin son vagonunda küçük bir saatçi dükkânı vardır. Tamire bıraktığı saati geri alan her ' +
        'yolcuya, hayatında boşa geçmiş bir saat de iade edilir.',
      scene: 'train',
      rating: 8.7,
      votes: 23400,
      providers: { rent: [showcase], buy: [showcase] },
      seasons: [
        season(1, ago(980), 12, {
          runtime: 24,
          englishNames: [
            'The Last Carriage', 'A Borrowed Hour', 'The Broken Spring', 'Silent Platform', 'Second Hand', 'The Conductor',
            'Lost Luggage', 'Winding Down', 'The Wrong Time', 'Midnight Repair', 'One Minute Late', 'Terminus',
          ],
        }),
      ],
      seed: {},
    },
    {
      id: 113,
      name: 'Leylek Postası',
      status: 'Planned',
      overview:
        'Postanesi kapanan köyün mektuplarını leylekler taşımaya başlar. ' +
        'Tek sorun, göç zamanının yaklaşmasıdır.',
      scene: 'stork',
      seasons: [{ number: 1, episodes: [{ number: 1, airDate: null }] }],
      seed: {},
    },
    {
      id: 114,
      name: 'Çığ Nöbeti',
      status: 'Ended',
      overview:
        'Kapanan dağ yolunun iki ucundaki iki kurtarma ekibi, birbirinden habersiz aynı kayıp dağcıyı arar. ' +
        'Telsizde duydukları üçüncü ses ikisine de ait değildir.',
      scene: 'avalanche',
      rating: 9.1,
      votes: 36750,
      providers: { flatrate: [curtain], rent: [showcase], buy: [showcase] },
      cast: cast(
        ['Selin Karadere', 'Telsizci Ayça'],
        ['Onat Bilgiç', 'Kurtarma şefi'],
      ),
      seasons: [
        season(1, ago(2200), 8, {
          runtime: 52,
          names: [
            'Erken Kar', 'Telsiz', 'İki Işık', 'Çatlak',
            'Beyaz Gürültü', 'İp', 'Kırk Sekizinci Saat', 'Şafak',
          ],
        }),
        season(2, ago(1850), 8, { runtime: 55 }),
      ],
      seed: {
        watched: [{ season: 2, episode: 8, date: inYear(1000) }],
        myRating: 10,
        note: 'Son bölümü iki kez izledim. Kışın yeniden başlanır.',
      },
    },
    {
      id: 115,
      name: 'Tersane 62',
      status: 'Ended',
      overview:
        "1962'de sipariş edilen gemi bittiğinde armatör ortadan kaybolur. " +
        'İşçiler gemiyi denize kendileri indirmeye karar verir.',
      scene: 'shipyard',
      rating: 8.8,
      votes: 15820,
      providers: { flatrate: [nineEight] },
      seasons: [
        season(1, ago(1500), 5, {
          runtime: 67,
          names: ['Omurga', 'Perçin', 'Grev Çadırı', 'Kızak', 'Denize İniş'],
        }),
      ],
      seed: {
        watched: [{ season: 1, episode: 5, date: inYear(700) }],
        myRating: 9,
        note: 'Beş bölüm, bir hafta sonu yetiyor.',
      },
    },
    {
      id: 116,
      name: 'Sıfırıncı Kat',
      status: 'Canceled',
      overview:
        'Plazanın asansörü her gece yarısı, planlarda olmayan bir katta durur. ' +
        'Güvenlik görevlisi Cemal üçüncü gece inmeye karar verir.',
      scene: 'elevator',
      rating: 5.8,
      votes: 6470,
      providers: { flatrate: [flow] },
      seasons: [
        season(0, ago(1040), 3, {
          runtime: 14,
          names: ['Kamera Arkası', 'Güvenlik Kayıtları', 'Çekilmeyen Final'],
        }),
        season(1, ago(1100), 8, {
          names: [
            'Eksi Bir ile Bir Arası', 'Gece Vardiyası', 'Kapı Açılıyor', 'Işıksız Koridor',
            'Ziyaretçi Kartı', 'Yangın Merdiveni', 'Bakım Arası', 'Zemin',
          ],
        }),
        season(2, ago(750), 8),
      ],
      seed: {
        watched: [{ season: 2, episode: 2, date: inYear(600) }],
        state: 'dropped',
        myRating: 5,
        note: 'İkinci sezonda yönünü kaybetti.',
      },
    },
    {
      id: 117,
      name: 'Paralel Pazar',
      overview:
        'Mahalle pazarının en uçtaki tezgâhı her çarşamba başka bir evrene açılır. ' +
        'Peynirci Hacer Abla veresiye defterini iki evrende birden tutar.',
      scene: 'market',
      rating: 7.5,
      votes: 2075,
      providers: { flatrate: [flow] },
      cast: cast(
        ['Ferhan Çeliktuğ', 'Hacer Abla'],
        ['Selin Karadere', 'Öteki Hacer'],
      ),
      seasons: [
        season(1, ago(150), 8, {
          runtime: 34,
          names: [
            'Kare Domates', 'Öteki Hacer', 'Veresiye', 'Ters Terazi',
            'Çarşamba', 'Bozuk Para', 'İki Kere Pazarlık', 'Akşam Pazarı',
          ],
        }),
      ],
    },
    {
      id: 118,
      name: 'Kırk Beşlik',
      status: 'Ended',
      overview:
        "1974'te iflasın eşiğindeki plak şirketi, son parasını hiç sahneye çıkmamış bir santral memurunun " +
        'sesine yatırır.',
      scene: 'record',
      rating: 8.2,
      votes: 7340,
      providers: { flatrate: [nineEight], rent: [showcase] },
      seasons: [
        season(1, ago(1400), 8, {
          runtime: 53,
          names: ['A Yüzü', 'Deneme Kaydı', 'Santral', 'İğne', 'Gazino', 'Liste Başı', 'Cızırtı', 'B Yüzü'],
        }),
      ],
    },
    {
      id: 119,
      name: 'Ahtapotun Sekiz İşi',
      overview:
        'Deniz dibindeki kasabada sekiz kolunun her birini ayrı işe veren ahtapot, akşam eve hep aynı soruyla ' +
        'döner: Bugün en çok hangimiz yorulduk?',
      scene: 'octopus',
      rating: 6.7,
      votes: 412,
      providers: { free: [flowerpot] },
      seasons: [
        season(1, ago(60), 8, {
          every: 1,
          runtime: 11,
          names: ['Postacı', 'Kaptan', 'Bahçıvan', 'Şoför', 'Berber', 'Fırıncı', 'Terzi', 'Dalgıç'],
        }),
      ],
    },
    {
      id: 120,
      name: 'Ters Işık',
      status: 'Ended',
      overview:
        "1980'lerde olay yerlerini fotoğraflayan Leman, karanlık odada aynı yabancıyı her karenin kıyısında " +
        'görmeye başlar.',
      scene: 'aperture',
      rating: 7.7,
      votes: 4150,
      providers: { ads: [flowerpot], buy: [showcase] },
      cast: cast(
        ['Deniz Ulukaya', 'Leman'],
        ['Selin Karadere', 'Yabancı', 2],
      ),
      seasons: [
        season(1, ago(610), 8, {
          runtime: 47,
          names: [
            'Negatif', 'Karanlık Oda', 'Enstantane', 'Kırmızı Işık',
            'Kontakt Baskı', 'Yanık Kare', 'Fon Perdesi', 'Son Poz',
          ],
        }),
      ],
    },
  ];

  return shows.map((show) =>
    show.scene
      ? {
          ...show,
          // Başındaki sıfırlarla sekiz haneye çıkan numara hiçbir IMDb kaydına denk gelmez.
          imdbId: `tt00000${show.id}`,
          posterPath: posterPath(show.id),
          backdropPath: backdropPath(show.id),
          images: [backdropPath(show.id), ...SHOTS.map((shot) => shotPath(show.id, shot))].map((path) => ({ path })),
          seasons: show.seasons.map((season) => ({
            ...season,
            episodes: season.episodes.map((episode) => ({
              ...episode,
              stillPath: shotPath(show.id, episode.number % SHOT_COUNT),
            })),
          })),
        }
      : show,
  );
}

/** Dizilerin, oyuncuların ve platformların bütün görselleri: TMDB'deki gibi "/" ile başlayan yoldan SVG metnine. */
export function demoImages(shows: readonly DemoShow[]): Map<string, string> {
  const images = new Map<string, string>();
  for (const { logoPath, mark, color } of [flow, curtain, showcase, flowerpot, nineEight]) {
    images.set(logoPath, logoSvg(mark, color));
  }
  PORTRAITS.forEach(([ground, ink], i) => images.set(portraitPath(i), portraitSvg(ground, ink, (i % 3) - 1)));
  for (const { id, name, englishName, scene } of shows) {
    if (!scene) continue;
    const title = englishName?.toLocaleUpperCase('en') ?? name.toLocaleUpperCase('tr');
    images.set(posterPath(id), posterSvg(scene, title));
    images.set(backdropPath(id), backdropSvg(scene));
    for (const shot of SHOTS) images.set(shotPath(id, shot), shotSvg(scene, shot));
  }
  return images;
}
