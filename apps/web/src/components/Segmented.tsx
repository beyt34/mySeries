import { useId } from 'react';
import styles from './Segmented.module.css';

interface Props<T extends string> {
  options: readonly (readonly [value: T, label: string])[];
  value: T;
  onChange: (value: T) => void;
}

/** Yan yana duran seçeneklerden biri seçilir. Grubun adı, içinde durduğu fieldset'in başlığıdır. */
export function Segmented<T extends string>({ options, value, onChange }: Props<T>) {
  const name = useId();
  return (
    <div className={styles.group}>
      {options.map(([option, label]) => (
        <label key={option}>
          <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
          <span>{label}</span>
        </label>
      ))}
    </div>
  );
}
