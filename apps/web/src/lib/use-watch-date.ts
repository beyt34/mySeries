// Seçilen izleme tarihi bütün sayfalarda ortaktır ve sekme kapanınca sıfırlanır; geçmişini yıl yıl
// ekleyen kişi tarihi her dizide yeniden seçmez.
import { createStore } from './store';
import { choiceText, parseChoice, type WatchDateChoice } from './watch-date';

const STORAGE_KEY = 'watch-date';
const store = createStore(parseChoice(sessionStorage.getItem(STORAGE_KEY)));

export const useWatchDate = store.use;

export function setWatchDate(choice: WatchDateChoice): void {
  sessionStorage.setItem(STORAGE_KEY, choiceText(choice));
  store.set(choice);
}
