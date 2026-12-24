import { combine, type ListLine } from '../src/domain/combine';
import { INGREDIENTS } from '../src/domain/ingredients';
import { buildMatcher } from '../src/domain/match';
import { parseRecipeText } from '../src/domain/parse';
import type { ManualItem, Meal, Recipe, RecipeItem } from '../src/domain/types';

export const matcher = buildMatcher(INGREDIENTS);
export const ingredientsById = new Map(INGREDIENTS.map((i) => [i.id, i]));

export interface Dish {
  name: string;
  servings: number;
  planned?: number;
  lines: string[];
}

/** Builds one week from plain recipe text and returns the combined list. */
export function listFor(dishes: Dish[], byHand: string[] = []): ListLine[] {
  const recipes: Recipe[] = [];
  const items: RecipeItem[] = [];
  const meals: Meal[] = [];

  dishes.forEach((dish, n) => {
    const recipeId = `r${n}`;
    const text = dish.lines.join('\n');
    recipes.push({
      id: recipeId,
      name: dish.name,
      servings: dish.servings,
      ingredientsText: text,
      updatedAt: 0,
      deletedAt: null,
    });
    parseRecipeText(text, matcher).forEach((parsed, position) => {
      items.push({ ...parsed, id: `${recipeId}-${position}`, recipeId, position });
    });
    meals.push({
      id: `m${n}`,
      date: '2026-12-21',
      recipeId,
      servings: dish.planned ?? dish.servings,
      updatedAt: 0,
      deletedAt: null,
    });
  });

  const manual: ManualItem[] = byHand.flatMap((text, n) =>
    parseRecipeText(text, matcher).map((parsed, k) => ({
      ...parsed,
      id: `h${n}-${k}`,
      week: '2026-12-21',
      updatedAt: 0,
      deletedAt: null,
    })),
  );

  return combine({ recipes, items, meals, manual, ingredients: ingredientsById });
}

export function only(lines: ListLine[], ingredientId: string): ListLine {
  const found = lines.filter((l) => l.ingredientId === ingredientId);
  if (found.length !== 1) {
    throw new Error(`Expected one line for ${ingredientId}, found ${found.length}`);
  }
  return found[0]!;
}
