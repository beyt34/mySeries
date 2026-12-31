// Ekranın altındaki kısa bildirimler.
import { createStore } from './store';

export interface ToastInput {
  text: string;
  tone?: 'error';
  /** Kaçırılırsa geri dönüşü olmayan işin bildirimi daha uzun durur. */
  lasting?: boolean | undefined;
  /** Düğmenin geri aldığı işlemin dizisi (TMDB numarası). Ctrl+Z yalnız böyle bildirimlere basar. */
  undoes?: number;
  action?: { label: string; run: () => void };
}
export interface Toast extends ToastInput {
  id: number;
}

const MAX_TOASTS = 3;
const store = createStore<readonly Toast[]>([]);
let lastId = 0;

export const useToasts = store.use;

export const notify = (toast: ToastInput) => store.set(withToast(store.get(), { ...toast, id: ++lastId }));

export const dismiss = (id: number) => store.set(store.get().filter((toast) => toast.id !== id));

/** Aynı metin yinelenirse eskisinin yerini alır; düğmesi olanlar ayrı işlere ait olduğu için kalır. */
export function withToast(shown: readonly Toast[], added: Toast): Toast[] {
  const others = shown.filter(({ text, action }) => action || text !== added.text);
  // Yer açmak için önce kısa süreli olanların en eskisi kalkar.
  if (others.length >= MAX_TOASTS) others.splice(Math.max(others.findIndex(({ lasting }) => !lasting), 0), 1);
  const toasts = [...others, added];

  // Kayıt silen işlem, aynı dizide sonradan yapılanlar geri alınmadan geri alınamaz. O yüzden dizinin bildirimleri
  // birlikte durur: hepsi uzar ve süreleri baştan işler.
  const ofTitle = (toast: Toast) => toast.undoes !== undefined && toast.undoes === added.undoes;
  if (!toasts.some((toast) => ofTitle(toast) && toast.lasting)) return toasts;
  return toasts.map((toast) => (ofTitle(toast) ? { ...toast, lasting: true } : toast));
}

/**
 * Ctrl+Z'nin basacağı bildirim: ekranda duranların en yenisi. Geri alınamayıp "Yeniden dene" diye bekleyenler
 * ötekilerden sonra, en uzun bekleyenden başlayarak denenir; yeniden reddedilen sona geçtiği için sıra hepsine gelir.
 */
export function undoTarget(toasts: readonly Toast[]): Toast | undefined {
  const undoable = toasts.filter(({ undoes }) => undoes !== undefined);
  return undoable.findLast(({ tone }) => tone !== 'error') ?? undoable[0];
}
