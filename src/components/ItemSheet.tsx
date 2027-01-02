import { useState, type FormEvent } from 'react';
import { alreadyHave, chooseKind, moveToDetailed, moveToQuick, pick } from '../data/lists';
import { chooseAisle, choosesAisle } from '../data/names';
import { chooseProduct } from '../data/prices';
import { changeManualItem, removeManualItem } from '../data/store';
import type { ListLine, Source } from '../domain/combine';
import { formatAmount, formatQuantity } from '../domain/format';
import { AISLES } from '../domain/ingredients';
import type { Row } from '../domain/rows';
import { storeById } from '../domain/stores';
import type { AisleId, Country } from '../domain/types';
import { dayName } from '../domain/week';
import type { ShownList } from '../screens/useWeekList';
import { Icon } from './Icon';
import { KindPicker } from './KindPicker';
import { namesFor } from './controls';
import { ProductChoices } from './ProductChoices';
import { Sheet } from './Sheet';
import { Tile } from './Tile';

export interface OpenItem {
  key: string;
  itemKey: string;
  /** Open straight at the price. */
  price: boolean;
}

export const openItem = (row: Row, price = false): OpenItem => ({ key: row.line.key, itemKey: row.itemKey, price });

/** Everything about one item, on either list. */
export function ItemSheet(props: {
  open: OpenItem;
  list: ShownList;
  week: string;
  country: Country;
  /** Whether there is a detailed list, and so products and prices to choose. */
  priced: boolean;
  remove: (line: ListLine) => Promise<void>;
  close: () => void;
}) {
  const { open, list, week, country, priced, remove, close } = props;
  // "Bananas" becomes another line once it has an amount, but it is still the same item.
  const row = list.rows.find((r) => r.line.key === open.key) ?? list.rows.find((r) => r.itemKey === open.itemKey);
  if (!row) return null;

  const { line, itemKey, need, storeId, detailed } = row;
  const [name, second] = namesFor(line.nameEn, line.nameIt, country);
  const amount = formatAmount(line);
  const choice = list.prices.choiceFor(storeId, need.itemKey);

  return (
    <Sheet
      close={close}
      title={
        <span className="sheet-title">
          <Tile id={line.picture} aisle={line.aisle} />
          <span>
            {name}
            <small>
              {second && `${second}. `}
              {amount ? `You need ${amount}` : 'No amount given'}
              {row.atHome > 0 && line.unit && `, and have ${formatQuantity(row.atHome, line.unit)}`}
            </small>
          </span>
        </span>
      }
    >
      <KindPicker itemKey={itemKey} kind={row.kind} choose={(kind) => void chooseKind(week, itemKey, kind)} />

      {priced && (
        <section aria-labelledby="where">
          <h3 id="where">{detailed ? 'Where to buy' : 'Choose a product'}</h3>
          {!detailed && <p className="hint">Choosing one moves it to your detailed list.</p>}
          <ProductChoices
            key={need.itemKey}
            name={line.nameEn}
            need={need}
            storeIds={list.storeIds}
            country={country}
            prices={list.prices}
            ingredient={list.ingredients.byId.get(line.ingredientId ?? '')}
            current={detailed ? { storeId, productId: row.quote?.product.id ?? choice ?? null } : null}
            choose={(chosen) => {
              void pick(week, itemKey, chosen.storeId, chosen.productId, chosen.itemKey);
              if (!detailed) close();
            }}
            edit={{ start: open.price ? storeId : null, saved: () => open.price && close() }}
          />
          {detailed && choice && list.prices.offers(storeId, need).length > 1 && (
            <button
              className="button small"
              type="button"
              onClick={() => void chooseProduct(storeId, need.itemKey, null)}
            >
              Use the cheapest own brand at {storeById.get(storeId)!.name}
            </button>
          )}
        </section>
      )}

      <section aria-labelledby="used">
        <h3 id="used">Used in</h3>
        {priced && !amount && <p className="hint">Say how much you need, such as 1 kg, to see what it costs.</p>}
        <ul className="sources">
          {line.sources.map((s, n) => (
            <UsedIn key={s.manualId ?? n} source={s} removed={() => line.sources.length === 1 && close()} />
          ))}
        </ul>
      </section>

      {choosesAisle(line) && (
        <div className="section-choice">
          <label className="stacked">
            Section
            <select
              value={line.aisle}
              aria-describedby="section-hint"
              onChange={async (e) => {
                // It becomes an item of the user's own, with another key, so this sheet has nothing left to show.
                await chooseAisle(line, e.target.value as AisleId);
                close();
              }}
            >
              {AISLES.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <p className="hint" id="section-hint">
            Where you find it in the shop. The app remembers what you choose.
          </p>
        </div>
      )}

      <div className="stack">
        {priced && (
          <button
            className={detailed ? 'button wide' : 'button primary wide'}
            type="button"
            onClick={() => {
              void (detailed ? moveToQuick(week, [itemKey]) : moveToDetailed(week, [itemKey]));
              close();
            }}
          >
            {detailed ? 'Back to the quick list' : 'Move without choosing'}
          </button>
        )}
        {row.status.state === 'to-buy' && (
          <button
            className="button wide"
            type="button"
            onClick={async () => {
              await alreadyHave(week, line, need.itemKey);
              close();
            }}
          >
            <Icon name="home" /> I have this at home
          </button>
        )}
        <button
          className="button wide danger"
          type="button"
          onClick={() => {
            void remove(line);
            close();
          }}
        >
          <Icon name="bin" /> Delete from this list
        </button>
      </div>
    </Sheet>
  );
}

/** A recipe that needs the item, or something typed by hand, which can be changed here. */
function UsedIn({ source: s, removed }: { source: Source; removed: () => void }) {
  const [text, setText] = useState<string | null>(null);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    await changeManualItem(s.manualId!, text!);
    setText(null);
  };
  if (text !== null) {
    return (
      <li>
        <form className="add" onSubmit={save}>
          <input
            autoFocus
            aria-label="Item and amount"
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
            enterKeyHint="done"
          />
          <button className="button primary" type="submit" disabled={!text.trim()}>
            Save
          </button>
        </form>
      </li>
    );
  }
  return (
    <li>
      <span>
        {s.kind === 'hand' ? `Added by hand: ${s.name}` : `${s.name}, ${dayName(s.date!)}`}
        <small>{s.amount !== null && s.unit ? formatQuantity(s.amount, s.unit) : 'No amount'}</small>
      </span>
      {s.manualId && (
        <span className="row-choices">
          <button className="button small" type="button" onClick={() => setText(s.name)}>
            Change
          </button>
          <button
            className="button small"
            type="button"
            onClick={() => {
              void removeManualItem(s.manualId!);
              removed();
            }}
          >
            Remove
          </button>
        </span>
      )}
    </li>
  );
}
