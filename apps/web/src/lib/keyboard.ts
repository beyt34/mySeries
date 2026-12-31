/** Öğe bir yazı ya da seçim alanı mı? Onay kutusu ve radyo düğmesi tuşları kullanmadığı için sayılmaz. */
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches('input:not([type="checkbox"], [type="radio"]), select, textarea');

/** Öğede yazılan metni tarayıcı Ctrl+Z ile geri alır mı? Seçim ve tarih kutularında almaz. */
export const isTextField = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches('textarea, input[type="search"], input[type="text"]');
