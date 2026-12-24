import { useState } from 'react';
import { AddForm, Empty, Header, WeekPicker } from '../components/controls';
import { Icon } from '../components/Icon';
import { ItemSheet, openItem, type OpenItem } from '../components/ItemSheet';
import { amountText, Basket, ByAisle, inShopOrder, isTicked, ItemRow, nameOf } from '../components/ListRows';
import { SharingLink } from '../components/SharingLink';
import { Tile } from '../components/Tile';
import { haveAtHome } from '../data/home';
import { moveToDetailed, tick } from '../data/lists';
import { addManualItems, setStatus, type Settings } from '../data/store';
import type { ListLine } from '../domain/combine';
import { useWeekList } from './useWeekList';

interface Props {
  week: string;
  setWeek: (week: string) => void;
  settings: Settings;
}

/** The quick list: write things down before they are forgotten, without a store or a price. */
export function ListScreen({ week, setWeek, settings }: Props) {
  const { country } = settings;
  const list = useWeekList(week, settings);
  const [hideTicked, setHideTicked] = useState(false);
  const [open, setOpen] = useState<OpenItem | null>(null);
  const [added, setAdded] = useState<{ week: string; itemKeys: string[] } | null>(null);

  const rows = inShopOrder(list?.rows ?? [], country);
  const quick = inShopOrder(list?.quick ?? [], country);
  const toBuy = quick.filter((r) => !isTicked(r));
  const visible = hideTicked ? toBuy : quick;
  const toCheck = rows.filter((r) => r.status.state === 'check');
  const atHome = rows.filter((r) => r.status.state === 'at-home');

  const names = (some: typeof rows) => some.map((r) => nameOf(r.line, country)[0]).join(', ');
  const justAdded = rows.filter((r) => added?.week === week && added.itemKeys.includes(r.itemKey));
  const elsewhere = names(justAdded.filter((r) => r.detailed && r.status.state !== 'at-home'));
  const hadIt = names(justAdded.filter((r) => r.status.state === 'at-home'));

  const need = (line: ListLine) => void setStatus(week, line.key, 'to-buy', null);
  const have = async (line: ListLine) => {
    // Cupboard items are kept as "some", not as the spoonful a recipe needs.
    await haveAtHome({
      ...line,
      name: line.nameEn,
      key: line.key.replace(/:[^:]*$/, ':none'),
      amount: null,
      unit: null,
    });
    await setStatus(week, line.key, 'none', null);
  };

  return (
    <>
      <Header title="Quick list">
        <SharingLink />
        <a className="icon-button" href="#/spending" aria-label="Receipts and spending">
          <Icon name="receipt" />
        </a>
      </Header>
      <WeekPicker week={week} setWeek={setWeek} />
      <AddForm
        label="Add an item"
        placeholder="Such as 2 milk"
        add={async (text) => setAdded({ week, itemKeys: await addManualItems(week, text) })}
      />
      <div role="status">
        {elsewhere && <p className="good">Added to your detailed list, where you already have it: {elsewhere}.</p>}
        {hadIt && <p className="good">You have this at home: {hadIt}. See "Already at home" below.</p>}
      </div>

      {list && quick.length === 0 && toCheck.length === 0 && (
        <Empty picture="🧺" title={list.shopping.length > 0 ? 'All moved to the detailed list' : 'Nothing here yet'}>
          <p>Write things down here before you forget them. Recipes you plan add their ingredients here too.</p>
          <a className="button primary" href={list.shopping.length > 0 ? '#/detailed' : '#/week'}>
            {list.shopping.length > 0 ? 'Open the detailed list' : 'Plan the week'}
          </a>
        </Empty>
      )}

      {quick.length > 0 && (
        <>
          <div className="basket">
            <Basket week={week} rows={quick} hidden={hideTicked} hide={setHideTicked} />
            {toBuy.length > 0 && (
              <button
                className="button"
                type="button"
                onClick={async () => {
                  await moveToDetailed(week, toBuy.map((r) => r.itemKey));
                  window.location.hash = '#/detailed';
                }}
              >
                Move {toBuy.length === 1 ? 'it' : `all ${toBuy.length}`} to detailed <Icon name="next" />
              </button>
            )}
          </div>
          <p className="hint">Tap an item to choose a store and product for it.</p>
        </>
      )}

      <ByAisle rows={visible}>
        {(row) => (
          <ItemRow
            key={row.line.key}
            row={row}
            country={country}
            priced={false}
            tick={() => void tick(week, row)}
            open={() => setOpen(openItem(row))}
          />
        )}
      </ByAisle>

      {toCheck.length > 0 && (
        <section className="group">
          <h2>
            Check the cupboard <span>{toCheck.length}</span>
          </h2>
          <p className="hint">These cost nothing until you tap "Need it".</p>
          <ul className="card rows">
            {toCheck.map(({ line }) => {
              const [name, second] = nameOf(line, country);
              return (
                <li key={line.key} className="row">
                  <Tile id={line.ingredientId} aisle={line.aisle} />
                  <div className="row-text">
                    <span className="name">{name}</span>
                    {second && <span className="from">{second}</span>}
                    <span className="from">{amountText(line) || 'To taste'}</span>
                  </div>
                  <div className="row-choices">
                    <button className="button small" type="button" onClick={() => void have(line)}>
                      Have it
                    </button>
                    <button className="button small" type="button" onClick={() => need(line)}>
                      Need it
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {atHome.length > 0 && (
        <details className="group">
          <summary>
            Already at home <span>{atHome.length}</span>
          </summary>
          <ul className="card rows">
            {atHome.map(({ line }) => (
              <li key={line.key} className="row">
                <Tile id={line.ingredientId} aisle={line.aisle} />
                <div className="row-text">
                  <span className="name">{nameOf(line, country)[0]}</span>
                  <span className="from">{amountText(line) || 'To taste'}</span>
                </div>
                <button className="button small" type="button" onClick={() => need(line)}>
                  Buy anyway
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {list && open && (
        <ItemSheet key={open.key} open={open} list={list} week={week} country={country} close={() => setOpen(null)} />
      )}
    </>
  );
}
