import type { Matcher } from './match';
import {
  difference,
  nameOnReceipt,
  parseReceipt,
  pricesOn,
  type Receipt,
  type ReceiptItem,
  type ReceiptPrice,
  type ReceiptRow,
} from './receipt';
import type { Country, Ingredient } from './types';

export interface ReviewItem extends ReceiptItem {
  ingredientId: string | null;
  suggestionId: string | null;
  ownBrand: boolean;
  /** Approved: its price will be saved. */
  save: boolean;
}

/** A receipt the user is checking. Nothing is saved until they say so. */
export interface Review extends Omit<Receipt, 'items' | 'country' | 'date'> {
  id: string;
  country: Country;
  date: string;
  items: ReviewItem[];
  /** The user has compared the prices with the paper. */
  checked: boolean;
}

type ById = ReadonlyMap<string, Ingredient>;

export function review(
  rows: ReceiptRow[],
  about: {
    id: string;
    country: Country;
    today: string;
    matcher: Matcher;
    byId: ById;
    /** Names the user has explained before. */
    learned: Map<string, string>;
  },
): Review {
  const receipt = parseReceipt(rows, about.today);
  return {
    ...receipt,
    id: about.id,
    country: receipt.country ?? about.country,
    date: receipt.date ?? about.today,
    checked: false,
    items: receipt.items.map((item) => approve({ ...item, ...nameOnReceipt(item.text, about.matcher, about.learned), save: false }, about.byId)),
  };
}

/** The price this line would save, or null when it has none. */
export function priceOf(item: ReviewItem, byId: ById): ReceiptPrice | null {
  const ingredient = byId.get(item.ingredientId ?? '');
  return ingredient ? pricesOn(item, ingredient) : null;
}

/** Only a clear price for a known amount is ticked for the user. */
function approve(item: ReviewItem, byId: ById): ReviewItem {
  const price = priceOf(item, byId);
  return { ...item, save: !item.doubt && price !== null && (price.loose || price.packSize !== null) };
}

export function changeItem(r: Review, index: number, change: Partial<ReviewItem>, byId: ById): Review {
  const items = r.items.map((item, n) => {
    if (n !== index) return item;
    const next = { ...item, ...change, doubt: change.pence === undefined && item.doubt };
    return change.save === undefined ? approve(next, byId) : next;
  });
  return settled({ ...r, items }, byId);
}

/** Once the sum is right, so is every price in it. */
export function settled(r: Review, byId: ById): Review {
  if (difference(r) !== 0 || r.items.some((i) => i.pence === null)) return r;
  return { ...r, items: r.items.map((i) => (i.doubt ? approve({ ...i, doubt: false }, byId) : i)) };
}

export const addLine = (r: Review): Review => ({
  ...r,
  items: [
    ...r.items,
    {
      row: -1, text: '', pence: null, discount: 0, card: false, count: 1, weight: null, pack: null, doubt: false,
      options: [], ingredientId: null, suggestionId: null, ownBrand: false, save: false,
    },
  ],
});

/** A sum that matches the total proves the prices. Otherwise the user has to look. */
export const trusted = (r: Review): boolean => r.checked || difference(r) === 0;

export const pricesToSave = (r: Review, byId: ById): number =>
  r.storeId && trusted(r) ? r.items.filter((i) => i.save && priceOf(i, byId)).length : 0;
