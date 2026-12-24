import type { ListLine } from './combine';
import { ingredientById, kindsOf } from './ingredients';
import type { Unit } from './types';

/** Something the user has at home. */
export interface StockItem {
  /** The same key as the shopping list line it covers, such as "onion:g". */
  key: string;
  ingredientId: string | null;
  name: string;
  /** Null when the user only said they have some. */
  amount: number | null;
  unit: Unit | null;
  /** YYYY-MM-DD */
  useBy: string | null;
  updatedAt: number;
  deletedAt: number | null;
}

export interface AtHome {
  measured: number;
  /** They have some, without saying how much. */
  some: boolean;
}

/** The part of a line's key that names the item, without its unit. */
export const itemKeyOf = (key: string): string => key.slice(0, key.lastIndexOf(':'));

const unitOf = (key: string): string => key.slice(key.lastIndexOf(':') + 1);

/**
 * What can be used when an item is needed, best first. Any apple does for a
 * recipe that says "apples". Gala apples can be Gala, or apples of a kind that
 * nobody wrote down, but never Pink Lady.
 */
const usable = (itemKey: string): string[] => {
  const plain = ingredientById.get(itemKey)?.kindOf;
  return plain ? [itemKey, plain] : [itemKey, ...kindsOf(itemKey).map((k) => k.id)];
};

/** How much of what is at home goes into something, by key. */
export function takeFrom(
  stock: { get(key: string): { amount: number | null } | undefined },
  key: string,
  needed: number,
): { key: string; amount: number }[] {
  let left = needed;
  return usable(itemKeyOf(key)).flatMap((itemKey) => {
    const from = `${itemKey}:${unitOf(key)}`;
    const amount = Math.min(stock.get(from)?.amount ?? 0, left);
    left -= amount;
    return amount > 0 ? [{ key: from, amount }] : [];
  });
}

/** What is at home for each line. Nothing counts for two of them. */
export function homeForAll(
  lines: Pick<ListLine, 'key' | 'amount'>[],
  stock: Map<string, StockItem>,
  /** The kind that was chosen for an item, or the item itself. */
  wanted: (itemKey: string) => string = (itemKey) => itemKey,
): Map<string, AtHome> {
  const left = new Map([...stock].map(([key, s]) => [key, { amount: s.amount }]));
  const asked = lines.map((line) => ({ line, itemKey: wanted(itemKeyOf(line.key)) }));
  // Whoever wants Gala goes first. A recipe that takes any kind gets what is left.
  const isKind = (a: { itemKey: string }) => (ingredientById.get(a.itemKey)?.kindOf ? 0 : 1);
  asked.sort((a, b) => isKind(a) - isKind(b));

  return new Map(
    asked.map(({ line, itemKey }) => {
      const unit = unitOf(line.key);
      const keys = usable(itemKey);
      const measured = keys.reduce((sum, k) => sum + (left.get(`${k}:${unit}`)?.amount ?? 0), 0);
      for (const { key, amount } of takeFrom(left, `${itemKey}:${unit}`, line.amount ?? 0)) {
        left.set(key, { amount: left.get(key)!.amount! - amount });
      }
      const some = [...stock.values()].some(
        (s) => keys.includes(itemKeyOf(s.key)) && (s.amount === null || unit === 'none'),
      );
      return [line.key, { measured, some }];
    }),
  );
}

export const homeFor = (line: Pick<ListLine, 'key' | 'amount'>, stock: Map<string, StockItem>): AtHome =>
  homeForAll([line], stock).get(line.key)!;
