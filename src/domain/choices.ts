import { combine, type ListLine } from './combine';
import { searchProducts } from './cookbook';
import { formatAsWritten } from './format';
import type { Matcher } from './match';
import { parseLine } from './parse';
import type { Need, Offer, PriceBook } from './pricing';
import type { Ingredient } from './types';

export interface Choice extends Offer {
  storeId: string;
}

export interface Choices {
  /** Cheapest first. */
  choices: Choice[];
  /** Stores with no price for it. */
  missing: string[];
  /** The cheapest, more than one in a tie. Null when there is nothing to compare. */
  best: { label: string; storeIds: string[]; productIds: string[] } | null;
}

/** What each store has for one thing. */
export function choicesFor(prices: PriceBook, storeIds: string[], need: Need): Choices {
  const choices = storeIds.flatMap((storeId) => prices.offers(storeId, need).map((o) => ({ ...o, storeId })));
  // Without an amount, a small pack costs less but is not better value.
  const unit = choices[0]?.perUnit?.unit;
  const byRate = need.amount === null && unit !== undefined && choices.every((c) => c.perUnit?.unit === unit);
  const value = (c: Choice) => (byRate ? c.perUnit!.pence : c.cost) ?? Number.MAX_SAFE_INTEGER;
  choices.sort((a, b) => value(a) - value(b) || (a.perUnit?.pence ?? 0) - (b.perUnit?.pence ?? 0));

  const comparable = choices.filter((c) => byRate || (need.amount !== null && c.cost !== null));
  const cheapest = comparable.filter((c) => value(c) === value(comparable[0]!));
  return {
    choices,
    missing: storeIds.filter((id) => !choices.some((c) => c.storeId === id)),
    best:
      comparable.length < 2
        ? null
        : {
            label: byRate && unit !== 'piece' ? `Cheapest per ${unit}` : byRate ? 'Cheapest each' : 'Cheapest',
            storeIds: cheapest.map((c) => c.storeId),
            productIds: cheapest.map((c) => c.product.id),
          },
  };
}

export interface Found {
  /** What goes on the list when it is chosen, such as "6 bananas". */
  text: string;
  /** The same for one kind of it, such as "6 Gala apples". */
  textFor: (kind: Ingredient) => string;
  /** How it would look on the list, with the amount worked out. */
  line: ListLine;
}

const FEW = 6;

/** Products for what the user is typing, with the amount they typed, if any. */
export function findProducts(
  query: string,
  { list, byId, matcher }: { list: Ingredient[]; byId: Map<string, Ingredient>; matcher: Matcher },
): Found[] {
  if (!query.trim()) return [];
  const typed = parseLine(query, matcher);
  const known = [typed.ingredientId, typed.suggestionId].flatMap((id) => byId.get(id ?? '') ?? []);
  const products = [...new Set([...known.slice(0, 1), ...searchProducts(typed.name || query, list), ...known])];
  return products.slice(0, FEW).flatMap((i) => {
    const amount = typed.amount === null || !typed.unit ? '' : `${formatAsWritten(typed.amount, typed.unit)} `;
    const textFor = (one: Ingredient) => `${amount}${one.en}`;
    const text = typed.ingredientId === i.id ? query.trim() : textFor(i);
    const item = { ...parseLine(text, matcher), ingredientId: i.id, id: 'new', week: '', updatedAt: 0, deletedAt: null };
    const [line] = combine({ recipes: [], items: [], meals: [], manual: [item], ingredients: byId });
    return line ? [{ text, textFor, line }] : [];
  });
}
