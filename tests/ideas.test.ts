import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportBackup, importBackup } from '../src/data/backup';
import { db } from '../src/data/db';
import { addStock, loadStock } from '../src/data/home';
import { loadPrices, setPrice } from '../src/data/prices';
import { addIngredientName, readAgainIfListChanged } from '../src/data/names';
import {
  addManualItems,
  addMeal,
  deleteRecipe,
  loadRecipeBook,
  loadRecipes,
  loadWeek,
  saveIdea,
  saveRecipe,
  setStatus,
} from '../src/data/store';
import { COOKBOOK } from '../src/domain/cookbook';
import { byDayAndSlot } from '../src/domain/week';

const WEEK = '2026-12-21';
const ragu = COOKBOOK.find((d) => d.id === 'ragu')!;

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('using a built-in recipe', () => {
  it('fills in the ingredients, for the number of people chosen', async () => {
    await addMeal('2026-12-24', await saveIdea(ragu, 'UK'), 2, 'dinner');
    const { lines } = await loadWeek(WEEK);
    const amount = (id: string) => lines.find((l) => l.ingredientId === id)?.amount;
    expect(amount('mixed-mince')).toBe(200);
    expect(amount('tagliatelle')).toBe(160);
    expect(lines.every((l) => l.ingredientId !== null)).toBe(true);
  });

  it('saves one copy, however often it is used or tapped', async () => {
    const [a, b] = await Promise.all([saveIdea(ragu, 'UK'), saveIdea(ragu, 'UK')]);
    expect(a).toBe(b);
    expect(await saveIdea(ragu, 'IT')).toBe(a);
    expect((await loadRecipes()).map((r) => r.name)).toEqual([ragu.en]);
  });

  it('uses the Italian name in Italy', async () => {
    await saveIdea(ragu, 'IT');
    expect((await loadRecipes())[0]!.name).toBe(ragu.it);
  });

  it("keeps the user's changes when the dish is chosen again", async () => {
    const id = await saveIdea(ragu, 'UK');
    await saveRecipe({ id, name: 'Our ragù', servings: 2, ingredientsText: '200 g beef mince' });
    expect(await saveIdea(ragu, 'UK')).toBe(id);
    expect((await loadRecipes())[0]).toMatchObject({ name: 'Our ragù', servings: 2, ideaId: 'ragu' });
  });

  it('can be added again after it was deleted', async () => {
    const id = await saveIdea(ragu, 'UK');
    await deleteRecipe(id);
    expect(await saveIdea(ragu, 'UK')).not.toBe(id);
    expect(await loadRecipes()).toHaveLength(1);
  });

  it('knows what each saved recipe is made of, for searching', async () => {
    await saveRecipe({ name: 'Soup', servings: 4, ingredientsText: '3 leeks\n1 dragon fruit' });
    const [soup] = await loadRecipeBook();
    expect(soup).toMatchObject({ recipe: { name: 'Soup' }, ingredientIds: ['leek'], unknown: ['dragon fruit'] });
  });
});

describe('lunch and dinner', () => {
  it('shows lunch before dinner, and treats older plans as dinner', async () => {
    const id = await saveIdea(ragu, 'UK');
    await addMeal('2026-12-24', id, 4);
    await addMeal('2026-12-24', id, 2, 'dinner');
    await addMeal('2026-12-24', id, 3, 'lunch');
    await db.meals.toCollection().modify((m) => {
      if (m.servings === 4) delete m.slot;
    });
    const { meals } = await loadWeek(WEEK);
    const day = byDayAndSlot(meals, '2026-12-24');
    expect(day.lunch.map((m) => m.servings)).toEqual([3]);
    expect(day.dinner.map((m) => m.servings).sort()).toEqual([2, 4]);
  });

  it('is kept in a backup, together with where a recipe came from', async () => {
    await addMeal('2026-12-24', await saveIdea(ragu, 'UK'), 2, 'lunch');
    const file = JSON.stringify(await exportBackup());
    await Promise.all(db.tables.map((t) => t.clear()));
    await importBackup(file);
    expect((await db.meals.toArray())[0]).toMatchObject({ slot: 'lunch', servings: 2 });
    expect((await loadRecipes())[0]!.ideaId).toBe('ragu');
    await expect(importBackup(file.replace('"slot":"lunch"', '"slot":"tea"'))).rejects.toThrow(/backup/i);
  });
});

describe('when the app learns a product', () => {
  // As it was saved before the app knew the word
  const asUnknown = async () => {
    await saveRecipe({ name: 'Smoothie', servings: 4, ingredientsText: '200 g dragon fruit' });
    await addMeal('2026-12-24', (await loadRecipes())[0]!.id, 4);
    await addManualItems(WEEK, '100 g dragon fruit');
    await addStock('50 g dragon fruit');
    await setPrice(
      { storeId: 'tesco', itemKey: 'name=dragon fruit', name: 'Dragon fruit', pence: 250, packSize: 400, packUnit: 'g', loose: false, type: 'normal', validTo: null },
      '2026-12-24',
    );
    await setStatus(WEEK, 'name=dragon fruit:g', 'bought', 250);
  };

  it('moves home stock, prices and ticks along with it', async () => {
    await asUnknown();
    await addIngredientName('dragon fruit', 'mango');
    const { lines, statuses } = await loadWeek(WEEK);
    // Mangoes are counted, so grams become pieces of 300 g.
    expect(lines.map((l) => [l.key, l.amount])).toEqual([['mango:piece', 1]]);
    expect(statuses.get('mango:piece')).toMatchObject({ state: 'bought' });
    expect(statuses.get('mango:piece')!.amount).toBeCloseTo(250 / 300);
    const stock = await loadStock();
    expect(stock.map((s) => [s.key, s.ingredientId])).toEqual([['mango:piece', 'mango']]);
    const book = await loadPrices('2026-12-24');
    expect(book.quote('tesco', { itemKey: 'mango', amount: 1, unit: 'piece' })).toMatchObject({ cost: 250, packs: 1 });
  });

  it('adds to stock that is already there instead of replacing it', async () => {
    await addStock('100 g dragon fruit\n200 g leeks');
    await addIngredientName('dragon fruit', 'leek');
    expect((await loadStock()).map((s) => [s.key, s.amount])).toEqual([['leek:g', 300]]);
  });

  it('reads saved recipes again once after the built-in list has grown', async () => {
    const id = await saveRecipe({ name: 'Salad', servings: 4, ingredientsText: '200 g beetroot' });
    // Saved by an older version, which did not know beetroot
    await db.recipeItems.where('recipeId').equals(id).modify({ ingredientId: null });
    expect(await readAgainIfListChanged()).toBe(true);
    expect((await db.recipeItems.toArray()).map((i) => i.ingredientId)).toEqual(['beetroot']);
    expect(await readAgainIfListChanged()).toBe(false);
  });
});
