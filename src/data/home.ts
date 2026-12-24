import { combine, groupId } from '../domain/combine';
import { itemKeyOf, takeFrom, type StockItem } from '../domain/home';
import { parseRecipeText } from '../domain/parse';
import { convert } from '../domain/units';
import { addDays } from '../domain/week';
import { db } from './db';
import { loadIngredients, loadWeek } from './store';

const tidy = (n: number) => Math.round(n * 1e6) / 1e6;

export const loadStock = async (): Promise<StockItem[]> =>
  (await db.stock.toArray()).filter((s) => !s.deletedAt);

type NewStock = Pick<StockItem, 'key' | 'ingredientId' | 'name' | 'amount' | 'unit'>;

/** Adds to what is already there. Must run inside a transaction on db.stock. */
export async function putStock(item: NewStock): Promise<void> {
  const now = Date.now();
  const old = await db.stock.get(item.key);
  const current = old && !old.deletedAt ? old : null;
  if (item.amount === null) {
    // "I have rice" says nothing new when the amount is already known.
    const known = (await db.stock.toArray()).some(
      (s) => !s.deletedAt && itemKeyOf(s.key) === itemKeyOf(item.key),
    );
    if (known) return;
  } else {
    // Marked rather than removed, so other phones hear about it.
    const some = await db.stock.get(`${itemKeyOf(item.key)}:none`);
    if (some && !some.deletedAt) await db.stock.update(some.key, { deletedAt: now, updatedAt: now });
  }
  await db.stock.put({
    ...item,
    amount: item.amount === null ? null : tidy((current?.amount ?? 0) + item.amount),
    useBy: current?.useBy ?? null,
    updatedAt: now,
    deletedAt: null,
  });
}

/** Reads "2 kg rice" or "3 uova" and adds it to what is at home. */
export async function addStock(text: string): Promise<void> {
  const { matcher, byId } = await loadIngredients();
  const items = parseRecipeText(text, matcher).flatMap((parsed): NewStock[] => {
    const ingredient = parsed.ingredientId ? (byId.get(parsed.ingredientId) ?? null) : null;
    const id = groupId(parsed);
    const base = { ingredientId: ingredient?.id ?? null, name: ingredient?.en ?? parsed.name };
    if (parsed.amount === null || parsed.unit === null) {
      return [{ ...base, key: `${id}:none`, amount: null, unit: null }];
    }
    const { amount, unit } = convert(parsed.amount, parsed.unit, ingredient);
    return [{ ...base, key: `${id}:${unit}`, amount, unit }];
  });
  await db.transaction('rw', db.stock, async () => {
    for (const item of items) await putStock(item);
  });
}

export async function setStock(
  key: string,
  change: Partial<Pick<StockItem, 'amount' | 'useBy'>>,
): Promise<void> {
  await db.stock.update(key, { ...change, updatedAt: Date.now() });
}

export async function useUp(key: string): Promise<void> {
  await db.stock.update(key, { amount: 0, useBy: null, deletedAt: Date.now(), updatedAt: Date.now() });
}

/** Records that a list line is already covered at home. */
export async function haveAtHome(line: NewStock): Promise<void> {
  await db.transaction('rw', db.stock, async () => {
    const old = await db.stock.get(line.key);
    const already = old && !old.deletedAt ? (old.amount ?? 0) : 0;
    if (line.amount === null) await putStock(line);
    else if (line.amount > already) await putStock({ ...line, amount: line.amount - already });
  });
}

/**
 * Moves ticked lines into "At home", all of the week's or only those asked for.
 * Returns how many.
 */
export async function putAway(week: string, keys?: string[]): Promise<number> {
  const { lines, statuses, detailed } = await loadWeek(week);
  const byKey = new Map(lines.map((l) => [l.key, l]));
  const bought = [...statuses.values()].filter((s) => s.state === 'bought' && (!keys || keys.includes(s.key)));
  const { byId } = await loadIngredients();

  await db.transaction('rw', db.stock, db.listStatus, db.detailed, async () => {
    for (const status of bought) {
      const itemKey = itemKeyOf(status.key);
      const unit = status.key.slice(itemKey.length + 1);
      // Gala apples are put away as Gala, also when the list only said apples.
      const kind = byId.get(detailed.get(itemKey)?.kind ?? '');
      const ingredient = kind ?? byId.get(itemKey);
      const homeKey = kind?.id ?? itemKey;
      const measured = status.amount !== null && unit !== 'none';
      await putStock({
        key: `${homeKey}:${measured ? unit : 'none'}`,
        ingredientId: ingredient?.id ?? null,
        name: ingredient?.en ?? byKey.get(status.key)?.nameEn ?? itemKey.replace(/^name=/, ''),
        amount: measured ? status.amount : null,
        unit: measured ? (unit as StockItem['unit']) : null,
      });
      await db.listStatus.put({ ...status, state: 'none', amount: null, updatedAt: Date.now() });
      // If a recipe needs more later, that starts on the quick list again.
      await db.detailed.where('[week+itemKey]').equals([week, itemKey]).modify({ on: false, updatedAt: Date.now() });
    }
  });
  return bought.length;
}

/** Takes a cooked meal's ingredients out of what is at home, and off the list. */
export async function cookMeal(id: string): Promise<void> {
  const meal = await db.meals.get(id);
  if (!meal || meal.cookedAt) return;
  const [recipe, items, { byId }] = await Promise.all([
    db.recipes.get(meal.recipeId),
    db.recipeItems.where('recipeId').equals(meal.recipeId).toArray(),
    loadIngredients(),
  ]);
  if (!recipe) return;
  const needs = combine({ recipes: [recipe], items, meals: [meal], manual: [], ingredients: byId });

  await db.transaction('rw', db.stock, db.meals, async () => {
    const now = Date.now();
    const used: { key: string; amount: number }[] = [];
    const stock = new Map((await loadStock()).map((s) => [s.key, s]));
    for (const need of needs) {
      for (const { key, amount } of takeFrom(stock, need.key, need.amount ?? 0)) {
        const have = stock.get(key)!;
        const left = tidy(have.amount! - amount);
        used.push({ key, amount });
        stock.set(key, { ...have, amount: left });
        await db.stock.update(key, { amount: left, deletedAt: left > 0 ? null : now, updatedAt: now });
      }
    }
    await db.meals.update(id, { cookedAt: now, used, updatedAt: now });
  });
}

export async function uncookMeal(id: string): Promise<void> {
  await db.transaction('rw', db.stock, db.meals, async () => {
    const now = Date.now();
    const meal = await db.meals.get(id);
    if (!meal?.cookedAt) return;
    for (const { key, amount } of meal.used ?? []) {
      const have = await db.stock.get(key);
      if (!have) continue;
      await db.stock.update(key, {
        amount: tidy((have.deletedAt ? 0 : (have.amount ?? 0)) + amount),
        deletedAt: null,
        updatedAt: now,
      });
    }
    await db.meals.update(id, { cookedAt: null, used: [], updatedAt: now });
  });
}

/** Items to use within two days, or already past their date. */
export const isUseSoon = (item: StockItem, today: string): boolean =>
  item.useBy !== null && item.useBy <= addDays(today, 2);
