import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { MoneyField } from '../components/MoneyField';
import { ReceiptItemSheet } from '../components/ReceiptItemSheet';
import { Tile } from '../components/Tile';
import { namesFor } from '../components/controls';
import { clearReceiptDraft, readReceiptDraft, saveReceiptDraft } from '../data/draft';
import { sameReceipt, saveReceipt, startReview } from '../data/receipts';
import { loadIngredients, type Ingredients } from '../data/store';
import { formatMoney, formatQuantity } from '../domain/format';
import { difference, joinRows, type ReceiptRow } from '../domain/receipt';
import { addLine, changeItem, priceOf, pricesToSave, settled, trusted, type Review, type ReviewItem } from '../domain/review';
import { storeById, storesIn } from '../domain/stores';
import type { Country } from '../domain/types';
import { localDate } from '../domain/week';

type Row = ReceiptRow & { picture?: string };

const TIPS = 'Lay the receipt flat in good light and fill the picture with it.';

export function ReceiptScreen({ country }: { country: Country }) {
  const [draft, setDraft] = useState<{ rows: Row[]; review: Review } | null>(readReceiptDraft);
  const [reading, setReading] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const ingredients = useLiveQuery(loadIngredients);

  useEffect(() => {
    if (draft) saveReceiptDraft(draft);
    else clearReceiptDraft();
  }, [draft]);

  const start = async (rows: Row[]) => {
    const next = await startReview(rows, country, localDate());
    if (next.items.length === 0) return setError(`No prices were found. ${TIPS}`);
    if (!draft || !ingredients) return setDraft({ rows, review: next });
    // The lines of the first photo keep what the user has changed.
    const before = new Map(draft.review.items.map((i) => [i.row, i]));
    const items = next.items.map((i) => before.get(i.row) ?? i);
    const byHand = draft.review.items.filter((i) => i.row < 0);
    const { storeId, shop, country: where } = draft.review;
    const kept = storeId || shop ? { storeId, shop, country: where } : {};
    setDraft({ rows, review: settled({ ...next, ...kept, items: [...items, ...byHand] }, ingredients.byId) });
  };

  const take = async (files: File[]) => {
    if (files.length === 0) return;
    setError('');
    setReading(0);
    try {
      const { readPhoto } = await import('../reader/read');
      let rows: Row[] = draft?.rows ?? [];
      for (const [n, file] of files.entries()) {
        const next = await readPhoto(file, country, (share) => setReading((n + share) / files.length));
        rows = joinRows(rows, next);
      }
      await start(rows);
    } catch {
      setError(
        navigator.onLine
          ? `This photo could not be read. ${TIPS} You can also paste the text.`
          : 'The first photo needs an internet connection, to load the reader. After that it works without one.',
      );
    } finally {
      setReading(null);
    }
  };

  if (!ingredients) return null;
  const problem = error && (
    <p className="error" role="alert">
      {error}
    </p>
  );

  if (reading !== null) {
    const percent = Math.round(reading * 100);
    return (
      <>
        <header className="top">
          <h1>Reading the receipt</h1>
        </header>
        <div className="card panel">
          <div className="progress plain" role="progressbar" aria-label="Reading" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${Math.max(4, percent)}%` }} />
          </div>
          <p className="hint">This takes a few seconds. The first time is slower.</p>
        </div>
      </>
    );
  }

  if (!draft) {
    return (
      <>
        <header className="top">
          <h1>Add a receipt</h1>
          <a className="button small" href="#/spending">
            Cancel
          </a>
        </header>
        <section className="card panel">
          <p>{TIPS} For a long receipt, take several photos from top to bottom.</p>
          <PhotoButton main name="Take or choose a photo" take={take} />
          <p className="hint">The photo is read on this phone. It is not sent anywhere and not kept.</p>
          {problem}
        </section>
        <details className="group">
          <summary>Paste the text instead</summary>
          <form
            className="card panel"
            onSubmit={(e) => {
              e.preventDefault();
              setError('');
              void start(text.split('\n').map((line) => ({ text: line })));
            }}
          >
            <p className="hint">On an iPhone, open the photo, hold a finger on the text, then choose Select All and Copy.</p>
            <label className="stacked">
              <span>Text of the receipt</span>
              <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <button className="button primary" type="submit" disabled={!text.trim()}>
              Read the text
            </button>
          </form>
        </details>
      </>
    );
  }

  return (
    <CheckReceipt
      key={draft.review.id}
      review={draft.review}
      pictures={draft.rows.map((r) => r.picture)}
      ingredients={ingredients}
      change={(review) => setDraft({ ...draft, review })}
      take={take}
      startAgain={() => {
        if (window.confirm('Leave this receipt without saving it?')) setDraft(null);
      }}
      saved={() => {
        setDraft(null);
        clearReceiptDraft();
        window.location.hash = '#/spending';
      }}
      problem={problem}
    />
  );
}

const PhotoButton = (props: { name: string; main?: boolean; take: (files: File[]) => Promise<void> }) => (
  <label className={props.main ? 'button primary file' : 'button file'}>
    <Icon name="camera" /> {props.name}
    <input
      type="file"
      accept="image/*"
      multiple
      aria-label={props.name}
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = '';
        void props.take(files);
      }}
    />
  </label>
);

function CheckReceipt(props: {
  review: Review;
  pictures: (string | undefined)[];
  ingredients: Ingredients;
  change: (review: Review) => void;
  take: (files: File[]) => Promise<void>;
  startAgain: () => void;
  saved: () => void;
  problem: React.ReactNode;
}) {
  const { review, pictures, ingredients, change } = props;
  const { byId } = ingredients;
  const { country, storeId } = review;
  const [open, setOpen] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const known = useLiveQuery(() => sameReceipt(review), [review.date, review.total, review.storeId, review.shop]);

  const store = storeById.get(storeId ?? '');
  const off = difference(review);
  const prices = pricesToSave(review, byId);
  const canSave = review.items.some((i) => i.save && priceOf(i, byId)) && store !== undefined;
  const update = (part: Partial<Review>) => change(settled({ ...review, ...part }, byId));
  const changeOne = (n: number, part: Partial<ReviewItem>) => change(changeItem(review, n, part, byId));

  const save = async () => {
    if (saving) return;
    setSaving(true);
    await saveReceipt(review);
    props.saved();
  };

  return (
    <>
      <header className="top">
        <h1>Check receipt</h1>
        <button className="button small" type="button" onClick={props.startAgain}>
          Start again
        </button>
      </header>
      {props.problem}

      <section className="card panel receipt-about">
        <label className="stacked">
          <span>Shop</span>
          <select
            aria-label="Shop"
            value={storeId ?? `other-${country}`}
            onChange={(e) => {
              const chosen = storeById.get(e.target.value);
              update(
                chosen
                  ? { storeId: chosen.id, shop: chosen.name, country: chosen.country }
                  : { storeId: null, shop: '', country: e.target.value.endsWith('IT') ? 'IT' : 'UK' },
              );
            }}
          >
            {(['IT', 'UK'] as const).map((c) => (
              <optgroup key={c} label={c === 'IT' ? 'Italy' : 'UK'}>
                {storesIn(c).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
                <option value={`other-${c}`}>Another shop in {c === 'IT' ? 'Italy' : 'the UK'}</option>
              </optgroup>
            ))}
          </select>
        </label>
        {!store && (
          <label className="stacked">
            <span>Name of the shop</span>
            <input value={review.shop} onChange={(e) => update({ shop: e.target.value })} autoComplete="off" />
          </label>
        )}
        <div className="price-fields">
          <label>
            <span>Date</span>
            <input
              type="date"
              max={localDate()}
              value={review.date}
              onChange={(e) => e.target.value && e.target.value <= localDate() && update({ date: e.target.value })}
            />
          </label>
          <MoneyField label="Total paid" value={review.total} country={country} onChange={(total) => update({ total })} />
        </div>
      </section>

      {known && (
        <p className="notice" role="status">
          <strong>This receipt looks already saved.</strong> Same shop, day and total.
        </p>
      )}

      {off === 0 ? (
        <p className="good adds-up">
          <Icon name="tick" /> The items add up to the total.
        </p>
      ) : (
        <div className="notice">
          <p>
            <strong>
              {off === null
                ? 'The total was not found. Type it above.'
                : `The items come to ${formatMoney(Math.abs(off), country)} ${off > 0 ? 'less' : 'more'} than the total.`}
            </strong>{' '}
            A price may be wrong or missing. Compare the items with the receipt before saving prices.
          </p>
          <label className="check">
            <input type="checkbox" checked={review.checked} onChange={(e) => update({ checked: e.target.checked })} />
            I have checked the prices
          </label>
        </div>
      )}

      <section className="group">
        <h2>
          Items <span>{review.items.length}</span>
        </h2>
        <p className="hint">
          {store
            ? `Ticked prices are saved for ${store.name}. Tap an item to change it.`
            : 'The app keeps no prices for this shop, so only the spending is saved.'}
        </p>
        <ul className="card rows">
          {review.items.map((item, n) => (
            <ItemRow
              key={n}
              item={item}
              picture={pictures[item.row]}
              country={country}
              ingredients={ingredients}
              canSave={store !== undefined}
              open={() => setOpen(n)}
              change={(part) => changeOne(n, part)}
            />
          ))}
          {review.discount > 0 && (
            <li className="row">
              <span className="row-text name">Discount on the whole shop</span>
              <span className="row-price">-{formatMoney(review.discount, country)}</span>
            </li>
          )}
        </ul>
      </section>

      <div className="actions">
        <button
          className="button"
          type="button"
          onClick={() => {
            change(addLine(review));
            setOpen(review.items.length);
          }}
        >
          <Icon name="plus" /> Add item
        </button>
        <PhotoButton name="Add next photo" take={props.take} />
      </div>
      <button className="button primary wide" type="button" disabled={saving || review.total === null} onClick={() => void save()}>
        {review.total === null
          ? 'Type the total to save'
          : prices > 0
          ? `Save receipt and ${prices} ${prices === 1 ? 'price' : 'prices'}`
          : canSave && !trusted(review)
            ? 'Save receipt without prices'
            : 'Save receipt'}
      </button>

      {open !== null && review.items[open] && (
        <ReceiptItemSheet
          key={open}
          item={review.items[open]}
          picture={pictures[review.items[open].row]}
          country={country}
          ingredients={ingredients}
          change={(part) => changeOne(open, part)}
          remove={() => {
            update({ items: review.items.filter((_, n) => n !== open) });
            setOpen(null);
          }}
          close={() => {
            // An item that was added but never filled in is not kept.
            const { text, pence } = review.items[open]!;
            if (!text && pence === null) update({ items: review.items.filter((_, n) => n !== open) });
            setOpen(null);
          }}
        />
      )}
    </>
  );
}

function ItemRow(props: {
  item: ReviewItem;
  picture: string | undefined;
  country: Country;
  ingredients: Ingredients;
  canSave: boolean;
  open: () => void;
  change: (change: Partial<ReviewItem>) => void;
}) {
  const { item, country, ingredients } = props;
  const product = ingredients.byId.get(item.ingredientId ?? '');
  const suggestion = ingredients.byId.get(item.suggestionId ?? '');
  const price = priceOf(item, ingredients.byId);
  const name = item.text || 'New item';
  const money = (pence: number) => formatMoney(pence, country);

  const about = !product
    ? 'Spending only'
    : [
        namesFor(product.en, product.it, country)[0],
        !price
          ? ''
          : price.loose
            ? `${money(price.normal)} per kg`
            : price.packSize === null
              ? 'size not known'
              : `${money(price.normal)} for ${price.packUnit === 'piece' ? price.packSize : formatQuantity(price.packSize, price.packUnit)}`,
        price?.reduced ? `${money(price.reduced.pence)} ${price.reduced.type === 'loyalty' ? 'with card' : 'on offer'}` : '',
      ]
        .filter(Boolean)
        .join(', ');

  return (
    <li className="row receipt-row">
      <button type="button" className="row-main" aria-label={`Change ${name}`} onClick={props.open}>
        <Tile id={item.ingredientId} aisle={product?.aisle ?? 'other'} />
        <span className="row-text">
          <span className="name">{name}</span>
          <span className="from">{about}</span>
          {item.doubt && <span className="bad">Check the price</span>}
        </span>
        <span className="cost">
          {item.pence === null ? '?' : money(item.pence)}
          {item.discount > 0 && <small>-{money(item.discount)}</small>}
        </span>
      </button>
      {props.canSave && price ? (
        <button
          type="button"
          className={item.save ? 'tick ticked' : 'tick'}
          role="checkbox"
          aria-checked={item.save}
          aria-label={`Save the price of ${name}`}
          onClick={() => props.change({ save: !item.save })}
        >
          <span className="box">
            <Icon name="tick" />
          </span>
        </button>
      ) : (
        <span className="tick" />
      )}
      {((item.doubt && props.picture) || (!product && suggestion)) && (
        <div className="row-extra">
          {item.doubt && props.picture && <img className="strip" src={props.picture} alt={`${name} in the photo`} />}
          {!product && suggestion && (
            <button className="button small" type="button" onClick={() => props.change({ ingredientId: suggestion.id })}>
              Same as {suggestion.en}
            </button>
          )}
        </div>
      )}
    </li>
  );
}
