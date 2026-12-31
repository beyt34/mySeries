import type { ProviderOption, TitleDetail } from '@myseries/core/contract';
import { useRef, useState } from 'react';
import { api } from '../lib/api';
import { useChange, useProviders } from '../lib/queries';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Failure, Loading } from './Feedback';
import { ProviderLogo } from './ProviderLogo';
import styles from './ProviderPicker.module.css';

interface Props {
  title: TitleDetail;
  onClose: () => void;
}

/** TMDB'nin göstermediği platformların diziye eklendiği pencere. */
export function ProviderPicker({ title, onClose }: Props) {
  const { tmdbId, name, availability } = title;
  const saved = title.library?.myProviders ?? [];
  const dialog = useRef<HTMLDialogElement>(null);
  const providers = useProviders();
  const change = useChange();
  /** Pencerede değiştirilen platformlar ve yeni durumları. Yalnız bunlar gönderilir; başka sekmede eklenen silinmez. */
  const [edits, setEdits] = useState<ReadonlyMap<number, boolean>>(new Map());
  const [newName, setNewName] = useState('');
  const fromTmdb = availability.providers.filter((provider) => provider.kinds.length).map((provider) => provider.id);
  const isChosen = (id: number) => edits.get(id) ?? saved.includes(id);
  const edited = [...edits.keys()].filter((id) => isChosen(id) !== saved.includes(id));
  const changed = Boolean(newName.trim()) || edited.length > 0;

  const close = () => dialog.current?.close();
  const save = () => {
    if (!changed || change.isPending) return;
    change.mutate({
      run: async () => {
        const add = edited.filter(isChosen);
        const remove = edited.filter((id) => !isChosen(id));
        const result = await api.updateLibrary(tmdbId, { myProviders: { add, remove, newName } });
        // Açık pencerenin arkasındaki bildirim ekran okuyucuya söylenmediği için pencere bildirimden önce kapanır.
        close();
        return result;
      },
      message: () => `${name}: platformlar kaydedildi.`,
    });
  };

  return (
    <Dialog
      ref={dialog}
      heading={`${name}: platformlar`}
      onClose={onClose}
      footer={
        <>
          {change.error && <p role="alert">{change.error.message}</p>}
          <Button disabled={change.isPending} onClick={close}>
            Vazgeç
          </Button>
          <Button variant="primary" busy={change.isPending} disabled={!changed} onClick={save}>
            Kaydet
          </Button>
        </>
      }
    >
      {providers.isPending && <Loading label="Platformlar getiriliyor" />}
      {providers.isLoadingError && <Failure error={providers.error} onRetry={() => void providers.refetch()} />}
      {providers.data && (
        <>
          <label className={styles.other}>
            Listede olmayan platform
            <input
              type="text"
              value={newName}
              maxLength={40}
              autoComplete="off"
              onChange={(event) => setNewName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.repeat) save();
              }}
            />
          </label>
          <fieldset className={styles.providers}>
            <legend>Diziyi izlediğim platformlar</legend>
            {fromTmdb.length > 0 && <p>Soluk görünenler TMDB'den geliyor, zaten gösteriliyor.</p>}
            {providers.data.map((provider) => (
              <Option
                key={provider.id}
                provider={provider}
                locked={fromTmdb.includes(provider.id)}
                checked={isChosen(provider.id)}
                onChange={(checked) => setEdits(new Map(edits).set(provider.id, checked))}
              />
            ))}
          </fieldset>
        </>
      )}
    </Dialog>
  );
}

interface OptionProps {
  provider: ProviderOption;
  /** TMDB bu platformu zaten veriyor. */
  locked: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function Option({ provider, locked, checked, onChange }: OptionProps) {
  return (
    <label className={styles.provider}>
      <input
        type="checkbox"
        checked={locked || checked}
        disabled={locked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className={styles.logo} aria-hidden="true">
        <ProviderLogo provider={provider} />
      </span>
      {provider.name}
    </label>
  );
}
