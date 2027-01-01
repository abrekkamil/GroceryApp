import { kindsOf } from './ingredients';
import type { Unit } from './types';
import { addDays } from './week';

export type PriceType = 'normal' | 'offer' | 'loyalty';

export interface Product {
  id: string;
  storeId: string;
  /** An ingredient id, or "name=..." for something not in the ingredient list. */
  itemKey: string;
  name: string;
  ownBrand: boolean;
  /** Null when the user typed a price without a size. */
  packSize: number | null;
  packUnit: Unit;
  /** Sold by weight: the price is for 1 kg, 1 litre or 1 piece. */
  loose: boolean;
  /** What one typically weighs, for things sold by weight but listed in pieces, or the other way round. */
  gPerPiece?: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Price {
  id: string;
  productId: string;
  /** Pence or cents, so sums are exact. */
  pence: number;
  type: PriceType;
  source: 'user' | 'online';
  /** The day it was seen, YYYY-MM-DD. */
  seenOn: string;
  /** The last day of an offer, when known. */
  validTo: string | null;
  /** Different places gave different prices for it. */
  unsure?: boolean;
  /** The receipt it was read from. */
  receiptId?: string;
  /** Found online a single time, and not looked up again. */
  once?: true;
  createdAt: number;
}

export interface ProductChoice {
  storeId: string;
  itemKey: string;
  productId: string;
}

export interface Need {
  itemKey: string;
  amount: number | null;
  unit: Unit | null;
}

export interface Quote {
  product: Product;
  price: Price;
  cost: number;
  /** Null for loose goods. */
  packs: number | null;
  /** How much that buys, when known. */
  buys: number | null;
  /** The user's own price, over 30 days old. */
  old: boolean;
}

/** A product with a price today, even when it is not known what the amount needed would cost. */
export interface Offer extends Omit<Quote, 'cost'> {
  cost: number | null;
  perUnit: Rate | null;
}

/** A price that can be compared between packs of different sizes. */
export interface Rate {
  pence: number;
  unit: 'kg' | 'l' | 'piece';
}

/** An online price is used for less than this many days. */
const ONLINE_DAYS = 14;
/** An offer with no end date is used for this many days. */
const OFFER_DAYS = 7;
/** The user is asked to confirm their own price after this many days. */
const CONFIRM_DAYS = 30;

type Tier = 'mine' | 'online' | 'mine-old';
const TIERS: Tier[] = ['mine', 'online', 'mine-old'];

export class PriceBook {
  private products = new Map<string, Product[]>();
  private prices = new Map<string, Price[]>();
  private choices = new Map<string, string>();
  private cards: Set<string>;
  private today: string;

  constructor(input: {
    products: Product[];
    prices: Price[];
    choices: ProductChoice[];
    /** Stores whose loyalty card the user has turned on. */
    cards: string[];
    today: string;
  }) {
    this.cards = new Set(input.cards);
    this.today = input.today;
    for (const p of input.products) if (!p.deletedAt) push(this.products, `${p.storeId}|${p.itemKey}`, p);
    for (const p of input.prices) push(this.prices, p.productId, p);
    for (const c of input.choices) this.choices.set(`${c.storeId}|${c.itemKey}`, c.productId);
  }

  /** The cost of an item at a store, or null when there is no price to use. */
  quote(storeId: string, need: Need): Quote | null {
    const products = this.at(storeId, need.itemKey);
    const chosen = products.find((p) => p.id === this.choiceFor(storeId, need.itemKey));
    return this.best(chosen ? [chosen] : products, need);
  }

  /** Every product at the store that has a price today. */
  offers(storeId: string, need: Need): Offer[] {
    return this.at(storeId, need.itemKey).flatMap((product) => {
      for (const tier of TIERS) {
        const price = this.priceNow(product, tier);
        if (!price) continue;
        const cost = costOf(product, price.pence, need) ?? { cost: null, packs: null, buys: null };
        return [{ product, price, ...cost, old: tier === 'mine-old', perUnit: rateOf(product, price.pence) }];
      }
      return [];
    });
  }

  /** How many things have a price at the store today. */
  pricedAt(storeId: string): number {
    return [...this.products].filter(
      ([key, products]) =>
        key.startsWith(`${storeId}|`) && products.some((p) => TIERS.some((tier) => this.priceNow(p, tier) !== null)),
    ).length;
  }

  /** Whether one of the stores has prices that keep coming: the user's own, or those read every week. */
  keptUpAt(storeIds: string[]): boolean {
    return [...this.products].some(
      ([key, products]) =>
        storeIds.some((id) => key.startsWith(`${id}|`)) &&
        products.some((p) =>
          TIERS.some((tier) => {
            const price = this.priceNow(p, tier);
            return price !== null && !price.once;
          }),
        ),
    );
  }

  /** The last day a price was found online for the store, even if it is now too old to count. */
  foundOn(storeId: string): string | null {
    const days = [...this.products]
      .filter(([key]) => key.startsWith(`${storeId}|`))
      .flatMap(([, products]) => products.flatMap((p) => this.prices.get(p.id) ?? []))
      .filter((p) => p.source === 'online')
      .map((p) => p.seenOn);
    return days.sort().at(-1) ?? null;
  }

  choiceFor(storeId: string, itemKey: string): string | undefined {
    return this.choices.get(`${storeId}|${itemKey}`);
  }

  /** The last price seen, even if it is now too old to count. */
  lastSeen(storeId: string, itemKey: string): { product: Product; price: Price } | null {
    const all = this.at(storeId, itemKey).flatMap((product) =>
      (this.prices.get(product.id) ?? [])
        .filter((price) => price.type === 'normal')
        .map((price) => ({ product, price })),
    );
    return all.sort((a, b) => newestFirst(a.price, b.price))[0] ?? null;
  }

  /** The store's products for an item. When any kind will do, that is all of them. */
  private at(storeId: string, itemKey: string): Product[] {
    return [itemKey, ...kindsOf(itemKey).map((k) => k.id)].flatMap((id) => this.products.get(`${storeId}|${id}`) ?? []);
  }

  private best(products: Product[], need: Need): Quote | null {
    for (const tier of TIERS) {
      const quotes = products
        .map((product) => {
          const price = this.priceNow(product, tier);
          const cost = price && costOf(product, price.pence, need);
          return cost ? { product, price, ...cost, old: tier === 'mine-old' } : null;
        })
        .filter((q): q is Quote => q !== null);
      if (quotes.length === 0) continue;
      const ownBrand = quotes.filter((q) => q.product.ownBrand);
      return (ownBrand.length > 0 ? ownBrand : quotes).reduce((a, b) => (cheaper(b, a) ? b : a));
    }
    return null;
  }

  /** The lowest price that can be used today. The latest of each kind counts. */
  private priceNow(product: Product, tier: Tier): Price | null {
    const usable = (this.prices.get(product.id) ?? []).filter((p) => {
      if ((p.source === 'user') !== (tier !== 'online')) return false;
      if (p.type === 'loyalty' && !this.cards.has(product.storeId)) return false;
      if (p.type !== 'normal' && this.today > (p.validTo ?? addDays(p.seenOn, OFFER_DAYS))) return false;
      if (tier === 'online') return this.today < addDays(p.seenOn, ONLINE_DAYS);
      const old = this.today > addDays(p.seenOn, CONFIRM_DAYS);
      return old === (tier === 'mine-old');
    });
    const latest = (['normal', 'offer', 'loyalty'] as PriceType[])
      .map((type) => usable.filter((p) => p.type === type).sort(newestFirst)[0])
      .filter((p): p is Price => p !== undefined);
    return latest.length > 0 ? latest.reduce((a, b) => (b.pence < a.pence ? b : a)) : null;
  }
}

function push<T>(map: Map<string, T[]>, key: string, value: T) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

const newestFirst = (a: Price, b: Price) =>
  b.seenOn.localeCompare(a.seenOn) || b.createdAt - a.createdAt;

const perUnit = (q: Quote) => (q.product.packSize ? q.price.pence / q.product.packSize : Infinity);
const cheaper = (a: Quote, b: Quote) => a.cost < b.cost || (a.cost === b.cost && perUnit(a) < perUnit(b));

function rateOf({ loose, packSize, packUnit }: Product, pence: number): Rate | null {
  const unit = packUnit === 'g' ? 'kg' : packUnit === 'ml' ? 'l' : packUnit === 'piece' ? 'piece' : null;
  if (!unit) return null;
  if (loose) return { pence, unit };
  return packSize === null ? null : { pence: Math.round((pence / packSize) * (unit === 'piece' ? 1 : 1000)), unit };
}

/** "4 x 80 g" holds four tins. */
const tinsIn = ({ name }: Product) => Number(/(\d{1,2})\s?x\s?\d/i.exec(name)?.[1] ?? 1);

function costOf(
  product: Product,
  pence: number,
  { amount, unit }: Need,
): Pick<Quote, 'cost' | 'packs' | 'buys'> | null {
  if (product.loose && product.gPerPiece && unit === 'piece') {
    if (amount === null) return null;
    return { cost: Math.round((pence * amount * product.gPerPiece) / 1000), packs: null, buys: amount };
  }
  if (product.loose) {
    if (amount === null || unit !== product.packUnit) return null;
    const priced = unit === 'g' || unit === 'ml' ? 1000 : 1;
    return { cost: Math.round((pence * amount) / priced), packs: null, buys: amount };
  }
  // "2 packs" or "2 tins", of whatever size this product has.
  const counted = unit === 'pack' || unit === 'tin';
  if (counted && amount !== null && (product.packSize === null || product.packUnit !== unit)) {
    const each = unit === 'tin' ? tinsIn(product) : 1;
    const packs = Math.max(1, Math.ceil(amount / each - 1e-9));
    return { cost: packs * pence, packs, buys: packs * each };
  }
  // No size, or no amount in the recipe: one pack does it.
  if (product.packSize === null) return { cost: pence, packs: 1, buys: amount };
  if (amount === null) return { cost: pence, packs: 1, buys: product.packSize };
  // A bag of six apples, for a recipe that needs 300 g.
  const byWeight = unit === 'g' && product.packUnit === 'piece' && product.gPerPiece;
  if (unit !== product.packUnit && !byWeight) return null;
  const size = product.packSize * (byWeight || 1);
  const packs = Math.max(1, Math.ceil(amount / size - 1e-9));
  return { cost: packs * pence, packs, buys: packs * size };
}

/** Unpriced items add nothing to the total. They are counted beside it. */
export function totals(lines: { cost: number | null; left: number | null }[]) {
  return {
    total: lines.reduce((sum, l) => sum + (l.cost ?? 0), 0),
    left: lines.reduce((sum, l) => sum + (l.left ?? 0), 0),
    unpriced: lines.filter((l) => l.cost === null).length,
  };
}
