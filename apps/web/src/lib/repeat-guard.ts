/**
 * Bundan sık iki basış çift tıklama sayılır. Windows 500 ms'ye kadar sayar; art arda bölüm işaretleyen bilinçli
 * basışlar yutulmasın diye burada daha kısadır.
 */
const REPEAT_MS = 300;
/** Çift tıklarken imleç ya da parmak bu kadar piksel kayabilir. */
const REPEAT_DISTANCE = 16;

/**
 * Çift tıklamanın ikinci tıkını hiçbir düğmeye ulaşmadan durdurur. İlk tık işini bitirip imlecin altına başka bir
 * düğme getirmiş olabilir; ikincisi ona basardı. Basılı tutulan Enter da düğmeye bir kez basar.
 *
 * Art arda basılması olağan olan düğmeye data-repeatable verilir; aynı düğmeye yapılan sık basışlar geçer.
 */
export function ignoreRepeatedPresses(page: EventTarget): void {
  let last = { timeStamp: Number.NEGATIVE_INFINITY, clientX: 0, clientY: 0, repeatable: null as Element | null };
  let repeated = false;

  // Karar basışta verilir: etikete basınca tarayıcı, içindeki kutuya aynı noktada ikinci bir click gönderir.
  const press = (event: Event) => {
    const { timeStamp, clientX, clientY, target } = event as PointerEvent;
    const repeatable = (target as Element).closest('[data-repeatable]');
    const distance = Math.hypot(clientX - last.clientX, clientY - last.clientY);
    repeated =
      timeStamp - last.timeStamp < REPEAT_MS &&
      distance < REPEAT_DISTANCE &&
      (repeatable === null || repeatable !== last.repeatable);
    last = { timeStamp, clientX, clientY, repeatable };
  };
  const click = (event: Event) => {
    // Klavyeyle basılan düğmenin click olayında detail 0'dır; önünde pointerdown yoktur.
    if (!repeated || (event as MouseEvent).detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  };
  const keydown = (event: Event) => {
    const { repeat, key, target } = event as KeyboardEvent;
    if (repeat && key === 'Enter' && (target as Element).closest('button')) event.preventDefault();
  };
  page.addEventListener('pointerdown', press, { capture: true });
  page.addEventListener('click', click, { capture: true });
  page.addEventListener('keydown', keydown, { capture: true });
}
