import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportBackup, importBackup } from '../src/data/backup';
import { db } from '../src/data/db';
import { addStock, putAway } from '../src/data/home';
import { addPicked, moveToDetailed, moveToQuick, pick, shopAt } from '../src/data/lists';
import { addIngredientName } from '../src/data/names';
import { loadPrices } from '../src/data/prices';
import {
  activeStores, addManualItems, addMeal, changeManualItem, loadSettings, loadWeek, removeManualItem, removeMeal, saveRecipe,
  saveSetting, setStatus,
} from '../src/data/store';
import { buildWeekList } from '../src/domain/rows';

const WEEK = '2026-12-21';
const TODAY = '2026-12-24';

async function list(week = WEEK) {
  const settings = await loadSettings();
  const { current, all } = activeStores(settings);
  return buildWeekList({ ...(await loadWeek(week)), prices: await loadPrices(TODAY), storeId: current, storeIds: all });
}
const names = (rows: { line: { nameEn: string } }[]) => rows.map((r) => r.line.nameEn).sort();

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await saveSetting('country', 'UK');
});

describe('two lists', () => {
  it('puts everything new on the quick list, typed or from a recipe', async () => {
    await addManualItems(WEEK, 'milk\n6 bananas');
    const id = await saveRecipe({ name: 'Pasta', servings: 2, ingredientsText: '200 g spaghetti' });
    await addMeal(TODAY, id, 2);
    const { quick, shopping, total } = await list();
    expect(names(quick)).toEqual(['Banana', 'Semi-skimmed milk', 'Spaghetti']);
    expect(shopping).toEqual([]);
    expect(total).toBe(0);
  });

  it('moves an item to the detailed list, where it counts in the total', async () => {
    await addManualItems(WEEK, 'milk\nbutter');
    await moveToDetailed(WEEK, ['butter']);
    const { quick, shopping, total } = await list();
    expect(names(quick)).toEqual(['Semi-skimmed milk']);
    expect(names(shopping)).toEqual(['Butter']);
    expect(total).toBe(195);
  });

  it('moves it back', async () => {
    await addManualItems(WEEK, 'butter');
    await moveToDetailed(WEEK, ['butter']);
    await moveToQuick(WEEK, ['butter']);
    expect(names((await list()).quick)).toEqual(['Butter']);
  });

  it('keeps an item on the detailed list when a recipe needs more of it', async () => {
    await addManualItems(WEEK, 'butter');
    await moveToDetailed(WEEK, ['butter']);
    const id = await saveRecipe({ name: 'Cake', servings: 2, ingredientsText: '300 g butter' });
    await addMeal(TODAY, id, 2);
    const { quick, shopping } = await list();
    expect(quick).toEqual([]);
    expect(shopping).toHaveLength(1);
    expect(shopping[0]!.costs.tesco).toBe(390);
  });

  it('is separate for each week', async () => {
    await addManualItems(WEEK, 'butter');
    await addManualItems('2026-12-28', 'butter');
    await moveToDetailed(WEEK, ['butter']);
    expect(names((await list('2026-12-28')).quick)).toEqual(['Butter']);
  });

  it('starts again on the quick list once it has been bought and put away', async () => {
    await addManualItems(WEEK, '250 g butter');
    await moveToDetailed(WEEK, ['butter']);
    await setStatus(WEEK, 'butter:g', 'bought', 250);
    expect(await putAway(WEEK, ['butter:g'])).toBe(1);
    const id = await saveRecipe({ name: 'Cake', servings: 2, ingredientsText: '300 g butter' });
    await addMeal(TODAY, id, 2);
    expect(names((await list()).quick)).toEqual(['Butter']);
  });

  it('puts away only what was asked, so one list leaves the other alone', async () => {
    await addManualItems(WEEK, '250 g butter\n6 eggs');
    await setStatus(WEEK, 'butter:g', 'bought', 250);
    await setStatus(WEEK, 'egg:piece', 'bought', 6);
    expect(await putAway(WEEK, ['egg:piece'])).toBe(1);
    expect((await loadWeek(WEEK)).statuses.get('butter:g')).toMatchObject({ state: 'bought' });
  });
});

describe('choosing a product at a store', () => {
  it('prices the item at that store, and the others where the user shops', async () => {
    await addManualItems(WEEK, '500 g beef mince\n250 g butter');
    await moveToDetailed(WEEK, ['butter']);
    await pick(WEEK, 'beef-mince', 'aldi', 'test-aldi-beef-mince');
    const { shopping, total } = await list();
    expect(shopping.map((r) => [r.itemKey, r.storeId]).sort()).toEqual([['beef-mince', 'aldi'], ['butter', 'tesco']]);
    expect(total).toBe(309 + 195);
  });

  it('remembers the product for next time', async () => {
    await addManualItems(WEEK, 'milk');
    await pick(WEEK, 'milk', 'aldi', 'test-aldi-milk');
    expect((await loadPrices(TODAY)).choiceFor('aldi', 'milk')).toBe('test-aldi-milk');
  });

  it('goes back to the usual store when the chosen one is turned off', async () => {
    await addManualItems(WEEK, '250 g butter');
    await pick(WEEK, 'butter', 'aldi', 'test-aldi-butter');
    await saveSetting('stores', { ...(await loadSettings()).stores, UK: ['tesco', 'asda'] });
    expect((await list()).shopping[0]!.storeId).toBe('tesco');
  });

  it('can add something and choose it in one go', async () => {
    await addPicked(WEEK, '6 Banana', { storeId: 'aldi', productId: 'test-aldi-banana' });
    const { quick, shopping } = await list();
    expect(quick).toEqual([]);
    expect(shopping[0]).toMatchObject({ itemKey: 'banana', storeId: 'aldi' });
    expect(shopping[0]!.costs.aldi).toBe(156);
  });

  it('can add something to the detailed list without a store', async () => {
    await addPicked(WEEK, 'dragon fruit', null);
    const { shopping, unpriced } = await list();
    expect(shopping).toHaveLength(1);
    expect(unpriced).toBe(1);
  });

  it('puts the whole list at one store when the user shops there', async () => {
    await addManualItems(WEEK, '250 g butter');
    await pick(WEEK, 'butter', 'aldi', 'test-aldi-butter');
    await shopAt(WEEK, 'UK', 'asda');
    expect((await list()).shopping[0]!.storeId).toBe('asda');
    expect((await loadSettings()).store.UK).toBe('asda');
  });

  it('shows the price per kilo when the amount is missing', async () => {
    await addManualItems(WEEK, 'bananas');
    await moveToDetailed(WEEK, ['banana']);
    const [row] = (await list()).shopping;
    expect(row).toMatchObject({ quote: null, rate: { pence: 95, unit: 'kg' } });
    const [item] = await db.listItems.toArray();
    await changeManualItem(item!.id, '1 kg bananas');
    expect((await list()).shopping[0]).toMatchObject({ rate: null, costs: { tesco: 95 } });
  });
});

describe('small things that would surprise', () => {
  it('starts on the quick list again when it was removed and typed once more', async () => {
    await addManualItems(WEEK, 'milk');
    await pick(WEEK, 'milk', 'aldi', 'test-aldi-milk');
    await removeManualItem((await db.listItems.toArray())[0]!.id);
    await addManualItems(WEEK, 'milk');
    expect(names((await list()).quick)).toEqual(['Semi-skimmed milk']);
  });

  it('does the same for a meal that was taken off the plan', async () => {
    const id = await saveRecipe({ name: 'Cake', servings: 2, ingredientsText: '300 g butter' });
    const meal = await addMeal(TODAY, id, 2);
    await moveToDetailed(WEEK, ['butter']);
    await removeMeal(meal);
    await addMeal(TODAY, id, 2);
    expect(names((await list()).quick)).toEqual(['Butter']);
  });

  it('keeps the chosen store when more is added without choosing', async () => {
    await addPicked(WEEK, '250 g butter', { storeId: 'aldi', productId: 'test-aldi-butter' });
    await addPicked(WEEK, '250 g butter', null);
    const { shopping } = await list();
    expect(shopping[0]).toMatchObject({ storeId: 'aldi' });
    expect(shopping[0]!.costs.aldi).toBe(370);
  });

  it('can choose a store that has no price yet, without inventing one', async () => {
    await saveSetting('country', 'IT');
    await addPicked(WEEK, '1 kg bananas', { storeId: 'conad', productId: null });
    const { shopping, total, unpriced } = await list();
    expect(shopping[0]).toMatchObject({ storeId: 'conad', quote: null });
    expect([total, unpriced]).toEqual([0, 1]);
  });

  it('shows what was chosen even when some is at home', async () => {
    await addStock('rice');
    await addPicked(WEEK, '1 kg rice', { storeId: 'aldi', productId: 'test-aldi-rice' });
    expect(names((await list()).shopping)).toEqual(['Long grain rice']);
  });
});

describe('what is remembered about the lists', () => {
  it('follows a name the user explains later', async () => {
    await addManualItems(WEEK, '250 g burrow');
    await moveToDetailed(WEEK, ['name=burrow']);
    await addIngredientName('burrow', 'butter');
    expect(names((await list()).shopping)).toEqual(['Butter']);
  });

  it('is in the backup', async () => {
    await addManualItems(WEEK, 'milk');
    await pick(WEEK, 'milk', 'aldi', 'test-aldi-milk');
    const file = JSON.stringify(await exportBackup());
    await Promise.all(db.tables.map((t) => t.clear()));
    await importBackup(file);
    expect((await list()).shopping[0]).toMatchObject({ itemKey: 'milk', storeId: 'aldi' });
  });

  it('says where something typed has gone', async () => {
    await addManualItems(WEEK, 'milk');
    await moveToDetailed(WEEK, ['milk']);
    expect(await addManualItems(WEEK, '2 milk\n3 onions')).toEqual(['milk', 'onion']);
  });
});
