import { useState } from 'react';
import { confirmPrice, removeProduct } from '../data/prices';
import { choicesFor, type Choice } from '../domain/choices';
import { formatMoney, formatRate } from '../domain/format';
import type { Need, PriceBook, Product } from '../domain/pricing';
import { storeById } from '../domain/stores';
import type { Country, Ingredient } from '../domain/types';
import { shortDate } from '../domain/week';
import { Icon } from './Icon';
import { PriceForm } from './PriceForm';

/** Where a price came from and when. Every price shown has one of these. */
function origin({ price, product, old }: Pick<Choice, 'price' | 'product' | 'old'>): string {
  const seen = shortDate(price.seenOn);
  const kind =
    price.type === 'normal'
      ? ''
      : `${price.type === 'offer' ? 'Offer' : 'Card price'}${price.validTo ? ` until ${shortDate(price.validTo)}` : ', end date not known'}. `;
  const from = price.source === 'user' ? `Your price, ${seen}` : `Found online ${seen}`;
  return `${product.ownBrand ? '' : 'Brand. '}${kind}${from}${old ? '. Check it is still right' : ''}`;
}

/** The same thing at every store, to choose where and which one to buy. */
export function ProductChoices(props: {
  name: string;
  need: Need;
  storeIds: string[];
  country: Country;
  prices: PriceBook;
  ingredient: Ingredient | undefined;
  /** The one on the detailed list now. */
  current: { storeId: string; productId: string | null } | null;
  choose: (storeId: string, productId: string | null) => void;
  /** Lets prices be typed here too, starting at this store if there is one. */
  edit?: { start: string | null; saved: () => void };
}) {
  const { name, need, storeIds, country, prices, ingredient, current, choose, edit } = props;
  const { choices, missing, best } = choicesFor(prices, storeIds, need);
  const [editing, setEditing] = useState<string | null>(() => {
    if (!edit?.start) return null;
    const there = choices.find((c) => c.storeId === edit.start);
    return there ? there.product.id : edit.start;
  });
  // Packs have no size of their own, so a price is kept by weight or volume.
  const unit = need.unit && need.unit !== 'pack' && need.unit !== 'tin' ? need.unit : (ingredient?.base ?? 'piece');

  const form = (storeId: string, start: Pick<Product, 'packSize' | 'loose'>) => (
    <PriceForm
      store={storeById.get(storeId)!}
      country={country}
      itemKey={need.itemKey}
      name={name}
      unit={unit}
      start={start}
      saved={() => {
        setEditing(null);
        edit?.saved();
      }}
    />
  );
  const usual = {
    packSize:
      choices.find((c) => c.product.packSize && !c.product.loose)?.product.packSize ??
      ingredient?.per?.pack ??
      ingredient?.per?.tin ??
      null,
    loose: false,
  };

  return (
    <ul className="stores">
      {choices.map((c) => {
        const store = storeById.get(c.storeId)!;
        const { id } = c.product;
        const chosen = current?.storeId === c.storeId && current.productId === id;
        return (
          <li key={`${c.storeId} ${id}`} className={chosen ? 'store current' : 'store'}>
            <div className="store-line">
              <button
                type="button"
                className="store-row"
                aria-pressed={chosen}
                aria-label={`Choose ${c.product.name} at ${store.name}`}
                onClick={() => choose(c.storeId, id)}
              >
                <span className="store-badge" data-store={c.storeId} aria-hidden="true">
                  {store.name.charAt(0)}
                </span>
                <span className="store-text">
                  <span className="name">
                    {store.name}
                    {best?.productIds.includes(id) && <span className="badge">{best.label}</span>}
                  </span>
                  <span className="from product">
                    {c.packs && c.packs > 1 ? `${c.packs} x ` : ''}
                    {c.product.name}
                  </span>
                  <span className="from">{origin(c)}</span>
                  {chosen && <span className="good">Chosen</span>}
                </span>
                {c.cost === null ? (
                  <span className="cost">
                    {c.perUnit ? formatRate(c.perUnit, country) : formatMoney(c.price.pence, country)}
                  </span>
                ) : (
                  <span className="cost">
                    <span>{formatMoney(c.cost, country)}</span>
                    {c.perUnit && <small>{formatRate(c.perUnit, country)}</small>}
                  </span>
                )}
              </button>
              {edit && (
                <button
                  type="button"
                  className="icon-button"
                  aria-expanded={editing === id}
                  aria-label={`Change the price of ${c.product.name} at ${store.name}`}
                  onClick={() => setEditing(editing === id ? null : id)}
                >
                  <Icon name="edit" />
                </button>
              )}
            </div>
            {edit && c.old && (
              <button className="button small" type="button" onClick={() => void confirmPrice(c)}>
                Still {formatMoney(c.price.pence, country)}
              </button>
            )}
            {edit && editing === id && (
              <>
                {form(c.storeId, c.product)}
                {!id.startsWith('test-') && (
                  <button className="button small danger" type="button" onClick={() => void removeProduct(id)}>
                    Remove this product
                  </button>
                )}
              </>
            )}
          </li>
        );
      })}

      {missing.map((id) => {
        const store = storeById.get(id)!;
        const chosen = current?.storeId === id;
        const last = prices.lastSeen(id, need.itemKey);
        return (
          <li key={id} className={chosen ? 'store current' : 'store'}>
            <div className="store-line">
              <button
                type="button"
                className="store-row"
                aria-pressed={chosen}
                aria-label={`Buy it at ${store.name}, no price yet`}
                onClick={() => choose(id, null)}
              >
                <span className="store-badge" data-store={id} aria-hidden="true">
                  {store.name.charAt(0)}
                </span>
                <span className="store-text">
                  <span className="name">{store.name}</span>
                  <span className="from">No price yet</span>
                  {chosen && <span className="good">Chosen</span>}
                </span>
              </button>
              {edit && (
                <button
                  type="button"
                  className="row-price none"
                  aria-expanded={editing === id}
                  aria-label={`Add a price at ${store.name}`}
                  onClick={() => setEditing(editing === id ? null : id)}
                >
                  Add price
                </button>
              )}
            </div>
            {edit && last && (
              <button className="button small" type="button" onClick={() => void confirmPrice(last)}>
                Use {formatMoney(last.price.pence, country)} from {shortDate(last.price.seenOn)}
              </button>
            )}
            {edit && editing === id && form(id, last?.product ?? usual)}
          </li>
        );
      })}
    </ul>
  );
}
