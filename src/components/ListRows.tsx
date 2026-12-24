import type { ReactNode } from 'react';
import { putAway } from '../data/home';
import type { ListLine } from '../domain/combine';
import { formatAmount, formatMoney, formatQuantity } from '../domain/format';
import { AISLES } from '../domain/ingredients';
import { cheapestFor, type Row } from '../domain/rows';
import type { Country } from '../domain/types';
import { namesFor, storeNames } from './controls';
import { Icon } from './Icon';
import { SwipeRow } from './SwipeRow';
import { Tile } from './Tile';

export const nameOf = (line: ListLine, country: Country) => namesFor(line.nameEn, line.nameIt, country);

export const isTicked = (row: Row): boolean => row.status.state === 'bought';

const ORDER = new Map(AISLES.map((a, n) => [a.id, n]));

/** In the order of the shop, then by name. */
export const inShopOrder = (rows: Row[], country: Country): Row[] =>
  [...rows].sort(
    (a, b) =>
      ORDER.get(a.line.aisle)! - ORDER.get(b.line.aisle)! ||
      nameOf(a.line, country)[0].localeCompare(nameOf(b.line, country)[0], 'en-GB'),
  );

export function amountText(line: ListLine): string {
  const amount = formatAmount(line);
  return line.plusExtra ? `${amount}, plus extra` : amount;
}

/** What can be done with the ticked items of one list. */
export function Basket(props: { week: string; rows: Row[]; hidden: boolean; hide: (hide: boolean) => void }) {
  const ticked = props.rows.filter(isTicked);
  if (ticked.length === 0) return null;
  return (
    <>
      <button
        className="button lime"
        type="button"
        onClick={async () => {
          await putAway(props.week, ticked.map((r) => r.line.key));
          window.location.hash = '#/home';
        }}
      >
        <Icon name="home" /> Put away {ticked.length} {ticked.length === 1 ? 'item' : 'items'}
      </button>
      <button className="button" type="button" onClick={() => props.hide(!props.hidden)}>
        {props.hidden ? 'Show ticked' : 'Hide ticked'}
      </button>
    </>
  );
}

/** Rows under a heading for each aisle. */
export function ByAisle({ rows, children }: { rows: Row[]; children: (row: Row) => ReactNode }) {
  return AISLES.map((aisle) => {
    const inAisle = rows.filter((r) => r.line.aisle === aisle.id);
    if (inAisle.length === 0) return null;
    return (
      <section key={aisle.id} className="group">
        <h2>
          {aisle.name} <span>{inAisle.length}</span>
        </h2>
        <ul className="card rows">{inAisle.map(children)}</ul>
      </section>
    );
  });
}

export function ItemRow(props: {
  row: Row;
  country: Country;
  /** The detailed list shows the product and its price. The quick list does not. */
  priced: boolean;
  tick: () => void;
  open: (price: boolean) => void;
  /** Swiped to the right: bought, or at home already. */
  got: () => void;
  /** Swiped to the left. */
  remove: () => Promise<void>;
}) {
  const { row, country, priced } = props;
  const { line, status, quote, rate } = row;
  const [name, second] = nameOf(line, country);
  const ticked = isTicked(row);
  const partly = !ticked && status.remaining !== line.amount && line.unit !== null && status.remaining !== null;
  const amount = partly ? formatQuantity(status.remaining!, line.unit!) : amountText(line);
  const from = [...new Set(line.sources.map((s) => (s.kind === 'hand' ? 'Added by hand' : s.name)))].join(', ');

  const cost = row.costs[row.storeId] ?? null;
  const best = priced && row.alike ? cheapestFor(row.costs) : null;
  const cheaper = !ticked && best && (cost === null || best.cost < cost) ? best : null;

  return (
    <SwipeRow
      className={ticked ? 'ticked' : ''}
      right={ticked ? { icon: 'back', text: 'Untick', act: props.got } : { icon: 'tick', text: 'Got it', act: props.got }}
      left={{ icon: 'bin', text: 'Delete', act: props.remove }}
    >
      <button type="button" className="row-main" aria-label={`Details of ${name}`} onClick={() => props.open(false)}>
        <Tile id={line.ingredientId} aisle={line.aisle} />
        <span className="row-text">
          <span className="name">{name}</span>
          {second && <span className="from">{second}</span>}
          {amount && <span className="amount">{amount}</span>}
          <span className="from">{priced && quote ? quote.product.name : from}</span>
          {partly && status.already > 0 && (
            <span className="good">{formatQuantity(status.already, line.unit!)} already bought</span>
          )}
          {partly && row.atHome > 0 && (
            <span className="good">{formatQuantity(row.atHome, line.unit!)} at home</span>
          )}
          {priced && rate && <span className="good">Add an amount to count it</span>}
          {cheaper && (
            <span className="good">
              {formatMoney(cheaper.cost, country)} at {storeNames(row, cheaper.storeIds).join(' or ')}
            </span>
          )}
        </span>
      </button>
      {priced && <Price row={row} name={name} country={country} open={props.open} />}
      <button
        type="button"
        className="tick"
        role="checkbox"
        aria-checked={ticked}
        aria-label={amount ? `${name}, ${amount}` : name}
        onClick={props.tick}
      >
        <span className="box">
          <Icon name="tick" />
        </span>
      </button>
    </SwipeRow>
  );
}

function Price(props: { row: Row; name: string; country: Country; open: (price: boolean) => void }) {
  const { row, name, country, open } = props;
  const { quote, rate } = row;
  const cost = row.costs[row.storeId] ?? null;
  if (cost === null && rate) {
    const money = formatMoney(rate.pence, country);
    const each = rate.unit === 'piece' ? 'each' : `per ${rate.unit}`;
    return (
      <button
        type="button"
        className="row-price"
        aria-label={`Price of ${name}: ${money} ${each}`}
        onClick={() => open(false)}
      >
        {money}
        <small>{each}</small>
      </button>
    );
  }
  if (cost === null) {
    return (
      <button type="button" className="row-price none" aria-label={`Add a price for ${name}`} onClick={() => open(true)}>
        Add price
      </button>
    );
  }
  const note = !quote
    ? ''
    : quote.old
      ? 'Check price'
      : quote.price.type !== 'normal'
        ? 'Offer'
        : quote.packs !== null && quote.packs > 1
          ? `${quote.packs} packs`
          : '';
  return (
    <button
      type="button"
      className="row-price"
      aria-label={`Price of ${name}: ${formatMoney(cost, country)}`}
      onClick={() => open(false)}
    >
      {formatMoney(cost, country)}
      {note && <small>{note}</small>}
    </button>
  );
}
