import { describe, expect, it } from 'vitest';
import { undoTarget, withToast, type Toast, type ToastInput } from './toasts';

const action = { label: 'Geri al', run: () => undefined };
const marked = (undoes: number): ToastInput => ({ text: `marked ${undoes}`, undoes, action });
const removed = (undoes: number): ToastInput => ({ text: `removed ${undoes}`, undoes, action, lasting: true });
const refused = (undoes: number): ToastInput => ({ ...removed(undoes), text: `refused ${undoes}`, tone: 'error' });

const show = (...toasts: ToastInput[]) =>
  toasts.reduce<Toast[]>((shown, toast, id) => withToast(shown, { ...toast, id }), []);
/** Ekranda kalan bildirimler; uzun duranlar yıldızlı yazılır. */
const texts = (...toasts: ToastInput[]) => show(...toasts).map(({ text, lasting }) => (lasting ? `${text}*` : text));

describe('toasts on screen', () => {
  it('shows at most three and removes a short-lived one first to make room', () => {
    expect(texts(removed(1), { text: 'a' }, { text: 'b' }, { text: 'c' })).toEqual(['removed 1*', 'b', 'c']);
    expect(texts(removed(1), removed(2), removed(3), { text: 'last' })).toEqual(['removed 2*', 'removed 3*', 'last']);
  });

  it('does not repeat the same text but keeps those with a button separate', () => {
    expect(texts({ text: 'error' }, { text: 'other' }, { text: 'error' })).toEqual(['other', 'error']);
    expect(texts(marked(1), marked(1))).toEqual(['marked 1', 'marked 1']);
  });

  it('extends the toasts of a series together with the action that deletes its records', () => {
    expect(texts(removed(1), marked(1), marked(2))).toEqual(['removed 1*', 'marked 1*', 'marked 2']);
    expect(texts(marked(1), marked(2), refused(1))).toEqual(['marked 1*', 'marked 2', 'refused 1*']);
  });
});

describe('Ctrl+Z', () => {
  it('undoes the last action while a refused one waits its turn', () => {
    const target = (...toasts: ToastInput[]) => undoTarget(show(...toasts))?.text;
    expect(target(removed(1), marked(1), { text: 'info' })).toBe('marked 1');
    expect(target(marked(1), refused(1))).toBe('marked 1');
    expect(target(refused(1))).toBe('refused 1');
  });

  it('retries refused ones starting with the longest waiting and does not get stuck on one', () => {
    const waiting = show(refused(2), refused(1));
    expect(undoTarget(waiting)?.text).toBe('refused 2');
    expect(undoTarget(withToast(waiting.slice(1), { ...waiting[0]!, id: 9 }))?.text).toBe('refused 1');
  });

  it('does not press buttons other than undo', () => {
    expect(undoTarget(show({ text: 'Not kaydedilmedi', action, lasting: true }))).toBeUndefined();
  });
});
