// Portal günlerce açık kalabilir: gün değişince "bugün", "yarın" gibi yazılar ve yayınlanan bölümler yenilenir.
import { today } from './format';
import { queryClient } from './queries';
import { createStore } from './store';

const store = createStore(today());

function check(): void {
  if (today() === store.get()) return;
  store.set(today());
  void queryClient.invalidateQueries();
}
setInterval(check, 60_000);
document.addEventListener('visibilitychange', check);

/** Türkiye'de bugün; gün değişince onu kullanan bileşen yeniden çizilir. */
export const useToday = store.use;
