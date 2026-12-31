// Portal Türkiye saatine göre çalışır; "bugün" bilgisayarın ya da sunucunun saat diliminden etkilenmez.
const TIME_ZONE = 'Europe/Istanbul';

const dayParts = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Verilen anın Türkiye'deki günü, YYYY-MM-DD. */
export function dayOf(moment: Date | string): string {
  const parts = dayParts.formatToParts(new Date(moment));
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

const timeParts = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' });

/** Verilen anın Türkiye'deki saati, dosya adına yazılabilecek biçimde: HHmm. */
export const timeOf = (moment: Date): string => timeParts.format(moment).replace(':', '');

export function addDays(day: string, count: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function daysBetween(earlier: Date | string, later: Date): number {
  return (later.getTime() - new Date(earlier).getTime()) / 86_400_000;
}
