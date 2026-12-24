import { useMemo, useRef, useState } from 'react';
import { addPicked, moveToDetailed, pick } from '../data/lists';
import { changeManualItem } from '../data/store';
import { findProducts } from '../domain/choices';
import type { ListLine } from '../domain/combine';
import { formatAmount } from '../domain/format';
import { itemKeyOf } from '../domain/home';
import { parseLine } from '../domain/parse';
import type { Row } from '../domain/rows';
import { storeById } from '../domain/stores';
import type { Country } from '../domain/types';
import type { ShownList } from '../screens/useWeekList';
import { namesFor } from './controls';
import { Icon } from './Icon';
import { ProductChoices } from './ProductChoices';
import { Sheet } from './Sheet';
import { Tile } from './Tile';

interface Entry {
  itemKey: string;
  line: ListLine;
  /** What to add, or null when it is on the week's list and only has to be moved. */
  text: string | null;
  /** The same thing, on the list already. */
  row: Row | undefined;
}

/** Type "banana", see the bananas of every store, choose one. Stays open for the next. */
export function FindSheet(props: { list: ShownList; week: string; country: Country; close: () => void }) {
  const { list, week, country, close } = props;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const searching = query.trim() !== '';

  const found = useMemo(() => findProducts(query, list.ingredients), [query, list.ingredients]);
  const typed = parseLine(query, list.ingredients.matcher);
  // "bana" is on its way to banana, but "avocado oil" is not avocado.
  const known =
    !searching ||
    typed.ingredientId !== null ||
    found.some(({ line }) => [line.nameEn, line.nameIt].some((n) => n?.toLowerCase().startsWith(typed.name.toLowerCase())));
  const entries: Entry[] = searching
    ? found.map(({ line, text }) => {
        const itemKey = itemKeyOf(line.key);
        const row = list.rows.find((r) => r.itemKey === itemKey && r.status.state === 'to-buy');
        return { itemKey, line, text: row && line.amount === null ? null : text, row };
      })
    : list.quick
        .filter((r) => r.status.state === 'to-buy')
        .map((row) => ({ itemKey: row.itemKey, line: row.line, text: null, row }));
  const shown = open ?? (searching ? entries[0]?.line.key : null);

  const done = (text: string) => {
    setMessage(text);
    setOpen(null);
    if (!searching) return;
    setQuery('');
    field.current?.focus();
  };
  const choose = async (entry: Entry, name: string, choice: { storeId: string; productId: string | null } | null) => {
    // "4 milk" says how much of the "milk" already written down, rather than asking for more.
    const bare = entry.row?.line.sources.find((s) => s.manualId && s.amount === null);
    if (entry.text !== null && bare) await changeManualItem(bare.manualId!, entry.text);
    if (entry.text !== null && !bare) await addPicked(week, entry.text, choice);
    else if (choice) await pick(week, entry.itemKey, choice.storeId, choice.productId);
    else await moveToDetailed(week, [entry.itemKey]);
    done(`${name} is on your detailed list${choice ? `, from ${storeById.get(choice.storeId)!.name}` : ''}.`);
  };

  return (
    <Sheet tall close={close} title="Find a product">
      <div className="search">
        <Icon name="search" />
        <input
          ref={field}
          data-first
          type="search"
          aria-label="Search products"
          placeholder="Such as banana, or 6 bananas"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(null);
            setMessage('');
          }}
          autoComplete="off"
          enterKeyHint="search"
        />
      </div>
      <p className={message ? 'good' : 'visually-hidden'} role="status">
        {message}
      </p>

      {!searching && entries.length > 0 && <h3>On your quick list</h3>}
      {!searching && entries.length === 0 && (
        <p className="hint">Type a product to see what each store has, with the price where it is known.</p>
      )}
      {entries.length > 0 && (
        <ul className="found">
          {entries.map((entry) => {
            const { line, row } = entry;
            const [name, second] = namesFor(line.nameEn, line.nameIt, country);
            const isOpen = shown === line.key;
            const need = entry.text === null && row ? row.need : { ...line, itemKey: entry.itemKey };
            const have = row && entry.text !== null ? formatAmount(row.line) : '';
            return (
              <li key={line.key}>
                <button
                  type="button"
                  className="row-main"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? '' : line.key)}
                >
                  <Tile id={line.ingredientId} aisle={line.aisle} />
                  <span className="row-text">
                    <span className="name">{name}</span>
                    {second && <span className="from">{second}</span>}
                    <span className="from">
                      {formatAmount(entry.text === null && row ? row.line : line)}
                      {have && `, on top of the ${have} on your list`}
                    </span>
                  </span>
                  <Icon name="next" />
                </button>
                {isOpen && (
                  <>
                    <ProductChoices
                      name={line.nameEn}
                      need={need}
                      storeIds={list.storeIds}
                      country={country}
                      prices={list.prices}
                      ingredient={list.ingredients.byId.get(line.ingredientId ?? '')}
                      current={
                        row?.detailed ? { storeId: row.storeId, productId: row.quote?.product.id ?? null } : null
                      }
                      choose={(storeId, productId) => void choose(entry, name, { storeId, productId })}
                    />
                    <button className="button small" type="button" onClick={() => void choose(entry, name, null)}>
                      Add without choosing
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!known && (
        <button
          className="button"
          type="button"
          onClick={async () => {
            await addPicked(week, query, null);
            done(`${query.trim()} is on your detailed list, without a price.`);
          }}
        >
          <Icon name="plus" /> Add "{query.trim()}" as it is
        </button>
      )}
    </Sheet>
  );
}
