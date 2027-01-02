import { AISLES } from './ingredients';
import { nameKey } from './match';
import { placeOf } from './sections';
import type { AisleId, Ingredient, ManualItem, Meal, ParsedLine, Recipe, RecipeItem, Unit } from './types';
import { convert } from './units';

export interface Source {
  kind: 'recipe' | 'hand';
  /** The recipe's name, or the text typed by hand. */
  name: string;
  recipeId?: string;
  manualId?: string;
  date?: string;
  amount: number | null;
  unit: Unit | null;
}

export interface ListLine {
  /** Stays the same while the week changes, so ticks stay on the right line. */
  key: string;
  ingredientId: string | null;
  nameEn: string;
  nameIt: string | null;
  /** Guessed from the words when the item is not known. */
  aisle: AisleId;
  /** The product whose picture it gets. */
  picture: string | null;
  /** Null when no recipe gives a quantity. */
  amount: number | null;
  unit: Unit | null;
  /** Filled in when a recipe counted pieces. Exact only when all of them did. */
  count: { value: number; unit: Unit; exact: boolean } | null;
  /** Some recipes also want an unmeasured amount, such as "q.b." */
  plusExtra: boolean;
  cupboard: boolean;
  /** Cupboard items cost nothing until the user taps "Need it". */
  costsMoney: boolean;
  sources: Source[];
}

interface Group extends ListLine {
  counted: number;
  allCounted: boolean;
  anyCounted: boolean;
}

export interface CombineInput {
  recipes: Recipe[];
  items: RecipeItem[];
  meals: Meal[];
  manual: ManualItem[];
  ingredients: Map<string, Ingredient>;
}

const aisleOrder = new Map(AISLES.map((a, n) => [a.id, n]));
/** Hides rounding noise from adding thirds, without changing real amounts. */
const tidy = (n: number) => Math.round(n * 1e6) / 1e6;

export function combine({ recipes, items, meals, manual, ingredients }: CombineInput): ListLine[] {
  const recipeById = new Map(recipes.map((r) => [r.id, r]));
  const itemsByRecipe = new Map<string, RecipeItem[]>();
  for (const item of [...items].sort((a, b) => a.position - b.position)) {
    const list = itemsByRecipe.get(item.recipeId);
    if (list) list.push(item);
    else itemsByRecipe.set(item.recipeId, [item]);
  }

  const groups = new Map<string, Group>();
  const unmeasured: { item: ParsedLine; source: Source }[] = [];

  const newGroup = (item: ParsedLine, unit: Unit | null): Group => {
    const ingredient = item.ingredientId ? ingredients.get(item.ingredientId) : undefined;
    const cupboard = ingredient?.cupboard ?? false;
    const place = ingredient ? { aisle: ingredient.aisle, like: ingredient.id } : placeOf(item.name);
    return {
      key: `${groupId(item)}:${unit ?? 'none'}`,
      ingredientId: ingredient?.id ?? null,
      nameEn: ingredient?.en ?? item.name,
      nameIt: ingredient?.it ?? null,
      aisle: place.aisle,
      picture: place.like,
      amount: null,
      unit,
      count: null,
      plusExtra: false,
      cupboard,
      costsMoney: !cupboard,
      sources: [],
      counted: 0,
      allCounted: true,
      anyCounted: false,
    };
  };

  const add = (item: ParsedLine, scale: number, source: Omit<Source, 'amount' | 'unit'>) => {
    const ingredient = item.ingredientId ? (ingredients.get(item.ingredientId) ?? null) : null;
    // A recipe's water comes from the tap. Water that was typed is to be bought.
    if (ingredient?.ignore && source.kind === 'recipe') return;
    if (item.amount === null || item.unit === null) {
      unmeasured.push({ item, source: { ...source, amount: null, unit: null } });
      return;
    }
    const part = convert(item.amount * scale, item.unit, ingredient);
    const key = `${groupId(item)}:${part.unit}`;
    const group = groups.get(key) ?? newGroup(item, part.unit);
    groups.set(key, group);
    group.amount = (group.amount ?? 0) + part.amount;
    if (part.counted === null) group.allCounted = false;
    else {
      group.anyCounted = true;
      group.counted += part.counted;
    }
    group.sources.push({ ...source, amount: tidy(part.amount), unit: part.unit });
  };

  for (const meal of [...meals].sort((a, b) => a.date.localeCompare(b.date))) {
    const recipe = recipeById.get(meal.recipeId);
    if (!recipe || recipe.deletedAt || meal.deletedAt || meal.cookedAt) continue;
    const scale = meal.servings / recipe.servings;
    for (const item of itemsByRecipe.get(recipe.id) ?? []) {
      add(item, scale, { kind: 'recipe', name: recipe.name, recipeId: recipe.id, date: meal.date });
    }
  }
  for (const item of manual) {
    if (!item.deletedAt) add(asPacks(item, ingredients), 1, { kind: 'hand', name: item.text, manualId: item.id });
  }

  // "Sale q.b." joins the measured line for salt when there is one.
  for (const { item, source } of unmeasured) {
    const id = groupId(item);
    let group = [...groups.values()].find((g) => g.key.startsWith(`${id}:`));
    if (!group) {
      group = newGroup(item, null);
      groups.set(group.key, group);
    }
    if (group.amount !== null) group.plusExtra = true;
    group.sources.push(source);
  }

  return [...groups.values()]
    .map(({ counted, allCounted, anyCounted, ...line }): ListLine => {
      const ingredient = line.ingredientId ? ingredients.get(line.ingredientId) : undefined;
      const amount = line.amount === null ? null : tidy(line.amount);
      const count = ingredient?.count;
      const showCount = anyCounted && line.unit === 'g' && count && amount !== null;
      return {
        ...line,
        amount,
        count: showCount
          ? {
              value: allCounted ? tidy(counted) : Math.ceil(tidy(amount / count.g)),
              unit: count.unit,
              exact: allCounted,
            }
          : null,
      };
    })
    .sort((a, b) => aisleOrder.get(a.aisle)! - aisleOrder.get(b.aisle)!);
}

/** "2 butter" on a shopping list means two packs. Bananas and eggs are really counted. */
function asPacks(item: ManualItem, ingredients: Map<string, Ingredient>): ManualItem {
  const known = ingredients.get(item.ingredientId ?? '');
  const counted = !known || known.base === 'piece' || known.count?.unit === 'piece' || known.per?.piece !== undefined;
  return item.unit === 'piece' && !counted ? { ...item, unit: 'pack' } : item;
}

/** Unknown items are grouped by name, so the same one from two recipes adds up. */
export const groupId = (item: ParsedLine): string =>
  item.ingredientId ?? `name=${nameKey(item.name.split(/[,(]/)[0] ?? item.name)}`;
