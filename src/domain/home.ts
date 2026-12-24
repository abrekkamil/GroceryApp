import type { ListLine } from './combine';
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

export function homeFor(line: Pick<ListLine, 'key'>, stock: Map<string, StockItem>): AtHome {
  return {
    measured: stock.get(line.key)?.amount ?? 0,
    some: [...stock.values()].some(
      (s) => itemKeyOf(s.key) === itemKeyOf(line.key) && (s.amount === null || line.key.endsWith(':none')),
    ),
  };
}
