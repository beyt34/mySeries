import { expect, it, vi } from 'vitest';
import { ignoreRepeatedPresses } from './repeat-guard';

/** Sayfadaki öğe: verilen seçicilere uyar. */
const element = (...selectors: string[]) => {
  const self = { closest: (selector: string) => (selectors.includes(selector) ? self : null) };
  return self;
};

function send(page: EventTarget, type: string, values: object): boolean {
  const event = new Event(type, { cancelable: true });
  for (const [key, value] of Object.entries(values)) Object.defineProperty(event, key, { value });
  const stop = vi.spyOn(event, 'stopPropagation');
  return page.dispatchEvent(event) || !stop.mock.calls.length;
}

/**
 * Verilen anlarda ve yerlerde basar; hangi basışların sayfaya ulaştığını döndürür. Yutulan basış hem durdurulmalı
 * (düğme çalışmasın) hem engellenmelidir (etiketin kutusu değişmesin); biri eksikse ulaşmış sayılır.
 */
function press(...presses: { at: number; x?: number; keyboard?: boolean; on?: object }[]): boolean[] {
  const page = new EventTarget();
  ignoreRepeatedPresses(page);
  return presses.map(({ at, x = 0, keyboard = false, on = element('button') }) => {
    const values = { timeStamp: at, clientX: x, clientY: 0, detail: keyboard ? 0 : 1, target: on };
    if (!keyboard) send(page, 'pointerdown', values);
    return send(page, 'click', values);
  });
}

it('lets only the first click of a double or triple click through', () => {
  expect(press({ at: 1000 }, { at: 1200, x: 3 }, { at: 1400 })).toEqual([true, false, false]);
});

it('lets deliberate presses through: after a pause, elsewhere and on the keyboard', () => {
  expect(press({ at: 1000 }, { at: 1350 })).toEqual([true, true]);
  expect(press({ at: 1000 }, { at: 1150, x: 60 })).toEqual([true, true]);
  expect(press({ at: 1000 }, { at: 1150 }, { at: 1250, keyboard: true })).toEqual([true, false, true]);
});

it('lets rapid presses through on a repeatable button, but not the rest of the double click that opened it', () => {
  const next = element('button', '[data-repeatable]');
  expect(press({ at: 1000, on: next }, { at: 1150, on: next }, { at: 1300, on: next })).toEqual([true, true, true]);
  expect(press({ at: 1000 }, { at: 1150, on: next })).toEqual([true, false]);
  expect(press({ at: 1000, on: next }, { at: 1150, on: element('button', '[data-repeatable]') })).toEqual([true, false]);
});

it('does not press a button again while Enter is held; allows text boxes and other keys', () => {
  const page = new EventTarget();
  ignoreRepeatedPresses(page);
  const allowed = (key: string, repeat: boolean, target: object) => {
    const event = new Event('keydown', { cancelable: true });
    for (const [name, value] of Object.entries({ key, repeat, target })) Object.defineProperty(event, name, { value });
    return page.dispatchEvent(event);
  };
  expect(allowed('Enter', false, element('button'))).toBe(true);
  expect(allowed('Enter', true, element('button'))).toBe(false);
  expect(allowed('ArrowRight', true, element('button'))).toBe(true);
  expect(allowed('Enter', true, element('input'))).toBe(true);
});
