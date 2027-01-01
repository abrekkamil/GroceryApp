import { useState } from 'react';
import { Empty, Header, WeekPicker } from '../components/controls';
import { FindSheet } from '../components/FindSheet';
import { Icon } from '../components/Icon';
import { ItemSheet, openItem, type OpenItem } from '../components/ItemSheet';
import { Basket, ByAisle, inShopOrder, isTicked, ItemRow } from '../components/ListRows';
import { SpendingCard } from '../components/SpendingCard';
import { moveToDetailed, tick } from '../data/lists';
import { saveSetting, type Settings } from '../data/store';
import { formatMoney } from '../domain/format';
import type { Row } from '../domain/rows';
import { storeById, storesIn } from '../domain/stores';
import type { Country } from '../domain/types';
import { useRowActions } from './useRowActions';
import { useWeekList } from './useWeekList';

interface Props {
  week: string;
  setWeek: (week: string) => void;
  settings: Settings;
}

/** Not a store, but the way to the list of them. */
const MORE = 'more';

const costOf = (row: Row) => row.costs[row.storeId] ?? null;

/** The detailed list: which product, from which store, at what price. */
export function DetailedScreen({ week, setWeek, settings }: Props) {
  const { country } = settings;
  const list = useWeekList(week, settings);
  const [hideTicked, setHideTicked] = useState(false);
  const [onlyUnpriced, setOnlyUnpriced] = useState(false);
  const [open, setOpen] = useState<OpenItem | null>(null);
  const [finding, setFinding] = useState(false);
  const { got, remove, toast } = useRowActions(week, country);

  const shopping = inShopOrder(list?.shopping ?? [], country);
  const ticked = shopping.filter(isTicked).length;
  const unpriced = list?.unpriced ?? 0;
  const filtered = onlyUnpriced && unpriced > 0;
  const visible = shopping.filter((r) => !(hideTicked && isTicked(r)) && !(filtered && costOf(r) !== null));
  const waiting = (list?.quick ?? []).filter((r) => !isTicked(r));
  const stores = (list?.storeIds ?? []).filter((id) => shopping.some((r) => r.storeId === id));

  const show = (row: Row) => (
    <ItemRow
      key={row.line.key}
      row={row}
      country={country}
      priced
      tick={() => void tick(week, row)}
      open={(price) => setOpen(openItem(row, price))}
      got={() => void got(row)}
      remove={() => remove(row.line)}
    />
  );
  const moveAll = () => void moveToDetailed(week, waiting.map((r) => r.itemKey));

  return (
    <>
      <Header title="Detailed list">
        <a className="icon-button" href="#/spending" aria-label="Receipts and spending">
          <Icon name="receipt" />
        </a>
      </Header>
      <WeekPicker week={week} setWeek={setWeek} />

      <section className="hero" aria-label="Total">
        <div className="hero-pickers">
          <label className="pill-select">
            <span className="visually-hidden">Store</span>
            <select
              value={list?.storeId ?? ''}
              onChange={(e) => {
                if (e.target.value === MORE) location.hash = '#/settings/stores';
                else void saveSetting('store', { ...settings.store, [country]: e.target.value });
              }}
            >
              {storesIn(country)
                .filter((s) => list?.storeIds.includes(s.id))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              <option value={MORE}>Choose your stores</option>
            </select>
          </label>
          <label className="pill-select">
            <span className="visually-hidden">Country</span>
            <select value={country} onChange={(e) => void saveSetting('country', e.target.value as Country)}>
              <option value="UK">UK</option>
              <option value="IT">Italy</option>
            </select>
          </label>
        </div>
        <p className="hero-total">{formatMoney(list?.total ?? 0, country)}</p>
        <div
          className="progress"
          role="progressbar"
          aria-label="Items bought"
          aria-valuenow={ticked}
          aria-valuemin={0}
          aria-valuemax={shopping.length}
        >
          <span style={{ width: `${shopping.length ? (ticked / shopping.length) * 100 : 0}%` }} />
        </div>
        <dl className="hero-facts">
          <div>
            <dt>Left to buy</dt>
            <dd>{formatMoney(list?.left ?? 0, country)}</dd>
          </div>
          <div>
            <dt>In the basket</dt>
            <dd>
              {ticked} of {shopping.length}
            </dd>
          </div>
          <div>
            <dt>{shopping.some((r) => r.rate && costOf(r) === null) ? 'No price or amount' : 'No price'}</dt>
            <dd>{unpriced}</dd>
          </div>
        </dl>
      </section>

      <button className="find-button" type="button" disabled={!list} onClick={() => setFinding(true)}>
        <Icon name="search" /> Find a product, e.g. banana
      </button>

      {list && shopping.length > 0 && list.storeIds.length > 1 && (
        <a className="card link-card" href="#/compare">
          <Icon name="prices" />
          <span>
            {list.comparison.cheapest.length > 0
              ? `Cheapest: ${list.comparison.cheapest.map((id) => storeById.get(id)!.name).join(' and ')}`
              : 'Compare stores'}
            <small>
              {list.comparison.shared} of {list.comparison.items} items can be compared
            </small>
          </span>
          <Icon name="next" />
        </a>
      )}

      {list && shopping.length === 0 && (
        <Empty picture="🏷️" title="Nothing here yet">
          {waiting.length > 0 ? (
            <>
              <p>
                {waiting.length} {waiting.length === 1 ? 'item is' : 'items are'} waiting on your quick list.
              </p>
              <button className="button primary" type="button" onClick={moveAll}>
                Move {waiting.length === 1 ? 'it' : `all ${waiting.length}`} here
              </button>
            </>
          ) : (
            <p>Find a product above and choose which store to buy it from. Its price is added to the total.</p>
          )}
        </Empty>
      )}

      {shopping.length > 0 && (ticked > 0 || unpriced > 0) && (
        <div className="basket">
          <Basket week={week} rows={shopping} hidden={hideTicked} hide={setHideTicked} />
          {unpriced > 0 && (
            <button className="button" type="button" aria-pressed={filtered} onClick={() => setOnlyUnpriced(!filtered)}>
              {filtered ? 'Show all items' : `Show the ${unpriced} not counted`}
            </button>
          )}
        </div>
      )}

      {shopping.length > 0 && <p className="hint">Swipe right when you have it, or left to delete it.</p>}

      {stores.length > 1 ? (
        stores.map((id) => {
          const here = visible.filter((r) => r.storeId === id);
          if (here.length === 0) return null;
          const sum = shopping.filter((r) => r.storeId === id).reduce((all, r) => all + (costOf(r) ?? 0), 0);
          return (
            <section key={id} className="group">
              <h2 className="store-heading">
                <span className="store-badge" data-store={id} aria-hidden="true">
                  {storeById.get(id)!.name.charAt(0)}
                </span>
                {storeById.get(id)!.name} <span>{here.length}</span>
                <strong>{formatMoney(sum, country)}</strong>
              </h2>
              <ul className="card rows">{here.map(show)}</ul>
            </section>
          );
        })
      ) : (
        <ByAisle rows={visible}>{show}</ByAisle>
      )}

      {shopping.length > 0 && waiting.length > 0 && (
        <a className="card link-card" href="#/list">
          <Icon name="list" />
          <span>
            {waiting.length} more on your quick list
            <small>Tap to choose products for them</small>
          </span>
          <Icon name="next" />
        </a>
      )}
      <SpendingCard country={country} />

      {list && finding && (
        <FindSheet list={list} week={week} country={country} close={() => setFinding(false)} />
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
