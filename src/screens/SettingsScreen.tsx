import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useState, type ChangeEvent } from 'react';
import { isAppleMobile, isInstalled, Segmented } from '../components/controls';
import { exportBackup, importBackup } from '../data/backup';
import { db, openedSpace as space } from '../data/db';
import { removeIngredient, removeIngredientName } from '../data/names';
import { loadPrices } from '../data/prices';
import {
  activeStores,
  loadIngredients,
  saveSetting,
  turnCard,
  turnStore,
  type Settings,
} from '../data/store';
import { Icon } from '../components/Icon';
import { storesIn } from '../domain/stores';
import { localDate, shortDate } from '../domain/week';

export function SettingsScreen({ settings, part }: { settings: Settings; part?: string | undefined }) {
  const [message, setMessage] = useState('');
  const prices = useLiveQuery(() => loadPrices());
  // Opened from the store picker, it starts at the stores.
  const toStores = useCallback(
    (section: HTMLElement | null) => {
      if (part === 'stores') section?.scrollIntoView();
    },
    [part],
  );
  const own = useLiveQuery(async () => ({
    names: (await db.ingredientNames.toArray()).filter((n) => !n.deletedAt),
    added: (await db.ingredients.toArray()).filter((i) => !i.deletedAt),
    byId: (await loadIngredients()).byId,
  }));

  const save = async () => {
    const file = new File(
      [JSON.stringify(await exportBackup())],
      `shopping-list-${localDate()}.json`,
      { type: 'application/json' },
    );
    try {
      // The share sheet is the reliable way to keep a file on an iPhone.
      if (isAppleMobile() && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(file);
        const link = Object.assign(document.createElement('a'), { href: url, download: file.name });
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setMessage('The backup could not be saved. Try again.');
      return;
    }
    await saveSetting('lastBackup', Date.now());
    setMessage('Backup saved.');
  };

  const restore = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const { restored, kept } = await importBackup(await file.text());
      setMessage(
        `${restored} ${restored === 1 ? 'entry' : 'entries'} restored.` +
          (kept ? ` ${kept} already on this phone ${kept === 1 ? 'was' : 'were'} as new or newer, so kept.` : ''),
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'The backup could not be read. Nothing was changed.');
    }
    input.value = '';
  };

  // Drawn in one go. What comes in later pushes the rest down, away from the finger.
  if (!prices || !own) return null;

  const inUse = activeStores(settings).all;
  const pricesAt = (id: string, onlineFrom?: string) => {
    const n = prices.pricedAt(id);
    const found = prices.foundOn(id);
    if (n === 0 && found) return `No prices now. Those found online on ${shortDate(found)} are too old.`;
    if (n === 0) return 'No prices yet. Type them, or save a receipt.';
    const online = found && `Last found online on ${shortDate(found)}${onlineFrom ? ` at ${onlineFrom}` : ''}.`;
    return `${n} ${n === 1 ? 'product has' : 'products have'} a price. ${online ?? ''}`.trim();
  };
  const names = own.names.filter((n) => own.byId.has(n.ingredientId));

  return (
    <>
      <header className="top">
        <h1>Settings</h1>
        <a className="button small" href="#/list">
          Done
        </a>
      </header>

      <a className="card link-card" href="#/sharing">
        <Icon name="people" />
        <span>
          Lists and sharing
          <small>{space ? `"${space.name}" is open` : 'Several lists, on your own or with other people'}</small>
        </span>
        <Icon name="next" />
      </a>

      <section className="card panel">
        <h2>Country</h2>
        <Segmented
          label="Country"
          value={settings.country}
          options={[
            ['UK', 'UK'],
            ['IT', 'Italy'],
          ]}
          onChange={(c) => void saveSetting('country', c)}
        />
        <p className="hint">In Italy, the list shows the Italian name first and the English one below it.</p>
      </section>

      <section className="card panel" ref={toStores} aria-labelledby="your-stores">
        <h2 id="your-stores">Your stores</h2>
        <p className="hint">Turn on the ones you use. Only these are shown and compared.</p>
        <ul className="store-settings">
          {storesIn(settings.country).map((s) => {
            const on = inUse.includes(s.id);
            return (
              <li key={s.id}>
                <label className="check">
                  <input
                    type="checkbox"
                    aria-label={s.name}
                    aria-describedby={`prices-${s.id}`}
                    checked={on}
                    disabled={on && inUse.length === 1}
                    onChange={() => void turnStore(settings.country, s.id, !on)}
                  />
                  <span>
                    {s.name}
                    <small id={`prices-${s.id}`}>{pricesAt(s.id, s.onlineFrom)}</small>
                  </span>
                </label>
                {on && s.card && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={settings.cards.includes(s.id)}
                      onChange={(e) => void turnCard(s.id, e.target.checked)}
                    />
                    I have a {s.card}
                  </label>
                )}
              </li>
            );
          })}
        </ul>
        <p className="hint">Card prices count towards the total only when you have the card.</p>
      </section>

      <section className="card panel">
        <h2>Detailed list</h2>
        <Segmented
          label="Detailed list"
          value={settings.detailed}
          options={[
            ['auto', 'Automatic'],
            ['always', 'Always'],
            ['never', 'Never'],
          ]}
          onChange={(d) => void saveSetting('detailed', d)}
        />
        <p className="hint">
          A second list with stores, prices and a total. Automatic shows it when a store you use has prices from your
          receipts, typed by you, or read every week. Otherwise there is one plain list.
        </p>
      </section>

      <section className="card panel">
        <h2>Backup</h2>
        <p>
          {space
            ? `"${space.name}" is on this phone and on the server. A backup holds only the list that is open.`
            : 'Everything is saved on this phone only.'}{' '}
          {settings.lastBackup
            ? `Last backup: ${shortDate(localDate(new Date(settings.lastBackup)))}.`
            : 'You have not saved a backup yet.'}
        </p>
        <div className="actions">
          <button className="button primary" type="button" onClick={() => void save()}>
            Save a backup
          </button>
          <label className="button file">
            Restore a backup
            <input type="file" accept=".json,application/json" onChange={(e) => void restore(e)} />
          </label>
        </div>
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
      </section>

      {(names.length > 0 || own.added.length > 0) && (
        <section className="card panel">
          <h2>Ingredients you have added</h2>
          <ul className="own">
            {own.added.map((i) => (
              <li key={i.id}>
                <span>
                  {i.en}
                  {i.it !== i.en && ` / ${i.it}`}
                </span>
                <button className="button" type="button" aria-label={`Remove ${i.en}`} onClick={() => void removeIngredient(i.id)}>
                  Remove
                </button>
              </li>
            ))}
            {names
              .filter((n) => !own.added.some((i) => i.id === n.ingredientId))
              .map((n) => (
                <li key={n.id}>
                  <span>
                    "{n.name}" is the same as {own.byId.get(n.ingredientId)!.en}
                  </span>
                  <button className="button" type="button" aria-label={`Remove ${n.name}`} onClick={() => void removeIngredientName(n.id)}>
                    Remove
                  </button>
                </li>
              ))}
          </ul>
        </section>
      )}

      {!isInstalled() && (
        <section className="card panel">
          <h2>Install the app</h2>
          <p>
            <strong>iPhone:</strong> open this page in Safari, tap Share, then Add to Home Screen. Do this
            before adding recipes, because Safari and the installed app keep separate copies.
          </p>
          <p>
            <strong>Android:</strong> in Chrome, open the three-dot menu and tap Install app or Add to Home
            screen.
          </p>
        </section>
      )}
    </>
  );
}
