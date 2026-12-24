import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportBackup, importBackup, isValid } from '../src/data/backup';
import { db } from '../src/data/db';
import { addStock, loadStock } from '../src/data/home';
import { alreadyHave, moveToDetailed, pick, putBack, takeOff, tick } from '../src/data/lists';
import { loadPrices } from '../src/data/prices';
import {
  activeStores, addManualItems, addMeal, changeMealServings, loadIngredients, loadSettings, loadWeek, saveRecipe, saveSetting,
} from '../src/data/store';
import { findProducts } from '../src/domain/choices';
import { buildWeekList } from '../src/domain/rows';

const WEEK = '2026-12-21';
const TODAY = '2026-12-24';

async function list(week = WEEK) {
  const settings = await loadSettings();
  const { current, all } = activeStores(settings);
  return buildWeekList({ ...(await loadWeek(week, WEEK)), prices: await loadPrices(TODAY), storeId: current, storeIds: all });
}
const names = (rows: { line: { nameEn: string } }[]) => rows.map((r) => r.line.nameEn).sort();
const row = async (itemKey: string) => (await list()).rows.find((r) => r.itemKey === itemKey)!;
const off = async (itemKey: string) => takeOff(WEEK, (await row(itemKey)).line);
const soup = async (text = '3 onions', servings = 2) => {
  const id = await saveRecipe({ name: 'Soup', servings, ingredientsText: text });
  return { id, meal: await addMeal(TODAY, id, servings) };
};

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await saveSetting('country', 'UK');
});

describe('deleting from the list', () => {
  it('deletes what was typed, and brings it back with undo', async () => {
    await addManualItems(WEEK, 'milk\nbutter');
    const undo = await off('butter');
    expect(names((await list()).rows)).toEqual(['Semi-skimmed milk']);
    await undo();
    expect(names((await list()).quick)).toEqual(['Butter', 'Semi-skimmed milk']);
  });

  it('deletes everything typed for that line at once', async () => {
    await addManualItems(WEEK, '2 onions\n3 onions');
    await off('onion');
    expect((await list()).rows).toEqual([]);
  });

  it('puts it back on the list, store and tick it had', async () => {
    await addManualItems(WEEK, '250 g butter');
    await pick(WEEK, 'butter', 'aldi', 'test-aldi-butter');
    await tick(WEEK, await row('butter'));
    const undo = await off('butter');
    expect((await list()).total).toBe(0);
    await undo();
    expect(await row('butter')).toMatchObject({ detailed: true, storeId: 'aldi', status: { state: 'bought' } });
  });

  it('comes back unticked when it is typed again', async () => {
    await addManualItems(WEEK, 'milk');
    await tick(WEEK, await row('milk'));
    await off('milk');
    await addManualItems(WEEK, 'milk');
    expect((await row('milk')).status.state).toBe('to-buy');
  });

  it("leaves a recipe's ingredient off this week without changing the recipe", async () => {
    const { id } = await soup('3 onions\n400 g spaghetti');
    await moveToDetailed(WEEK, ['onion']);
    await off('onion');
    const { rows, quick, shopping, total, unpriced } = await list();
    expect([names(quick), names(shopping), total, unpriced]).toEqual([['Spaghetti'], [], 0, 0]);
    expect(rows.find((r) => r.itemKey === 'onion')!.status.state).toBe('off');
    expect((await db.recipes.get(id))!.ingredientsText).toContain('3 onions');
    await addMeal('2026-12-29', id, 2);
    expect(names((await list('2026-12-28')).quick)).toEqual(['Onion', 'Spaghetti']);
  });

  it('puts a left out ingredient back where it was', async () => {
    await soup();
    await moveToDetailed(WEEK, ['onion']);
    await off('onion');
    await putBack(WEEK, (await row('onion')).line);
    expect(names((await list()).shopping)).toEqual(['Onion']);
  });

  it('handles something both typed and in a recipe', async () => {
    await soup('300 g onions');
    await addManualItems(WEEK, '2 onions');
    const undo = await off('onion');
    expect((await list()).quick).toEqual([]);
    expect(await row('onion')).toMatchObject({ line: { amount: 300 }, status: { state: 'off' } });
    await undo();
    expect(await row('onion')).toMatchObject({ line: { amount: 600 }, status: { state: 'to-buy', remaining: 600 } });
  });

  it('still leaves it off when only the typed part had an amount', async () => {
    await soup('basil');
    await addManualItems(WEEK, '30 g basil');
    const undo = await off('basil');
    expect((await list()).quick).toEqual([]);
    await undo();
    expect(names((await list()).quick)).toEqual(['Fresh basil']);
  });

  it('leaves another line of the same thing alone', async () => {
    await addManualItems(WEEK, '500 g onions\n2 packs onions');
    const lines = (await list()).quick;
    expect(lines).toHaveLength(2);
    await takeOff(WEEK, lines[0]!.line);
    expect((await list()).quick.map((r) => r.line.key)).toEqual([lines[1]!.line.key]);
  });

  it('works for a cupboard item that was never needed', async () => {
    await soup('2 tbsp olive oil');
    expect((await row('olive-oil')).status.state).toBe('check');
    await off('olive-oil');
    expect((await row('olive-oil')).status.state).toBe('off');
    await putBack(WEEK, (await row('olive-oil')).line);
    expect((await row('olive-oil')).status.state).toBe('check');
  });
});

describe('something left off never goes missing when it is asked for again', () => {
  it('returns to the quick list when it is typed', async () => {
    await soup('basil');
    await moveToDetailed(WEEK, ['basil']);
    await off('basil');
    await addManualItems(WEEK, 'basil');
    expect(names((await list()).quick)).toEqual(['Fresh basil']);
  });

  it('returns in full when another meal needs it', async () => {
    const { id } = await soup('basil\n3 onions');
    await off('basil');
    await off('onion');
    await addMeal('2026-12-25', id, 2);
    expect((await list()).quick.map((r) => [r.itemKey, r.status.remaining]).sort()).toEqual([['basil', null], ['onion', 900]]);
  });

  it('returns when the meal grows, and stays off when it shrinks', async () => {
    const { meal } = await soup('3 onions', 3);
    await off('onion');
    await changeMealServings(meal, -1);
    expect((await row('onion')).status.state).toBe('off');
    await changeMealServings(meal, 2);
    expect((await row('onion')).status).toMatchObject({ state: 'to-buy', remaining: 600 });
  });
});

describe('already have it', () => {
  it('takes it off the list and out of the total, and keeps it at home', async () => {
    await addManualItems(WEEK, '250 g butter');
    await moveToDetailed(WEEK, ['butter']);
    await tick(WEEK, await row('butter'));
    expect((await list()).total).toBe(195);
    const { line, need } = await row('butter');
    await alreadyHave(WEEK, line, need.itemKey);
    expect(await list()).toMatchObject({ total: 0, shopping: [] });
    expect((await loadStock()).map((s) => [s.key, s.amount])).toEqual([['butter:g', 250]]);
  });

  it('keeps a cupboard item as "some", not as the spoonful a recipe needs', async () => {
    await soup('2 tbsp olive oil');
    await alreadyHave(WEEK, (await row('olive-oil')).line);
    expect((await loadStock()).map((s) => [s.key, s.amount])).toEqual([['olive-oil:none', null]]);
    expect((await row('olive-oil')).status.state).toBe('at-home');
  });
});

describe('left off items in backups and on other phones', () => {
  it('are kept', async () => {
    await soup();
    await off('onion');
    expect(isValid('listStatus', (await db.listStatus.toArray())[0]!)).toBe(true);
    const backup = await exportBackup();
    await Promise.all(db.tables.map((t) => t.clear()));
    await importBackup(JSON.stringify(backup));
    expect((await row('onion')).status.state).toBe('off');
  });
});

describe('water', () => {
  it('can be typed, though a recipe never asks for it', async () => {
    await soup('1 l water\n3 onions');
    expect(names((await list()).quick)).toEqual(['Onion']);
    expect(await addManualItems(WEEK, 'water')).toEqual(['water']);
    expect(names((await list()).quick)).toEqual(['Onion', 'Water']);
    expect((await row('water')).line.sources).toHaveLength(1);
  });

  it.each([['2 water', 2, 'pack'], ['6 l water', 6000, 'ml'], ['acqua', null, null]])('reads "%s"', async (text, amount, unit) => {
    await addManualItems(WEEK, text);
    expect((await row('water')).line).toMatchObject({ amount, unit });
  });

  it('comes still or sparkling', async () => {
    const all = await loadIngredients();
    const found = (query: string) => findProducts(query, all).map((f) => f.line.ingredientId);
    expect(found('water')[0]).toBe('water');
    expect(found('acqua')[0]).toBe('water');
    expect(found('sparkling water')[0]).toBe('sparkling-water');
    await addManualItems(WEEK, 'water');
    await pick(WEEK, 'water', 'aldi', null, 'sparkling-water');
    expect((await row('water')).line.nameEn).toBe('Sparkling water');
  });

  it('can be kept at home', async () => {
    await addStock('6 l water');
    expect((await loadStock()).map((s) => [s.key, s.amount])).toEqual([['water:ml', 6000]]);
  });
});
