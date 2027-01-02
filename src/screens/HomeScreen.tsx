import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { AddForm, Empty, Header, namesFor } from '../components/controls';
import { Sheet } from '../components/Sheet';
import { Tile } from '../components/Tile';
import { addStock, isUseSoon, loadStock, setStock, useUp as markUsedUp } from '../data/home';
import { loadIngredients } from '../data/store';
import { formatQuantity } from '../domain/format';
import type { StockItem } from '../domain/home';
import { AISLES } from '../domain/ingredients';
import { placeOf } from '../domain/sections';
import type { AisleId, Country } from '../domain/types';
import { localDate, shortDate } from '../domain/week';

interface Item extends StockItem {
  aisle: AisleId;
  picture: string | null;
  title: string;
  second: string | null;
}

export function HomeScreen({ country }: { country: Country }) {
  const [open, setOpen] = useState<string | null>(null);
  const today = localDate();
  const items = useLiveQuery(async (): Promise<Item[]> => {
    const [stock, { byId }] = await Promise.all([loadStock(), loadIngredients()]);
    return stock
      .map((s) => {
        const ingredient = s.ingredientId ? byId.get(s.ingredientId) : undefined;
        const [title, second] = namesFor(ingredient?.en ?? s.name, ingredient?.it ?? null, country);
        const place = ingredient ? { aisle: ingredient.aisle, like: ingredient.id } : placeOf(s.name);
        return { ...s, title, second, aisle: place.aisle, picture: place.like };
      })
      .sort((a, b) => a.title.localeCompare(b.title, 'en-GB'));
  }, [country]);

  const soon = (items ?? []).filter((i) => isUseSoon(i, today)).sort((a, b) => a.useBy!.localeCompare(b.useBy!));
  const rest = (items ?? []).filter((i) => !isUseSoon(i, today));
  const opened = items?.find((i) => i.key === open);

  const group = (title: string, list: Item[], id?: string) =>
    list.length > 0 && (
      <section key={id ?? title} className={id ? 'group' : 'group soon'}>
        <h2>
          {title} <span>{list.length}</span>
        </h2>
        <ul className="card rows">
          {list.map((item) => (
            <li key={item.key} className="row">
              <button
                type="button"
                className="row-main"
                aria-label={`Change ${item.title}`}
                onClick={() => setOpen(item.key)}
              >
                <Tile id={item.picture} aisle={item.aisle} />
                <span className="row-text">
                  <span className="name">{item.title}</span>
                  {item.second && <span className="from">{item.second}</span>}
                  <span className="amount">
                    {item.amount !== null && item.unit ? formatQuantity(item.amount, item.unit) : 'Some'}
                  </span>
                  {item.useBy && (
                    <span className={item.useBy < today ? 'bad' : 'from'}>
                      {item.useBy < today ? 'Was to use by' : 'Use by'} {item.useBy === today ? 'today' : shortDate(item.useBy)}
                    </span>
                  )}
                </span>
              </button>
              <button className="button small" type="button" onClick={() => void markUsedUp(item.key)}>
                Used up
              </button>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <>
      <Header title="At home" />
      <p className="lead">What you have at home is taken off your shopping list.</p>
      <AddForm label="Add something you have" placeholder="Add what you have, such as 1 kg rice" add={addStock} />

      {items?.length === 0 && (
        <Empty picture="🏠" title="Nothing recorded yet">
          <p>
            Type what you have above. After shopping, tap "Put away" on the list and everything you ticked
            moves here.
          </p>
        </Empty>
      )}

      {group('Use soon', soon)}
      {AISLES.map((a) => group(a.name, rest.filter((i) => i.aisle === a.id), a.id))}

      {opened && <StockSheet key={opened.key} item={opened} close={() => setOpen(null)} />}
    </>
  );
}

function StockSheet({ item, close }: { item: Item; close: () => void }) {
  const [amount, setAmount] = useState(item.amount === null ? '' : String(Math.round(item.amount * 100) / 100));
  const [useBy, setUseBy] = useState(item.useBy ?? '');
  const [error, setError] = useState('');

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const change: Parameters<typeof setStock>[1] = { useBy: useBy || null };
    if (item.unit) {
      const n = Number(amount.replace(',', '.'));
      if (!(n > 0)) return setError('Type how much is left, or tap "Used up".');
      change.amount = n;
    }
    await setStock(item.key, change);
    close();
  };

  return (
    <Sheet
      close={close}
      title={
        <span className="sheet-title">
          <Tile id={item.picture} aisle={item.aisle} />
          <span>{item.title}</span>
        </span>
      }
    >
      <form className="price-form" onSubmit={save}>
        {item.unit && (
          <label className="stacked">
            <span>How much is left ({item.unit === 'piece' ? 'pieces' : item.unit})</span>
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoComplete="off" />
          </label>
        )}
        <label className="stacked">
          <span>Use by (optional)</span>
          <input type="date" value={useBy} onChange={(e) => setUseBy(e.target.value)} />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary wide" type="submit">
          Save
        </button>
        <button
          className="button wide"
          type="button"
          onClick={async () => {
            await markUsedUp(item.key);
            close();
          }}
        >
          Used up
        </button>
      </form>
    </Sheet>
  );
}
