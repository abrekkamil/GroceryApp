import { combine, groupId, type ListLine } from '../domain/combine';
import { INGREDIENTS } from '../domain/ingredients';
import { itemKeyOf, takeFrom, type StockItem } from '../domain/home';
import { buildMatcher, type Matcher } from '../domain/match';
import { linesOf, type Dish } from '../domain/cookbook';
import { parseLine, parseRecipeText } from '../domain/parse';
import type {
  Country,
  Ingredient,
  ListStatus,
  Meal,
  Recipe,
  RecipeItem,
  Slot,
  StatusState,
} from '../domain/types';
import { firstStores, storeById, storesIn } from '../domain/stores';
import { isOff } from '../domain/status';
import { addDays, localDate, weekStart } from '../domain/week';
import { db, newId } from './db';
import type { DetailedItem } from './lists';

export interface Ingredients {
  list: Ingredient[];
  byId: Map<string, Ingredient>;
  matcher: Matcher;
}

let last: { key: string; value: Ingredients } | undefined;

/** The built-in list plus anything the user has added or renamed. */
export async function loadIngredients(): Promise<Ingredients> {
  const [custom, names] = await Promise.all([db.ingredients.toArray(), db.ingredientNames.toArray()]);
  // Every screen asks for this, and reading hundreds of names takes a moment on a phone.
  const key = JSON.stringify([custom, names]);
  if (last?.key === key) return last.value;
  const list: Ingredient[] = [
    ...INGREDIENTS,
    ...custom.filter((c) => !c.deletedAt).map((c) => ({ ...c, names: [] })),
  ];
  const value = {
    list,
    byId: new Map(list.map((i) => [i.id, i])),
    matcher: buildMatcher(list, names.filter((n) => !n.deletedAt)),
  };
  last = { key, value };
  return value;
}

// Recipes

export const loadRecipes = async (): Promise<Recipe[]> =>
  (await db.recipes.toArray())
    .filter((r) => !r.deletedAt)
    .sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));

export interface RecipeInBook {
  recipe: Recipe;
  ingredientIds: string[];
  /** Ingredients the app does not know, as written. */
  unknown: string[];
}

/** The user's recipes with what is in them, for searching. */
export async function loadRecipeBook(): Promise<RecipeInBook[]> {
  const [recipes, items] = await Promise.all([loadRecipes(), db.recipeItems.toArray()]);
  const byRecipe = new Map<string, RecipeItem[]>(recipes.map((r) => [r.id, []]));
  for (const item of items) byRecipe.get(item.recipeId)?.push(item);
  return recipes.map((recipe) => {
    const mine = byRecipe.get(recipe.id) ?? [];
    return {
      recipe,
      ingredientIds: mine.flatMap((i) => i.ingredientId ?? []),
      unknown: mine.filter((i) => !i.ingredientId).map((i) => i.name),
    };
  });
}

export async function saveRecipe(input: {
  id?: string;
  name: string;
  servings: number;
  ingredientsText: string;
  ideaId?: string;
}): Promise<string> {
  const id = input.id ?? newId();
  const { matcher } = await loadIngredients();
  const items: RecipeItem[] = parseRecipeText(input.ingredientsText, matcher).map(
    (parsed, position) => ({ ...parsed, id: newId(), recipeId: id, position }),
  );
  await db.transaction('rw', db.recipes, db.recipeItems, async () => {
    const ideaId = input.ideaId ?? (await db.recipes.get(id))?.ideaId;
    await db.recipes.put({
      id,
      ...(ideaId ? { ideaId } : {}),
      name: input.name.trim(),
      servings: input.servings,
      ingredientsText: input.ingredientsText,
      updatedAt: Date.now(),
      deletedAt: null,
    });
    await db.recipeItems.where('recipeId').equals(id).delete();
    await db.recipeItems.bulkAdd(items);
  });
  return id;
}

/** Makes a built-in dish one of the user's own recipes, or finds the copy they already have. */
export async function saveIdea(dish: Dish, country: Country): Promise<string> {
  const tables = [db.recipes, db.recipeItems, db.ingredients, db.ingredientNames];
  // In one transaction, so a double tap cannot save it twice.
  return db.transaction('rw', tables, async () => {
    const mine = await db.recipes.filter((r) => r.ideaId === dish.id && !r.deletedAt).first();
    if (mine) return mine.id;
    return saveRecipe({
      name: country === 'IT' ? dish.it : dish.en,
      servings: dish.servings,
      ingredientsText: linesOf(dish).join('\n'),
      ideaId: dish.id,
    });
  });
}

export async function deleteRecipe(id: string): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.recipes, db.meals, async () => {
    await db.recipes.update(id, { deletedAt: now, updatedAt: now });
    await db.meals.where('recipeId').equals(id).modify({ deletedAt: now, updatedAt: now });
  });
}

// Week plan

export async function addMeal(
  date: string,
  recipeId: string,
  servings: number,
  slot: Slot = 'dinner',
): Promise<string> {
  const items = await db.recipeItems.where('recipeId').equals(recipeId).toArray();
  await forgetGone(weekStart(date), items.map(groupId));
  const id = newId();
  await db.meals.add({ id, date, slot, recipeId, servings, updatedAt: Date.now(), deletedAt: null });
  return id;
}

/** Adds to the saved number, so two quick taps always count as two. */
export async function changeMealServings(id: string, by: number): Promise<void> {
  await db.meals
    .where('id')
    .equals(id)
    .modify((meal) => {
      meal.servings = Math.min(50, Math.max(1, meal.servings + by));
      meal.updatedAt = Date.now();
    });
}

export async function removeMeal(id: string): Promise<void> {
  await db.meals.update(id, { deletedAt: Date.now(), updatedAt: Date.now() });
}

// The list

/**
 * Before items are added. What was left out comes back when it is asked for
 * again. What is no longer on the list has left the detailed list too, so it
 * starts on the quick one if it comes back.
 */
async function forgetGone(week: string, asked: string[]): Promise<void> {
  const { lines, statuses, detailed } = await loadWeek(week);
  const isBack = (l: ListLine) => asked.includes(itemKeyOf(l.key)) && isOff(l, statuses.get(l.key));
  for (const line of lines.filter(isBack)) await setStatus(week, line.key, 'none', null);
  const here = new Set(lines.filter((l) => !isBack(l)).map((l) => itemKeyOf(l.key)));
  const gone = [...detailed.values()].filter((d) => (d.on || d.kind) && !here.has(d.itemKey));
  await db.detailed.bulkPut(gone.map((d) => ({ ...d, on: false, kind: null, updatedAt: Date.now() })));
}

/** Returns what was added, by item. */
export async function addManualItems(week: string, text: string): Promise<string[]> {
  const { matcher } = await loadIngredients();
  const items = parseRecipeText(text, matcher);
  await forgetGone(week, items.map(groupId));
  const now = Date.now();
  await db.listItems.bulkAdd(
    items.map((parsed) => ({
      ...parsed,
      id: newId(),
      week,
      updatedAt: now,
      deletedAt: null,
    })),
  );
  return [...new Set(items.map(groupId))];
}

/** "bananas" becomes "2 kg bananas". */
export async function changeManualItem(id: string, text: string): Promise<void> {
  const { matcher } = await loadIngredients();
  if (text.trim()) await db.listItems.update(id, { ...parseLine(text, matcher), updatedAt: Date.now() });
}

export async function removeManualItem(id: string): Promise<void> {
  await db.listItems.update(id, { deletedAt: Date.now(), updatedAt: Date.now() });
}

export async function setStatus(
  week: string,
  key: string,
  state: StatusState,
  amount: number | null,
): Promise<void> {
  await db.listStatus.put({ week, key, state, amount, updatedAt: Date.now() });
}

export interface WeekData {
  meals: Meal[];
  recipes: Map<string, Recipe>;
  lines: ListLine[];
  statuses: Map<string, ListStatus>;
  /** What is at home and free for this week. */
  stock: Map<string, StockItem>;
  /** What is known about the detailed list, by item. */
  detailed: Map<string, DetailedItem>;
}

export async function loadWeek(
  week: string,
  thisWeek: string = weekStart(localDate()),
): Promise<WeekData> {
  const from = thisWeek < week ? thisWeek : week;
  const [allMeals, manual, statusRows, stock, { byId }, detailed] = await Promise.all([
    db.meals.where('date').between(from, addDays(week, 6), true, true).toArray(),
    db.listItems.where('week').equals(week).toArray(),
    db.listStatus.where('week').equals(week).toArray(),
    db.stock.toArray(),
    loadIngredients(),
    db.detailed.where('week').equals(week).toArray(),
  ]);
  const planned = allMeals.filter((m) => !m.deletedAt);
  const meals = planned.filter((m) => m.date >= week);
  const recipeIds = [...new Set(planned.map((m) => m.recipeId))];
  const [recipes, items] = await Promise.all([
    db.recipes.where('id').anyOf(recipeIds).toArray(),
    db.recipeItems.where('recipeId').anyOf(recipeIds).toArray(),
  ]);

  // Food at home goes to the earlier weeks first, so it is not counted twice.
  const free = new Map(stock.filter((s) => !s.deletedAt).map((s) => [s.key, s]));
  const earlier = planned.filter((m) => m.date < week);
  for (const { key, amount } of combine({ recipes, items, meals: earlier, manual: [], ingredients: byId })) {
    for (const taken of takeFrom(free, key, amount ?? 0)) {
      const have = free.get(taken.key)!;
      if (have.amount! > taken.amount) free.set(taken.key, { ...have, amount: have.amount! - taken.amount });
      else free.delete(taken.key);
    }
  }

  return {
    meals,
    recipes: new Map(recipes.map((r) => [r.id, r])),
    lines: combine({ recipes, items, meals, manual, ingredients: byId }),
    statuses: new Map(statusRows.map((s) => [s.key, s])),
    stock: free,
    detailed: new Map(detailed.map((d) => [d.itemKey, d])),
  };
}

// Settings

export interface Settings {
  country: Country;
  /** The week last opened, so next week's list is still there in the shop. */
  week: string | null;
  lastBackup: number | null;
  /** The store being shopped at, in each country. */
  store: Record<Country, string>;
  /** The stores to compare, in each country. */
  stores: Record<Country, string[]>;
  /** Stores whose loyalty card is turned on. */
  cards: string[];
  /** Whether there is a detailed list. By itself, only where a store in use has prices that are kept up to date. */
  detailed: 'auto' | 'always' | 'never';
}

const DEFAULTS: Settings = {
  country: 'UK',
  week: null,
  lastBackup: null,
  store: { UK: 'tesco', IT: 'coop' },
  stores: {
    UK: firstStores('UK'),
    IT: firstStores('IT'),
  },
  cards: [],
  detailed: 'auto',
};

export async function loadSettings(): Promise<Settings> {
  const rows = await db.settings.toArray();
  // The same table keeps a few things that are not settings.
  return { ...DEFAULTS, ...Object.fromEntries(rows.filter((r) => r.key in DEFAULTS).map((r) => [r.key, r.value])) };
}

export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await db.settings.put({ key, value });
}

/** Starts from what is saved, not from what is on screen, so quick taps never undo each other. */
export async function turnStore(country: Country, id: string, on: boolean): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const settings = await loadSettings();
    const { all } = activeStores({ ...settings, country });
    const next = storesIn(country).map((s) => s.id).filter((x) => (x === id ? on : all.includes(x)));
    if (next.length > 0) await saveSetting('stores', { ...settings.stores, [country]: next });
  });
}

/** Whether the user has the store's loyalty card. */
export async function turnCard(id: string, on: boolean): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const cards = (await loadSettings()).cards.filter((x) => x !== id);
    await saveSetting('cards', on ? [...cards, id] : cards);
  });
}

/** The stores in use now. The chosen store is always one of them. */
export function activeStores({ country, store, stores }: Settings): { current: string; all: string[] } {
  const known = stores[country].filter((id) => storeById.get(id)?.country === country);
  const all = known.length > 0 ? known : firstStores(country);
  return { all, current: all.includes(store[country]) ? store[country] : all[0]! };
}
