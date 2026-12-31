import type { ReactNode } from 'react';
import styles from './AboutPage.module.css';

const TMDB_LOGO =
  'https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg';

/** İngilizce cümleler ve TMDB logosu lisans şartıdır; değiştirilmez, çevrilmez. */
export function AboutPage() {
  return (
    <>
      <title>Hakkında · mySeries</title>
      <h1>Hakkında</h1>
      <p className={styles.intro}>
        mySeries kişisel bir dizi takip portalıdır: ne izlediğinizi, nerede kaldığınızı ve yeni bölüm çıkıp çıkmadığını
        gösterir. Yalnız bu bilgisayarda çalışır; kayıtlarınız bu bilgisayardan çıkmaz.
      </p>

      <h2 className={styles.heading}>Veri kaynakları</h2>
      <ul className={styles.sources}>
        <Source name={<img src={TMDB_LOGO} alt="TMDB" />} url="https://www.themoviedb.org">
          <p>
            Dizi, bölüm ve oyuncu bilgisi ile görseller TMDB'den gelir. Portal, TMDB'nin desteklediği ya da onayladığı
            bir ürün değildir.
          </p>
          <p lang="en">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        </Source>
        <Source name="IMDb" url="https://www.imdb.com">
          <p>Puanlar, IMDb'nin kişisel kullanıma açık günlük veri dosyasından gelir.</p>
          <p lang="en">Information courtesy of IMDb (https://www.imdb.com). Used with permission.</p>
        </Source>
        <Source name="JustWatch" url="https://www.justwatch.com">
          <p>"Nerede izlenir" bilgisi JustWatch'tan, TMDB aracılığıyla gelir.</p>
        </Source>
      </ul>
      <p className={styles.terms}>Bu izinler kişisel ve ticari olmayan kullanım içindir.</p>
    </>
  );
}

function Source({ name, url, children }: { name: ReactNode; url: string; children: ReactNode }) {
  return (
    <li>
      <h3>
        <a href={url} target="_blank" rel="noreferrer">
          {name}
        </a>
      </h3>
      <div>{children}</div>
    </li>
  );
}
