import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportBackup, importBackup } from '../src/data/backup';
import { db } from '../src/data/db';
import { addStock, cookMeal, loadStock, putAway, setStock, uncookMeal, useUp } from '../src/data/home';
import { loadPrices, setPrice } from '../src/data/prices';
import { addMeal, loadWeek, saveRecipe, setStatus } from '../src/data/store';
import { homeFor } from '../src/domain/home';
import { applyStatus } from '../src/domain/status';

const WEEK = '2026-12-21';
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

const plan = async (text: string, date = '2026-12-23') => {
  const id = await saveRecipe({ name: 'Dish', servings: 4, ingredientsText: text });
  return addMeal(date, id, 4);
};
const states = async () => {
  const { lines, statuses, stock } = await loadWeek(WEEK);
  return Object.fromEntries(
    lines.map((l) => {
      const s = applyStatus(l, statuses.get(l.key), homeFor(l, stock));
      return [l.key, [s.state, s.remaining]];
    }),
  );
};
const stock = async () => Object.fromEntries((await loadStock()).map((s) => [s.key, s.amount]));

describe('what is at home', () => {
  it('reads what the user types and adds to what is there', async () => {
    await addStock('1 kg rice\n3 onions\nolive oil');
    await addStock('500 g di riso');
    expect(await stock()).toEqual({ 'rice:g': 1500, 'onion:g': 450, 'olive-oil:none': null });
  });

  it('takes what is at home off the list', async () => {
    await plan('5 onions\n400 g spaghetti\n2 leeks');
    await addStock('2 onions\n500 g spaghetti');
    expect(await states()).toEqual({
      'onion:g': ['to-buy', 450],
      'leek:g': ['to-buy', 400],
      'spaghetti:g': ['at-home', 0],
    });
  });

  it('stops asking about a cupboard item that is at home', async () => {
    await plan('2 tbsp olive oil');
    expect((await states())['olive-oil:ml']![0]).toBe('check');
    await addStock('olive oil');
    expect((await states())['olive-oil:ml']![0]).toBe('at-home');
  });

  it('lets the user buy it anyway', async () => {
    await plan('2 onions');
    await addStock('1 kg onions');
    await setStatus(WEEK, 'onion:g', 'to-buy', null);
    expect(await states()).toEqual({ 'onion:g': ['to-buy', 300] });
  });

  it('forgets an item that is used up, and brings it back on the list', async () => {
    await plan('2 onions');
    await addStock('2 onions');
    await useUp('onion:g');
    expect(await stock()).toEqual({});
    expect(await states()).toEqual({ 'onion:g': ['to-buy', 300] });
  });

  it('keeps a use-by date and a corrected amount', async () => {
    await addStock('500 g yogurt');
    await setStock('yogurt:g', { amount: 200, useBy: '2026-12-26' });
    expect((await loadStock())[0]).toMatchObject({ amount: 200, useBy: '2026-12-26' });
  });
});

describe('putting the shopping away', () => {
  it('moves bought items home without asking for them again', async () => {
    await plan('2 onions\n400 g spaghetti\n1 leek');
    await setStatus(WEEK, 'onion:g', 'bought', 300);
    await setStatus(WEEK, 'spaghetti:g', 'bought', 500);
    expect(await putAway(WEEK)).toBe(2);
    expect(await stock()).toEqual({ 'onion:g': 300, 'spaghetti:g': 500 });
    expect(await states()).toEqual({
      'onion:g': ['at-home', 0],
      'spaghetti:g': ['at-home', 0],
      'leek:g': ['to-buy', 200],
    });
    expect(await putAway(WEEK)).toBe(0);
  });

  it('does not record a spoonful when a whole bottle was bought', async () => {
    await plan('2 tbsp olive oil');
    await setStatus(WEEK, 'olive-oil:ml', 'bought', null);
    await putAway(WEEK);
    expect(await stock()).toEqual({ 'olive-oil:none': null });
  });
});

describe('cooking a meal', () => {
  it('uses up its ingredients and takes it off the list', async () => {
    const meal = await plan('2 onions\n400 g spaghetti');
    await plan('1 onion', '2026-12-24');
    await addStock('3 onions\n500 g spaghetti');
    await cookMeal(meal);
    expect(await stock()).toEqual({ 'onion:g': 150, 'spaghetti:g': 100 });
    expect(await states()).toEqual({ 'onion:g': ['at-home', 0] });
  });

  it('never goes below nothing, and undo puts back exactly what was taken', async () => {
    const meal = await plan('5 onions\n1 leek');
    await addStock('2 onions');
    await cookMeal(meal);
    expect(await stock()).toEqual({});
    await uncookMeal(meal);
    expect(await stock()).toEqual({ 'onion:g': 300 });
    expect((await states())['onion:g']).toEqual(['to-buy', 450]);
  });
});

describe('planning more than one week', () => {
  const NEXT = '2026-12-28';
  const nextWeek = async () => {
    const { lines, statuses, stock } = await loadWeek(NEXT, WEEK);
    return lines.map((l) => [l.key, applyStatus(l, statuses.get(l.key), homeFor(l, stock)).remaining]);
  };

  it('keeps back what this week still needs', async () => {
    await plan('600 g rice');
    await plan('600 g rice', '2026-12-30');
    await addStock('1 kg rice');
    expect(await nextWeek()).toEqual([['rice:g', 200]]);
  });

  it('does not count a meal twice once it is cooked', async () => {
    const meal = await plan('600 g rice');
    await plan('600 g rice', '2026-12-30');
    await addStock('1 kg rice');
    await cookMeal(meal);
    expect(await nextWeek()).toEqual([['rice:g', 200]]);
  });

  it('leaves nothing when this week needs all of it', async () => {
    await plan('600 g rice');
    await plan('600 g rice', '2026-12-30');
    await addStock('300 g rice');
    expect(await nextWeek()).toEqual([['rice:g', 600]]);
  });
});

describe('prices the user types', () => {
  const onions = { itemKey: 'onion', amount: 600, unit: 'g' as const };

  it('saves a price and uses it', async () => {
    await setPrice({ storeId: 'tesco', itemKey: 'onion', name: 'Onion', pence: 120, packSize: 1000, packUnit: 'g', loose: false, type: 'normal', validTo: null }, '2026-12-24');
    const book = await loadPrices('2026-12-24');
    expect(book.quote('tesco', onions)).toMatchObject({ cost: 120, price: { source: 'user', seenOn: '2026-12-24' } });
    expect(book.quote('aldi', onions)).toMatchObject({ cost: 95, price: { source: 'online' } });
  });

  it('keeps the history when a price changes', async () => {
    const input = { storeId: 'tesco', itemKey: 'onion', name: 'Onion', packSize: 1000, packUnit: 'g' as const, loose: false, type: 'normal' as const, validTo: null };
    await setPrice({ ...input, pence: 120 }, '2026-12-24');
    await setPrice({ ...input, pence: 135 }, '2026-12-24');
    expect((await loadPrices('2026-12-24')).quote('tesco', onions)?.cost).toBe(135);
    expect(await db.products.count()).toBe(1);
    expect(await db.prices.count()).toBe(2);
  });
});

describe('backup of the new sections', () => {
  it('restores home stock and typed prices', async () => {
    await addStock('3 onions');
    await setPrice({ storeId: 'aldi', itemKey: 'leek', name: 'Leek', pence: 99, packSize: null, packUnit: 'g', loose: false, type: 'normal', validTo: null }, '2026-12-24');
    const file = JSON.stringify(await exportBackup());
    await Promise.all(db.tables.map((t) => t.clear()));
    await importBackup(file);
    expect(await stock()).toEqual({ 'onion:g': 450 });
    expect((await loadPrices('2026-12-24')).quote('aldi', { itemKey: 'leek', amount: 200, unit: 'g' })?.cost).toBe(99);
  });
});
