import type { ListLine } from './combine';
import { compareStores, type Comparison } from './compare';
import { homeForAll, itemKeyOf, type StockItem } from './home';
import { kindsOf } from './ingredients';
import { totals, type Need, type PriceBook, type Quote, type Rate } from './pricing';
import { applyStatus, type LineStatus } from './status';
import type { StatusState } from './types';

/** One line of the list with everything the screen shows about it. */
export interface Row {
  /** Named after the kind chosen for it, if there is one. */
  line: ListLine;
  /** The item the line is about. What to buy and price is `need.itemKey`, which can be a kind of it. */
  itemKey: string;
  /** The kind chosen, such as "apple-gala". Null means any. */
  kind: string | null;
  status: LineStatus;
  /** How much of it is at home, in the line's unit. */
  atHome: number;
  /** What to price: what is still to buy, or what was bought. */
  need: Need;
  /** On the detailed list. Otherwise it is on the quick one. */
  detailed: boolean;
  /** Where it will be bought: the store chosen for it, or the one being shopped at. */
  storeId: string;
  /** The price at that store. */
  quote: Quote | null;
  /** The price per kilo there, when the cost is not known because the amount is missing. */
  rate: Rate | null;
  /** Cost of the whole line at each store. Null where there is no price. */
  costs: Record<string, number | null>;
  /** False when those costs are for packs of different sizes, so they say nothing about which is cheaper. */
  alike: boolean;
  /** Stores where that cost is an offer or card price. */
  onOffer: string[];
}

export interface WeekList {
  rows: Row[];
  /** Lines on the quick list, bought or not. */
  quick: Row[];
  /** Lines on the detailed list, bought or not. The money is about these. */
  shopping: Row[];
  total: number;
  left: number;
  unpriced: number;
  comparison: Comparison;
}

export function buildWeekList(input: {
  lines: ListLine[];
  statuses: Map<string, { state: StatusState; amount: number | null }>;
  stock: Map<string, StockItem>;
  detailed: { get(itemKey: string): { on: boolean; storeId: string | null; kind?: string | null } | undefined };
  prices: PriceBook;
  storeId: string;
  storeIds: string[];
}): WeekList {
  const { prices, storeIds } = input;
  const kindFor = (itemKey: string) => kindsOf(itemKey).find((k) => k.id === input.detailed.get(itemKey)?.kind);
  const homes = homeForAll(input.lines, input.stock, (itemKey) => kindFor(itemKey)?.id ?? itemKey);

  const rows = input.lines.map((line): Row => {
    const home = homes.get(line.key)!;
    const status = applyStatus(line, input.statuses.get(line.key), home);
    const itemKey = itemKeyOf(line.key);
    const kind = kindFor(itemKey);
    const wanted = kind?.id ?? itemKey;
    const place = input.detailed.get(itemKey);
    const storeId = place?.storeId && storeIds.includes(place.storeId) ? place.storeId : input.storeId;
    const want = (amount: number | null): Need => ({ itemKey: wanted, amount, unit: line.unit });
    const bought = want(status.already || line.amount);
    const need = status.state === 'bought' ? bought : want(status.remaining);

    const costAt = (id: string): number | null => {
      const now = prices.quote(id, need)?.cost ?? null;
      if (now === null || status.state === 'bought' || status.already === 0) return now;
      const before = prices.quote(id, bought)?.cost ?? null;
      return before === null ? null : now + before;
    };
    const quotes = storeIds.flatMap((id) => prices.quote(id, need) ?? []);
    const quote = prices.quote(storeId, need);
    const chosen = prices.choiceFor(storeId, wanted);
    const offers = quote ? [] : prices.offers(storeId, need);
    return {
      line: kind ? { ...line, ingredientId: kind.id, nameEn: kind.en, nameIt: kind.it } : line,
      itemKey,
      kind: kind?.id ?? null,
      detailed: place?.on ?? false,
      storeId,
      status,
      atHome: home.measured,
      need,
      quote,
      rate: (offers.find((o) => o.product.id === chosen) ?? offers[0])?.perUnit ?? null,
      costs: Object.fromEntries(storeIds.map((id) => [id, costAt(id)])),
      alike: need.amount !== null || new Set(quotes.map((q) => `${q.product.packSize} ${q.product.packUnit}`)).size < 2,
      onOffer: storeIds.filter((id) => (prices.quote(id, need)?.price.type ?? 'normal') !== 'normal'),
    };
  });

  const listed = rows.filter((r) => r.status.state === 'to-buy' || r.status.state === 'bought');
  const shopping = listed.filter((r) => r.detailed);
  return {
    rows,
    quick: listed.filter((r) => !r.detailed),
    shopping,
    ...totals(
      shopping.map((r) => {
        const cost = r.costs[r.storeId] ?? null;
        return { cost, left: r.status.state === 'to-buy' && cost !== null ? r.quote!.cost : cost && 0 };
      }),
    ),
    comparison: compareStores(
      shopping.map((r) => ({ key: r.line.key, costs: r.costs, alike: r.alike })),
      storeIds,
    ),
  };
}

/** How much a tick means was bought: whole packs when the pack is known. */
export function amountBought({ line, status, quote }: Row): number | null {
  if (line.unit === null || status.remaining === null) return null;
  if (quote && quote.product.packSize !== null && quote.buys !== null) return status.already + quote.buys;
  // A new bottle of oil is more than the two spoonfuls the recipe needs.
  if (line.cupboard) return null;
  const whole = line.unit !== 'g' && line.unit !== 'ml';
  return status.already + (whole ? Math.ceil(status.remaining - 1e-6) : status.remaining);
}

/** The cheapest stores for one item, or none when no store has a price. */
export function cheapestFor(costs: Record<string, number | null>): { storeIds: string[]; cost: number } | null {
  const priced = Object.entries(costs).filter((c): c is [string, number] => c[1] !== null);
  if (priced.length === 0) return null;
  const cost = Math.min(...priced.map(([, c]) => c));
  return { cost, storeIds: priced.filter(([, c]) => c === cost).map(([id]) => id) };
}
