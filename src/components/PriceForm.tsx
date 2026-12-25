import { useState, type FormEvent } from 'react';
import { setPrice } from '../data/prices';
import { currency, formatQuantity, readPrice } from '../domain/format';
import type { PriceType, Product } from '../domain/pricing';
import type { Store } from '../domain/stores';
import type { Country, Unit } from '../domain/types';
import { localDate } from '../domain/week';
import { Segmented } from './controls';

interface Props {
  store: Store;
  country: Country;
  itemKey: string;
  /** The product whose price is being changed, if there is one. */
  productId?: string | undefined;
  name: string;
  unit: Unit;
  /** What one weighs, so that a pack of apples can be typed as 6 pieces. */
  gPerPiece: number | undefined;
  /** The pack to start from: the one priced now, or a usual size. */
  start: Pick<Product, 'packSize' | 'loose'> & { packUnit?: Unit };
  saved: () => void;
}

const BIG: Partial<Record<Unit, Unit>> = { g: 'kg', ml: 'l' };

/** Made for one hand in a shop: type the price, tap Save. The rest is filled in or optional. */
export function PriceForm({ store, country, itemKey, productId, name, unit, gPerPiece, start, saved }: Props) {
  const big = BIG[unit];
  const units: Unit[] = [unit, ...(big ? [big] : []), ...(unit === 'g' && gPerPiece ? (['piece'] as const) : [])];
  const inBig = Boolean(big && start.packUnit !== 'piece' && start.packSize && start.packSize >= 1000);
  const [price, setPriceText] = useState('');
  const [size, setSize] = useState(start.packSize ? String(inBig ? start.packSize / 1000 : start.packSize) : '');
  const [sizeUnit, setSizeUnit] = useState<Unit>(
    inBig ? big! : units.includes('piece') && (start.packUnit === 'piece' || (start.packUnit === undefined && !start.packSize)) ? 'piece' : unit,
  );
  const [loose, setLoose] = useState(start.loose);
  const [type, setType] = useState<PriceType>('normal');
  const [until, setUntil] = useState('');
  const [error, setError] = useState('');

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const pence = readPrice(price);
    if (pence === null) return setError('Type a price, such as 1.95.');
    const number = size.trim() ? Number(size.replace(',', '.')) : null;
    if (!loose && number !== null && !(number > 0)) return setError('Check the pack size, such as 500.');
    const packSize = loose || number === null ? null : number * (sizeUnit === big ? 1000 : 1);
    const packUnit = !loose && sizeUnit === 'piece' ? 'piece' : unit;
    const pack = loose
      ? `, per ${big ?? 'piece'}`
      : packSize === null
        ? ''
        : `, ${packUnit === 'piece' ? packSize : formatQuantity(packSize, unit)}`;
    await setPrice({
      storeId: store.id,
      productId,
      itemKey,
      name: `${name}${pack}`,
      pence,
      packSize,
      packUnit,
      ...(packUnit !== unit && gPerPiece ? { gPerPiece } : {}),
      loose,
      type,
      validTo: type === 'normal' || !until ? null : until,
    });
    saved();
  };

  const types: [PriceType, string][] = [
    ['normal', 'Normal'],
    ['offer', 'Offer'],
    ...(store.card ? ([['loyalty', 'With card']] as [PriceType, string][]) : []),
  ];

  return (
    <form className="price-form" onSubmit={save}>
      <div className="price-fields">
        <label>
          <span>{loose ? `Price per ${big ?? 'piece'}` : 'Price'}</span>
          <span className="money">
            <span aria-hidden="true">{currency(country)}</span>
            <input
              autoFocus
              data-first
              inputMode="decimal"
              value={price}
              onChange={(e) => {
                setPriceText(e.target.value);
                setError('');
              }}
              placeholder="0.00"
              autoComplete="off"
              enterKeyHint="done"
            />
          </span>
        </label>
        {!loose && (
          <label>
            <span>Pack size (optional)</span>
            <span className="money">
              <input
                inputMode="decimal"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                autoComplete="off"
                enterKeyHint="done"
              />
              {units.length > 1 ? (
                <select aria-label="Pack size unit" value={sizeUnit} onChange={(e) => setSizeUnit(e.target.value as Unit)}>
                  {units.map((u) => (
                    <option key={u} value={u}>
                      {u === 'piece' ? 'pieces' : u}
                    </option>
                  ))}
                </select>
              ) : (
                <span>{unit === 'piece' ? 'pieces' : unit}</span>
              )}
            </span>
          </label>
        )}
      </div>
      {big && (
        <label className="check">
          <input type="checkbox" checked={loose} onChange={(e) => setLoose(e.target.checked)} />
          Sold loose, price per {big}
        </label>
      )}
      <Segmented label={`Kind of price at ${store.name}`} value={type} options={types} onChange={setType} />
      {type !== 'normal' && (
        <label className="stacked">
          <span>Last day of the offer (7 days if left empty)</span>
          <input type="date" min={localDate()} value={until} onChange={(e) => setUntil(e.target.value)} />
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button primary wide" type="submit">
        Save price
      </button>
    </form>
  );
}
