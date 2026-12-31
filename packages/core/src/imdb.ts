// IMDb'nin kişisel kullanıma açık günlük puan dosyası. Dosyada bütün IMDb var; yalnız portaldaki
// dizilerin satırları okunup veritabanına yazılır.
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { chunksOf, type Db } from './db.ts';
import { createLimiter } from './limiter.ts';
import { imdbRatings, titles } from './schema.ts';

const RATINGS_URL = 'https://datasets.imdbws.com/title.ratings.tsv.gz';
const HEADER = 'tconst\taverageRating\tnumVotes';
const DOWNLOAD_TIMEOUT_MS = 120_000;
const MAX_FILE_AGE_MS = 20 * 60 * 60 * 1000;

export interface ImdbDeps {
  db: Db;
  dbDir: string;
  now: () => Date;
  fetch: typeof fetch;
  /** Portal kapanırken süren indirmeyi keser. */
  signal: AbortSignal;
}

const modifiedAt = (file: string) => stat(file).then((info) => info.mtimeMs, () => null);

async function download({ fetch: send, signal }: ImdbDeps, file: string): Promise<void> {
  const stop = AbortSignal.any([signal, AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)]);
  const response = await send(RATINGS_URL, { signal: stop }).catch((cause: unknown) => {
    throw new Error('IMDb sunucusuna bağlanılamadı.', { cause });
  });
  if (!response.ok || !response.body) throw new Error(`IMDb puan dosyası indirilemedi (HTTP ${response.status}).`);
  // Yarım kalan indirme eski dosyayı bozmasın diye önce geçici ada yazılır.
  const partial = `${file}.${process.pid}.part`;
  try {
    await pipeline(Readable.fromWeb(response.body), createWriteStream(partial));
    await rename(partial, file);
  } catch (error) {
    await rm(partial, { force: true });
    throw new Error('IMDb puan dosyası indirilemedi.', { cause: error });
  }
}

async function readRatings(file: string, wanted: ReadonlySet<string>) {
  const found: { imdbId: string; rating: number; votes: number }[] = [];
  let rest = '';
  let headerChecked = false;

  const readLine = (line: string) => {
    if (!headerChecked) {
      if (line.trimEnd() !== HEADER) throw new Error('IMDb puan dosyasının biçimi değişmiş; puanlar okunamadı.');
      headerChecked = true;
      return;
    }
    const imdbId = line.slice(0, line.indexOf('\t'));
    if (!wanted.has(imdbId)) return;
    const [, rating, votes] = line.split('\t');
    found.push({ imdbId, rating: Number(rating), votes: Number(votes) });
  };

  // pipeline, dosyanın açılamaması dahil bütün hataları buraya getirir; .pipe() ile süreç kapanırdı.
  await pipeline(createReadStream(file), createGunzip().setEncoding('utf8'), async (text: AsyncIterable<string>) => {
    for await (const chunk of text) {
      const lines = (rest + chunk).split('\n');
      rest = lines.pop() ?? '';
      lines.forEach(readLine);
    }
  });
  if (rest) readLine(rest);
  return found;
}

/** Yeni eklenen dizinin puanı aranırken günlük güncelleme de başlayabilir; aynı dosyayı sırayla kullanırlar. */
const oneAtATime = createLimiter(1);

/**
 * Portaldaki dizilerin IMDb puanlarını yazar ve yazılan puan sayısını döndürür.
 * onlyMissing, yeni eklenen dizinin puanını gün içinde elde olan dosyadan tamamlar.
 */
export const updateImdbRatings = (deps: ImdbDeps, options: { onlyMissing?: boolean } = {}): Promise<number> =>
  oneAtATime(() => writeRatings(deps, options));

async function writeRatings(deps: ImdbDeps, options: { onlyMissing?: boolean }): Promise<number> {
  const { db, dbDir, now } = deps;
  const wanted = new Set(
    db
      .select({ imdbId: titles.imdbId })
      .from(titles)
      .leftJoin(imdbRatings, eq(imdbRatings.imdbId, titles.imdbId))
      .where(and(isNotNull(titles.imdbId), options.onlyMissing ? isNull(imdbRatings.imdbId) : undefined))
      .all()
      .flatMap((row) => row.imdbId ?? []),
  );
  if (!wanted.size) return 0;

  const folder = join(dbDir, 'imdb');
  const file = join(folder, 'title.ratings.tsv.gz');
  await mkdir(folder, { recursive: true });
  const savedAt = await modifiedAt(file);
  const fresh = savedAt !== null && (options.onlyMissing || now().getTime() - savedAt < MAX_FILE_AGE_MS);
  if (!fresh) await download(deps, file);

  const found = await readRatings(file, wanted).catch(async (error: unknown) => {
    // Bozuk inen dosya gün boyu kullanılmasın; bir sonraki denemede yeniden indirilir.
    await rm(file, { force: true }).catch(() => {});
    throw error;
  });
  const updatedAt = now().toISOString();
  db.transaction((tx) => {
    for (const chunk of chunksOf(found)) {
      tx.insert(imdbRatings)
        .values(chunk.map((row) => ({ ...row, updatedAt })))
        .onConflictDoUpdate({
          target: imdbRatings.imdbId,
          set: { rating: sql`excluded.rating`, votes: sql`excluded.votes`, updatedAt },
        })
        .run();
    }
  });
  return found.length;
}
