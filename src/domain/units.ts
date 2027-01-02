import type { BaseUnit, Ingredient, Unit } from './types';

/** Units with a fixed size, as [base unit, how many]. */
const FIXED: Partial<Record<Unit, ['g' | 'ml', number]>> = {
  g: ['g', 1],
  kg: ['g', 1000],
  etto: ['g', 100],
  oz: ['g', 28.35],
  lb: ['g', 453.6],
  ml: ['ml', 1],
  cl: ['ml', 10],
  dl: ['ml', 100],
  l: ['ml', 1000],
  pint: ['ml', 568],
  tsp: ['ml', 5],
  tbsp: ['ml', 15],
};

/** What to store something new in, going by how it was written. */
export const baseFor = (unit: Unit | null): BaseUnit => (unit && FIXED[unit]?.[0]) ?? 'piece';

export interface Converted {
  amount: number;
  unit: Unit;
  /** How many countable pieces this was, when the recipe counted them. */
  counted: number | null;
}

/**
 * Turns an amount into the ingredient's base unit. When there is no reliable way
 * to do that, the amount keeps its own unit and ends up on its own line.
 */
export function convert(amount: number, unit: Unit, ingredient: Ingredient | null): Converted {
  const fixed = FIXED[unit];
  const kept: Converted = fixed
    ? { amount: amount * fixed[1], unit: fixed[0], counted: null }
    : { amount, unit, counted: null };
  if (!ingredient) return kept;

  const base: BaseUnit = ingredient.base;
  const { count, gPerMl, per } = ingredient;
  const inBase = (value: number, counted: number | null = null): Converted => ({
    amount: value,
    unit: base,
    counted,
  });

  if (kept.unit === base) return inBase(kept.amount, base === 'piece' ? amount : null);

  const size = per?.[unit];
  if (size !== undefined) return inBase(amount * size);

  if (count && unit === count.unit && base === 'g') return inBase(amount * count.g, amount);

  if (kept.unit === 'g') {
    if (base === 'ml' && gPerMl) return inBase(kept.amount / gPerMl);
    if (base === 'piece' && count) return inBase(kept.amount / count.g);
  }
  if (kept.unit === 'ml' && base === 'g' && gPerMl) return inBase(kept.amount * gPerMl);

  return kept;
}
