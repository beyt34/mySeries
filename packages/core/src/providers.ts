// Diziye elle eklenebilen platformlar: TMDB'nin Türkiye listesi ve adını kullanıcının yazdıkları.
import { gt, inArray, max } from 'drizzle-orm';
import type { CatalogDeps } from './catalog.ts';
import type { UpdateLibraryInput } from './contract.ts';
import { daysBetween } from './dates.ts';
import type { Queryable } from './db.ts';
import { PortalError } from './errors.ts';
import { library, providers } from './schema.ts';

export type ProviderRow = typeof providers.$inferSelect;

const MAX_AGE_DAYS = 7;

/** TMDB listesinin son alındığı an; hiç alınmadıysa null. */
const listedAt = (db: Queryable) =>
  db
    .select({ at: max(providers.updatedAt) })
    .from(providers)
    .where(gt(providers.id, 0))
    .get()?.at ?? null;

/** Listeyi TMDB'den yeniler. TMDB'nin kaldırdığı platform, bir diziye eklenmemişse silinir; adı yazılanlar hep kalır. */
async function refreshProviders({ db, tmdb, now }: CatalogDeps): Promise<void> {
  const listed = await tmdb.tvProviders();
  // Boş liste TMDB aksaklığıdır; eldeki silinmez.
  if (!listed.length) return;
  const updatedAt = now().toISOString();
  db.transaction(
    (tx) => {
      for (const { id, ...values } of listed) {
        tx.insert(providers)
          .values({ id, ...values, updatedAt })
          .onConflictDoUpdate({ target: providers.id, set: { ...values, updatedAt } })
          .run();
      }
      const kept = new Set([
        ...listed.map((provider) => provider.id),
        ...tx.select({ ids: library.myProviders }).from(library).all().flatMap((row) => row.ids),
      ]);
      const unused = tx.select().from(providers).all().filter(({ id }) => id > 0 && !kept.has(id));
      tx.delete(providers).where(inArray(providers.id, unused.map(({ id }) => id))).run();
    },
    { behavior: 'immediate' },
  );
}

/** Günlük güncelleme için: liste hiç kullanılmadıysa ya da yeniyse istek atılmaz. */
export async function refreshOldProviders(deps: CatalogDeps): Promise<void> {
  const at = listedAt(deps.db);
  if (at && daysBetween(at, deps.now()) >= MAX_AGE_DAYS) await refreshProviders(deps);
}

/** Seçilebilecek platformlar. TMDB'ye ulaşılamazsa eldeki liste verilir. */
export async function loadProviders(deps: CatalogDeps): Promise<ProviderRow[]> {
  const at = listedAt(deps.db);
  if (!at || daysBetween(at, deps.now()) >= MAX_AGE_DAYS) {
    try {
      await refreshProviders(deps);
    } catch (error) {
      if (!at || !(error instanceof PortalError)) throw error;
    }
  }
  return deps.db.select().from(providers).all();
}

/** "NETFLIX" ile "Netflix", "TABİİ" ile "tabii", "TRT Çocuk" ile "TRT Cocuk" aynı ad sayılır. */
const plain = (name: string) =>
  name.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i');

/** Dizinin platformlarının değişiklikten sonraki numaraları. Listede olmayan ad, yeni platform olarak yazılır. */
export function changeProviders(
  db: Queryable,
  current: readonly number[],
  { add = [], remove = [], newName }: NonNullable<UpdateLibraryInput['myProviders']>,
  updatedAt: string,
): number[] {
  const known = db.select().from(providers).all();
  const chosen = new Set([...current.filter((id) => !remove.includes(id)), ...add]);
  if (add.some((id) => !known.some((provider) => provider.id === id))) {
    throw new PortalError('VALIDATION', 'Seçilen platform listede yok. Sayfayı yenileyip yeniden deneyin.');
  }
  const name = newName?.trim();
  if (name) {
    const same = known.find((provider) => plain(provider.name) === plain(name));
    const id = same?.id ?? Math.min(0, ...known.map((provider) => provider.id)) - 1;
    if (!same) db.insert(providers).values({ id, name, updatedAt }).run();
    chosen.add(id);
  }
  return [...chosen].toSorted((a, b) => a - b);
}
