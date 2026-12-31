import { useState } from 'react';
import { formatFullDay, today } from '../lib/format';
import { setWatchDate, useWatchDate } from '../lib/use-watch-date';
import { changeMonth, changeYear, switchMode } from '../lib/watch-date';
import { Segmented } from './Segmented';
import styles from './WatchDatePicker.module.css';

const MODES = [
  ['unknown', 'Bilinmiyor'],
  ['today', 'Bugün'],
  ['year', 'Yıl'],
  ['month', 'Ay'],
  ['day', 'Gün'],
] as const;
const FIRST_YEAR = 1950;
const MONTHS = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat('tr-TR', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, index))),
);

/** İşaretlenen bölümlere yazılacak tarih. Seçim bütün sayfalarda ortaktır. */
export function WatchDatePicker() {
  const choice = useWatchDate();

  return (
    <fieldset className={styles.picker}>
      <legend>İzleme tarihi</legend>
      <Segmented options={MODES} value={choice.mode} onChange={(mode) => setWatchDate(switchMode(choice, mode))} />
      {choice.mode === 'year' && (
        <YearSelect value={choice.value} onChange={(value) => setWatchDate({ mode: 'year', value })} />
      )}
      {choice.mode === 'month' && (
        <>
          <select
            aria-label="İzleme ayı"
            value={choice.value.slice(5)}
            onChange={(event) => setWatchDate({ mode: 'month', value: changeMonth(choice.value, event.target.value) })}
          >
            {MONTHS.map((label, index) => (
              <option key={label} value={String(index + 1).padStart(2, '0')}>
                {label}
              </option>
            ))}
          </select>
          <YearSelect
            value={choice.value.slice(0, 4)}
            onChange={(year) => setWatchDate({ mode: 'month', value: changeYear(choice.value, year) })}
          />
        </>
      )}
      {choice.mode === 'day' && <DayInput value={choice.value} />}
    </fieldset>
  );
}

function YearSelect({ value, onChange }: { value: string; onChange: (year: string) => void }) {
  const thisYear = Number(today().slice(0, 4));
  return (
    <select aria-label="İzleme yılı" value={value} onChange={(event) => onChange(event.target.value)}>
      {Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, index) => (
        <option key={index}>{thisYear - index}</option>
      ))}
    </select>
  );
}

/** Yazılırken geçici olarak geçersiz olan tarih (yılın ilk rakamları) kutuda durur ama kaydedilmez. */
function DayInput({ value }: { value: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <>
      <input
        type="date"
        aria-label="İzleme günü"
        value={draft ?? value}
        min={`${FIRST_YEAR}-01-01`}
        max={today()}
        required
        onChange={({ target }) => {
          setDraft(target.value);
          if (target.validity.valid) setWatchDate({ mode: 'day', value: target.value });
        }}
        onBlur={() => setDraft(null)}
      />
      {/* Kutu, tarihi tarayıcının diliyle yazar; İngilizcede 12/01 ay mı gün mü belli olmaz. */}
      <span>{formatFullDay(value)}</span>
    </>
  );
}
