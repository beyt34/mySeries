import { useEffect, useId, useRef } from 'react';
import { isTextField } from '../lib/keyboard';
import { queryClient } from '../lib/queries';
import { dismiss, undoTarget, useToasts, type Toast } from '../lib/toasts';
import styles from './Toasts.module.css';

const VISIBLE_MS = 8000;
const LASTING_MS = 30_000;

function act({ id, action }: Toast): void {
  action?.run();
  dismiss(id);
}

export function Toasts() {
  const toasts = useToasts();
  const target = undoTarget(toasts);

  // Bildirime sekme tuşuyla ulaşmak uzun sürer; Ctrl+Z, bildirimi ekranda duran son işlemi her yerden geri alır.
  useEffect(() => {
    const undoOnShortcut = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey || isTextField(event.target)) return;
      const key = event.key.toLowerCase();
      const isRedo = key === (event.shiftKey ? 'z' : 'y');
      if (key !== 'z' && !isRedo) return;
      // Yineleme tuşu (Ctrl+Y, Ctrl+Shift+Z) ve geri alınacak işlem yokken Ctrl+Z de durdurulur; yoksa tarayıcı,
      // en son yazılan metni alanın dışındayken de değiştirir ve değişen not kaydedilir.
      event.preventDefault();
      // Tuş basılı tutulursa işlemler art arda, açık pencerenin arkasında kalan işlem de görülmeden geri alınmasın.
      if (isRedo || !target || event.repeat || document.querySelector('dialog[open]')) return;
      // Son işlemin bildirimi yanıtla birlikte gelir; o ana kadar basılırsa bir önceki işlem geri alınırdı.
      if (!queryClient.isMutating()) act(target);
    };
    document.addEventListener('keydown', undoOnShortcut);
    return () => document.removeEventListener('keydown', undoOnShortcut);
  }, [target]);

  return (
    // status rolü, değişince bölgenin tamamını yeniden okutur; burada yalnız yeni bildirim okunmalı.
    <div className={styles.stack} role="status" aria-atomic="false">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} isTarget={toast === target} />
      ))}
    </div>
  );
}

/** isTarget: Ctrl+Z bu bildirimin düğmesine basar. */
function ToastItem({ toast, isTarget }: { toast: Toast; isTarget: boolean }) {
  const { id, text, tone, lasting, action } = toast;
  const item = useRef<HTMLDivElement>(null);
  const textId = useId();

  useEffect(() => {
    // Fare bildirimlerin üzerindeyken ya da düğmelerinden biri odaktayken hiçbiri kalkmaz; süre yeniden işler.
    const timer = setInterval(
      () => {
        if (!item.current?.parentElement?.matches(':hover, :focus-within')) dismiss(id);
      },
      lasting ? LASTING_MS : VISIBLE_MS,
    );
    return () => clearInterval(timer);
  }, [toast]);

  return (
    <div ref={item} className={styles.toast} data-tone={tone}>
      <p id={textId}>{text}</p>
      {action && (
        <button
          type="button"
          aria-describedby={textId}
          aria-keyshortcuts={isTarget ? 'Control+Z' : undefined}
          title={isTarget ? 'Ctrl+Z' : undefined}
          onClick={() => act(toast)}
        >
          {action.label}
        </button>
      )}
      <button type="button" aria-label="Bildirimi kapat" aria-describedby={textId} onClick={() => dismiss(id)}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="m3 3 10 10M13 3 3 13" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
    </div>
  );
}
