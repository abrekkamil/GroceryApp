import { useState } from 'react';
import { Empty, storeNames, WeekPicker } from '../components/controls';
import { ItemSheet, openItem, type OpenItem } from '../components/ItemSheet';
import { inShopOrder, nameOf } from '../components/ListRows';
import { Tile } from '../components/Tile';
import { shopAt } from '../data/lists';
import type { Settings } from '../data/store';
import { formatMoney } from '../domain/format';
import { cheapestFor } from '../domain/rows';
import { storeById } from '../domain/stores';
import { useRowActions } from './useRowActions';
import { useWeekList } from './useWeekList';

interface Props {
  week: string;
  setWeek: (week: string) => void;
  settings: Settings;
}

/** What the whole detailed list would cost at each store. */
export function CompareScreen({ week, setWeek, settings }: Props) {
  const { country } = settings;
  const list = useWeekList(week, settings);
  const [open, setOpen] = useState<OpenItem | null>(null);
  const { remove, toast } = useRowActions(week, country);
  const names = (keys: string[]) =>
    keys.map((key) => nameOf(list!.shopping.find((r) => r.line.key === key)!.line, country)[0]).join(', ');
  const comparison = list?.comparison;

  return (
    <>
      <header className="top">
        <h1>Compare stores</h1>
        <a className="button small" href="#/detailed">
          Done
        </a>
      </header>
      <WeekPicker week={week} setWeek={setWeek} />

      {list && list.shopping.length === 0 && (
        <Empty picture="🏷️" title="Nothing to compare yet">
          <p>Once your detailed list has items, you can see here which store is cheapest.</p>
          <a className="button primary" href="#/detailed">
            Open the detailed list
          </a>
        </Empty>
      )}

      {list && comparison && list.shopping.length > 0 && (
        <>
          <section className="group">
            <h2 className="visually-hidden">Totals</h2>
            <p className="hint">
              {comparison.shared > 0
                ? `Totals for the ${comparison.shared} of ${comparison.items} items that can be compared at every store.`
                : 'No item can be compared at every store yet.'}
              {comparison.cheapest.length === 0 &&
                list.storeIds.length > 1 &&
                ' That is too few to name the cheapest store.'}
            </p>
            {comparison.unlike.length > 0 && (
              <p className="hint">
                Left out until you say how much you need, because the packs differ in size: {names(comparison.unlike)}.
              </p>
            )}
            <ul className="compare">
              {comparison.stores.map((s) => {
                const store = storeById.get(s.storeId)!;
                const current = list.shopping.every((r) => r.storeId === s.storeId);
                const out = comparison.unpriced.includes(s.storeId);
                return (
                  <li key={s.storeId} className={current ? 'card current' : 'card'}>
                    <div className="compare-head">
                      <span className="store-badge" data-store={s.storeId} aria-hidden="true">
                        {store.name.charAt(0)}
                      </span>
                      <span className="name">{store.name}</span>
                      {comparison.cheapest.includes(s.storeId) && <span className="badge">Cheapest</span>}
                      <strong>{comparison.shared > 0 && !out ? formatMoney(s.cost, country) : 'No total'}</strong>
                    </div>
                    {out ? (
                      <p className="from">Left out, because nothing on your list has a price here yet</p>
                    ) : s.missing.length > 0 ? (
                      <details>
                        <summary>
                          {s.missing.length} {s.missing.length === 1 ? 'item has' : 'items have'} no price here
                        </summary>
                        <p className="from">{names(s.missing)}</p>
                      </details>
                    ) : (
                      <p className="from">Every item has a price here</p>
                    )}
                    {current ? (
                      <p className="from">Used for your whole list now</p>
                    ) : (
                      <button
                        className="button small"
                        type="button"
                        onClick={() => void shopAt(week, country, s.storeId)}
                      >
                        Buy everything at {store.name}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            <a className="button small" href="#/settings/stores">
              Choose your stores
            </a>
          </section>

          <section className="group">
            <h2>Where each item is cheapest</h2>
            <ul className="card rows">
              {inShopOrder(list.shopping, country).map((row) => {
                const best = cheapestFor(row.costs);
                const cheapest = row.alike ? best : null;
                return (
                  <li key={row.line.key} className="row">
                    <button type="button" className="row-main" onClick={() => setOpen(openItem(row))}>
                      <Tile id={row.line.ingredientId} aisle={row.line.aisle} />
                      <span className="row-text">
                        <span className="name">{nameOf(row.line, country)[0]}</span>
                        <span className={cheapest ? 'good' : 'from'}>
                          {cheapest
                            ? storeNames(row, cheapest.storeIds).join(', ')
                            : best || row.rate
                              ? 'Say how much you need to compare'
                              : 'No price at any store'}
                        </span>
                      </span>
                      <span className={cheapest ? 'row-price' : 'row-price none'}>
                        {cheapest ? formatMoney(cheapest.cost, country) : best || row.rate ? 'Add amount' : 'Add price'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <p className="hint">
            Online prices are used for 14 days, and were not checked on a shelf. Those at Unicoop
            Firenze are read again in its online shop every week. The others were found once, on
            23 December 2026: Coop prices at Unicoop Etruria, and Eurospin prices in its national flyer.
          </p>
        </>
      )}

      {list && open && (
        <ItemSheet
          key={open.key}
          open={open}
          list={list}
          week={week}
          country={country}
          priced
          remove={remove}
          close={() => setOpen(null)}
        />
      )}
      {toast}
    </>
  );
}
