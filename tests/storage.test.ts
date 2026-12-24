import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { addIngredient, addIngredientName, removeIngredientName } from '../src/data/names';
import {
  addMeal,
  addManualItems,
  changeMealServings,
  deleteRecipe,
  loadIngredients,
  loadRecipes,
  loadSettings,
  loadWeek,
  saveRecipe,
  setStatus,
} from '../src/data/store';
import { exportBackup, importBackup } from '../src/data/backup';
import { db } from '../src/data/db';

const WEEK = '2026-12-21';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('saving on the phone', () => {
  it('keeps a recipe, plans it and builds the list', async () => {
    const id = await saveRecipe({ name: 'Soup', servings: 4, ingredientsText: '3 onions' });
    await addMeal('2026-12-23', id, 2);
    const { lines } = await loadWeek(WEEK);
    expect(lines.map((l) => [l.ingredientId, l.amount])).toEqual([['onion', 225]]);
  });

  it('replaces the old lines when a recipe is edited', async () => {
    const id = await saveRecipe({ name: 'Soup', servings: 4, ingredientsText: '3 onions' });
    await addMeal('2026-12-23', id, 4);
    await saveRecipe({ id, name: 'Soup', servings: 4, ingredientsText: '1 leek' });
    const { lines } = await loadWeek(WEEK);
    expect(lines.map((l) => l.ingredientId)).toEqual(['leek']);
  });

  it('takes a deleted recipe out of the week', async () => {
    const id = await saveRecipe({ name: 'Soup', servings: 4, ingredientsText: '3 onions' });
    await addMeal('2026-12-23', id, 4);
    await deleteRecipe(id);
    const week = await loadWeek(WEEK);
    expect(week.lines).toEqual([]);
    expect(week.meals).toEqual([]);
  });

  it('keeps weeks apart', async () => {
    await addManualItems(WEEK, '2 lemons');
    expect((await loadWeek('2026-12-28')).lines).toEqual([]);
    expect((await loadWeek(WEEK)).lines).toHaveLength(1);
  });

  it('remembers a tick and the amount bought', async () => {
    const id = await saveRecipe({ name: 'Soup', servings: 4, ingredientsText: '3 onions' });
    await addMeal('2026-12-23', id, 4);
    const key = (await loadWeek(WEEK)).lines[0]!.key;
    await setStatus(WEEK, key, 'bought', 450);
    expect((await loadWeek(WEEK)).statuses.get(key)).toMatchObject({ state: 'bought', amount: 450 });
  });

  it('updates saved recipes when the user explains an unknown name', async () => {
    const id = await saveRecipe({ name: 'Fry', servings: 4, ingredientsText: '30 ml avocado oil' });
    await addMeal('2026-12-23', id, 4);
    expect((await loadWeek(WEEK)).lines[0]!.ingredientId).toBeNull();
    await addIngredientName('avocado oil', 'sunflower-oil');
    expect((await loadWeek(WEEK)).lines[0]!.ingredientId).toBe('sunflower-oil');
  });

  it('can take back a name that was matched by mistake', async () => {
    const id = await saveRecipe({ name: 'Fry', servings: 4, ingredientsText: '30 ml avocado oil' });
    await addMeal('2026-12-23', id, 4);
    await addIngredientName('avocado oil', 'butter');
    const [saved] = await db.ingredientNames.toArray();
    await removeIngredientName(saved!.id);
    expect((await loadWeek(WEEK)).lines[0]!.ingredientId).toBeNull();
  });

  it('accepts a new ingredient with both names', async () => {
    const newId = await addIngredient({
      en: 'Dragon fruit',
      it: 'Pitaya',
      aisle: 'fruit-veg',
      base: 'g',
      cupboard: false,
    });
    const a = await saveRecipe({ name: 'A', servings: 4, ingredientsText: '200 g dragon fruit' });
    const b = await saveRecipe({ name: 'B', servings: 4, ingredientsText: '100 g di pitaya' });
    await addMeal('2026-12-23', a, 4);
    await addMeal('2026-12-24', b, 4);
    const { lines } = await loadWeek(WEEK);
    expect(lines.map((l) => [l.ingredientId, l.amount])).toEqual([[newId, 300]]);
    expect((await loadIngredients()).byId.has(newId)).toBe(true);
  });
});

describe('backup', () => {
  it('restores everything on an empty phone', async () => {
    const id = await saveRecipe({ name: 'Soup', servings: 4, ingredientsText: '3 onions' });
    await addMeal('2026-12-23', id, 4);
    await setStatus(WEEK, 'onion:g', 'bought', 450);
    const before = await loadWeek(WEEK);
    const file = JSON.stringify(await exportBackup());

    await Promise.all(db.tables.map((t) => t.clear()));
    await importBackup(file);

    const after = await loadWeek(WEEK);
    expect(after.lines).toEqual(before.lines);
    expect([...after.statuses]).toEqual([...before.statuses]);
  });

  it('never replaces a newer recipe with an older one', async () => {
    const id = await saveRecipe({ name: 'Old name', servings: 4, ingredientsText: '3 onions' });
    const file = JSON.stringify(await exportBackup());
    await new Promise((r) => setTimeout(r, 5));
    await saveRecipe({ id, name: 'New name', servings: 4, ingredientsText: '1 leek' });
    await importBackup(file);
    expect((await db.recipes.get(id))?.name).toBe('New name');
    const items = await db.recipeItems.where('recipeId').equals(id).toArray();
    expect(items.map((i) => i.ingredientId)).toEqual(['leek']);
  });

  it('refuses a file that is not a backup and changes nothing', async () => {
    await saveRecipe({ name: 'Soup', servings: 4, ingredientsText: '3 onions' });
    await expect(importBackup('not json')).rejects.toThrow(/backup/i);
    await expect(importBackup('{"hello":1}')).rejects.toThrow(/backup/i);
    await expect(
      importBackup('{"app":"shopping-app","version":1,"tables":{"recipes":[{"id":5}]}}'),
    ).rejects.toThrow(/backup/i);
    expect(await db.recipes.count()).toBe(1);
  });
});

describe('changing servings', () => {
  it('counts every quick tap, and stays between 1 and 50', async () => {
    const id = await addMeal('2026-12-23', await saveRecipe({ name: 'Soup', servings: 4, ingredientsText: '4 onions' }), 4);
    await Promise.all([changeMealServings(id, -1), changeMealServings(id, -1)]);
    expect((await db.meals.get(id))?.servings).toBe(2);
    await Promise.all([1, 2, 3].map(() => changeMealServings(id, -1)));
    expect((await db.meals.get(id))?.servings).toBe(1);
  });
});

describe('a phone that already has the first version', () => {
  it('keeps its recipes when the new sections are added', async () => {
    await Dexie.delete('shopping-list');
    db.close();
    const old = new Dexie('shopping-list');
    old.version(1).stores({
      recipes: 'id', recipeItems: 'id, recipeId', meals: 'id, date, recipeId', listItems: 'id, week',
      listStatus: '[week+key], week', ingredients: 'id', ingredientNames: 'id, ingredientId', settings: 'key',
    });
    await old.table('recipes').add({ id: 'r1', name: 'Soup', servings: 4, ingredientsText: '3 onions', updatedAt: 1, deletedAt: null });
    await old.table('settings').add({ key: 'country', value: 'IT' });
    old.close();
    await db.open();
    expect((await loadRecipes()).map((r) => r.name)).toEqual(['Soup']);
    expect(await loadSettings()).toMatchObject({ country: 'IT', store: { UK: 'tesco', IT: 'coop' }, cards: [] });
    expect(await db.stock.count()).toBe(0);
  });
});
