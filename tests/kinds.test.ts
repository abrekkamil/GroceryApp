import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportBackup, importBackup, isValid } from '../src/data/backup';
import { db } from '../src/data/db';
import { addStock, cookMeal, haveAtHome, loadStock, putAway, uncookMeal } from '../src/data/home';
import { addPicked, chooseKind, moveToDetailed, moveToQuick, pick } from '../src/data/lists';
import { loadPrices, setPrice } from '../src/data/prices';
import {
  activeStores, addManualItems, addMeal, loadIngredients, loadSettings, loadWeek, removeManualItem, saveRecipe, saveSetting,
  setStatus,
} from '../src/data/store';
import { choicesFor, findProducts } from '../src/domain/choices';
import { INGREDIENTS, kindsOf } from '../src/domain/ingredients';
import { PriceBook, type Price, type Product } from '../src/domain/pricing';
import { buildWeekList } from '../src/domain/rows';
import { ingredientsById, matcher } from './helpers';

const WEEK = '2026-12-21';
const TODAY = '2026-12-24';
const read = (name: string) => matcher.match(name).ingredient?.id;

async function list(week = WEEK) {
  const settings = await loadSettings();
  const { current, all } = activeStores(settings);
  return buildWeekList({ ...(await loadWeek(week, WEEK)), prices: await loadPrices(TODAY), storeId: current, storeIds: all });
}
const row = async (key = 'apple:g') => (await list()).rows.find((r) => r.line.key === key)!;
const stock = async () => Object.fromEntries((await loadStock()).map((s) => [s.key, s.amount]));

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await saveSetting('country', 'UK');
});

describe('kinds of one thing', () => {
  it('are read from what is typed, in both languages', () => {
    expect(['gala apples', 'Royal Gala apples', 'pink lady', 'mele golden', 'Granny Smith apples', 'mele renette'].map(read)).toEqual([
      'apple-gala', 'apple-gala', 'apple-pink-lady', 'apple-golden', 'apple-granny-smith', 'apple-renetta',
    ]);
    expect(['new potatoes', 'red peppers', 'uva bianca', 'vine tomatoes', 'pere abate'].map(read)).toEqual([
      'potato-new', 'bell-pepper-red', 'grapes-green', 'tomato-vine', 'pear-abate',
    ]);
  });

  it('leave the plain name as it was', () => {
    expect(['apples', 'mele', 'peppers', 'patate', 'grapes'].map(read)).toEqual(['apple', 'apple', 'bell-pepper', 'potato', 'grapes']);
  });

  it('are never guessed: a kind that is not known stays as written', () => {
    expect(matcher.match('zorblax apples')).toMatchObject({ ingredient: null, suggestion: { id: 'apple' } });
    expect(matcher.match('gala pie').ingredient).toBeNull();
  });

  it('weigh the same and stand in the same aisle as the plain thing', () => {
    for (const i of INGREDIENTS.filter((x) => x.kindOf)) {
      const plain = ingredientsById.get(i.kindOf!)!;
      expect(plain, i.id).toBeTruthy();
      expect(plain.kindOf, i.id).toBeUndefined();
      expect([i.aisle, i.base, i.cupboard], i.id).toEqual([plain.aisle, plain.base, plain.cupboard]);
      expect(i.short, i.id).toBeTruthy();
    }
    expect(kindsOf('apple').length).toBeGreaterThan(8);
    expect(kindsOf('spaghetti')).toEqual([]);
  });
});

describe('choosing a kind on the list', () => {
  it('starts as any kind, with the products of every kind to choose from', async () => {
    await addManualItems(WEEK, '4 apples');
    const { need, line } = await row();
    expect(line.nameEn).toBe('Apple');
    const { choices } = choicesFor(await loadPrices(TODAY), ['aldi'], need);
    expect(choices.map((c) => c.product.itemKey).sort()).toEqual(['apple-gala', 'apple-granny-smith', 'apple-pink-lady']);
  });

  it('shows the kind and its price, and no other kind\'s', async () => {
    await saveSetting('store', { UK: 'aldi', IT: 'coop' });
    await addManualItems(WEEK, '4 apples');
    await moveToDetailed(WEEK, ['apple']);
    expect((await row()).quote!.product.name).toBe('Gala apples, 6');
    await chooseKind(WEEK, 'apple', 'apple-pink-lady');
    const pink = await row();
    expect(pink.line).toMatchObject({ nameEn: 'Pink Lady apples', nameIt: 'Mele Pink Lady', key: 'apple:g' });
    expect(pink.quote!.product.name).toBe('Pink Lady apples, 6');
    expect(pink.costs.aldi).toBe(285);
    expect(pink.detailed).toBe(true);

    // Nobody has a price for these.
    await chooseKind(WEEK, 'apple', 'apple-jazz');
    expect(await row()).toMatchObject({ quote: null, costs: { aldi: null, tesco: null, asda: null, morrisons: null } });
    await chooseKind(WEEK, 'apple', null);
    expect((await row()).line.nameEn).toBe('Apple');
  });

  it('follows from the product chosen', async () => {
    await addManualItems(WEEK, '4 apples');
    await pick(WEEK, 'apple', 'aldi', 'test-aldi-apple-pink-lady', 'apple-pink-lady');
    const pink = await row();
    expect(pink).toMatchObject({ storeId: 'aldi', detailed: true, line: { nameEn: 'Pink Lady apples' } });
    expect(pink.quote!.product.id).toBe('test-aldi-apple-pink-lady');
  });

  it('is kept on the quick list and when the item moves', async () => {
    await addManualItems(WEEK, 'apples');
    await chooseKind(WEEK, 'apple', 'apple-gala');
    const quick = async () => (await list()).quick.map((r) => r.line.nameEn);
    expect(await quick()).toEqual(['Gala apples']);
    await moveToDetailed(WEEK, ['apple']);
    expect((await list()).shopping.map((r) => r.line.nameEn)).toEqual(['Gala apples']);
    await moveToQuick(WEEK, ['apple']);
    expect(await quick()).toEqual(['Gala apples']);
  });

  it('is forgotten when the item leaves the list', async () => {
    await addManualItems(WEEK, 'apples');
    await chooseKind(WEEK, 'apple', 'apple-gala');
    await removeManualItem((await db.listItems.toArray())[0]!.id);
    await addManualItems(WEEK, 'apples');
    expect((await list()).rows.map((r) => r.line.nameEn)).toEqual(['Apple']);
  });

  it('is not undone by adding more of the same', async () => {
    await addManualItems(WEEK, '4 apples');
    await chooseKind(WEEK, 'apple', 'apple-gala');
    await addPicked(WEEK, '2 apples', { storeId: 'aldi', productId: null });
    expect((await row()).line).toMatchObject({ nameEn: 'Gala apples', amount: 900 });
  });

  it('keeps two kinds apart when both were typed', async () => {
    await addManualItems(WEEK, '4 gala apples\n2 pink lady apples');
    await moveToDetailed(WEEK, ['apple-gala', 'apple-pink-lady']);
    await saveSetting('store', { UK: 'aldi', IT: 'coop' });
    const { shopping, total } = await list();
    expect(Object.fromEntries(shopping.map((r) => [r.line.nameEn, r.costs.aldi]))).toEqual({ 'Gala apples': 159, 'Pink Lady apples': 285 });
    expect(total).toBe(159 + 285);
  });

  it('survives a backup, and the other phones accept it', async () => {
    await addManualItems(WEEK, 'apples');
    await chooseKind(WEEK, 'apple', 'apple-gala');
    for (const saved of await db.detailed.toArray()) expect(isValid('detailed', saved)).toBe(true);
    expect(isValid('detailed', { week: WEEK, itemKey: 'apple', on: true, storeId: null, kind: 7, updatedAt: 1 })).toBe(false);
    const file = JSON.stringify(await exportBackup());
    await Promise.all(db.tables.map((t) => t.clear()));
    await importBackup(file);
    expect((await row('apple:none')).line.nameEn).toBe('Gala apples');
  });
});

describe('finding a product', () => {
  const find = async (query: string) => findProducts(query, await loadIngredients()).map((f) => f.line.ingredientId);

  it('gives the plain thing, and leaves its kinds for the next step', async () => {
    const found = await find('apple');
    expect(found[0]).toBe('apple');
    expect(found.filter((id) => ingredientsById.get(id!)?.kindOf === 'apple')).toEqual([]);
  });

  it('gives the kind when that is what was typed', async () => {
    expect((await find('gala'))[0]).toBe('apple-gala');
    expect((await find('pink'))[0]).toBe('apple-pink-lady');
    expect((await find('2 gala apples'))[0]).toBe('apple-gala');
    await addPicked(WEEK, '2 gala apples', { storeId: 'aldi', productId: 'test-aldi-apple-gala' });
    expect(await row('apple-gala:g')).toMatchObject({ detailed: true, storeId: 'aldi', line: { amount: 300 } });
  });
});

describe('kinds at home', () => {
  const recipe = async (ingredientsText: string) => {
    const id = await saveRecipe({ name: 'Cake', servings: 2, ingredientsText });
    return addMeal(TODAY, id, 2);
  };

  it('any kind does for a recipe that only says apples', async () => {
    await recipe('4 apples');
    await addStock('3 gala apples\n1 pink lady apple');
    expect((await row()).status.state).toBe('at-home');
  });

  it('do not stand in for another kind', async () => {
    await addManualItems(WEEK, '4 pink lady apples');
    await addStock('4 gala apples');
    expect((await row('apple-pink-lady:g')).status).toMatchObject({ state: 'to-buy', remaining: 600 });
    // Apples of an unknown kind do.
    await addStock('4 apples');
    expect((await row('apple-pink-lady:g')).status.state).toBe('at-home');
  });

  it('do not count twice', async () => {
    await recipe('4 apples');
    await addManualItems(WEEK, '4 gala apples');
    await addStock('4 gala apples');
    expect((await row('apple-gala:g')).status.state).toBe('at-home');
    expect((await row()).status).toMatchObject({ state: 'to-buy', remaining: 600 });
  });

  it('are put away under their own name, and leave the list', async () => {
    await addManualItems(WEEK, '4 apples');
    await chooseKind(WEEK, 'apple', 'apple-gala');
    await setStatus(WEEK, 'apple:g', 'bought', 600);
    await putAway(WEEK);
    expect((await loadStock()).map((s) => [s.key, s.name, s.amount])).toEqual([['apple-gala:g', 'Gala apples', 600]]);
    expect((await row()).status.state).toBe('at-home');
  });

  it('are used up by cooking, and come back when that is undone', async () => {
    const meal = await recipe('4 apples');
    await addStock('1 apple\n6 gala apples');
    await cookMeal(meal);
    expect(await stock()).toEqual({ 'apple-gala:g': 450 });
    await uncookMeal(meal);
    expect(await stock()).toEqual({ 'apple:g': 150, 'apple-gala:g': 900 });
  });

  it('are taken by an earlier week first', async () => {
    await recipe('4 apples');
    await addStock('4 gala apples');
    await addManualItems('2026-12-28', '4 apples');
    expect((await list('2026-12-28')).rows.find((r) => r.line.key === 'apple:g')!.status.remaining).toBe(600);
  });

  it('are kept when the user already has them', async () => {
    await addManualItems(WEEK, '4 apples');
    await chooseKind(WEEK, 'apple', 'apple-gala');
    const { line, need } = await row();
    await haveAtHome({ ...line, name: line.nameEn, key: `${need.itemKey}:${line.unit}` });
    expect(await stock()).toEqual({ 'apple-gala:g': 600 });
    expect((await row()).status.state).toBe('at-home');
  });
});

describe('things sold by the piece but used by weight', () => {
  const base = { storeId: 'aldi', itemKey: 'apple-gala', ownBrand: true, updatedAt: 0, deletedAt: null };
  const six: Product = { ...base, id: 'six', name: 'Gala apples, 6', packSize: 6, packUnit: 'piece', gPerPiece: 150, loose: false };
  const price: Price = {
    id: 'p', productId: 'six', pence: 159, type: 'normal', source: 'online', seenOn: TODAY, validTo: null, createdAt: 0,
  };
  const book = new PriceBook({ products: [six], prices: [price], choices: [], cards: [], today: TODAY });

  it('cost whole packs', () => {
    const quote = (amount: number) => book.quote('aldi', { itemKey: 'apple-gala', amount, unit: 'g' });
    expect(quote(300)).toMatchObject({ cost: 159, packs: 1, buys: 900 });
    expect(quote(1000)).toMatchObject({ cost: 318, packs: 2, buys: 1800 });
    expect(book.quote('aldi', { itemKey: 'apple-gala', amount: 7, unit: 'piece' })).toMatchObject({ packs: 2, buys: 12 });
  });

  it('show the price of one, not a price per kilo that nobody has seen', () => {
    expect(book.offers('aldi', { itemKey: 'apple-gala', amount: 300, unit: 'g' })[0]!.perUnit).toEqual({ pence: 27, unit: 'piece' });
  });

  it('can be typed that way, and replace the price found online', async () => {
    const input = {
      storeId: 'aldi', itemKey: 'apple-gala', name: 'Gala apples, 6', packSize: 6, packUnit: 'piece' as const, gPerPiece: 150,
      loose: false, type: 'normal' as const, validTo: null,
    };
    await setPrice({ ...input, pence: 175 }, TODAY);
    expect(await db.products.count()).toBe(0);
    await setPrice({ ...input, storeId: 'tesco', packSize: 4, name: 'Gala apples, 4', pence: 120 }, TODAY);
    const prices = await loadPrices(TODAY);
    const need = { itemKey: 'apple-gala', amount: 300, unit: 'g' as const };
    expect(prices.quote('aldi', need)!.cost).toBe(175);
    expect(prices.quote('tesco', need)).toMatchObject({ cost: 120, buys: 600 });
  });
});

describe('the prices of apples found on 24 December 2026', () => {
  it('say when they were seen, and when the sources did not agree', async () => {
    const prices = await loadPrices(TODAY);
    const need = { itemKey: 'apple', amount: 300, unit: 'g' as const };
    const { choices, missing } = choicesFor(prices, ['tesco', 'aldi', 'asda', 'morrisons'], need);
    expect(missing).toEqual([]);
    for (const { price } of choices) expect(price).toMatchObject({ source: 'online', seenOn: TODAY });
    const unsure = choices.filter((c) => c.price.unsure).map((c) => c.storeId);
    expect(new Set(unsure)).toEqual(new Set(['tesco', 'asda']));
  });

  it('stop being used after 14 days', async () => {
    expect((await loadPrices('2027-01-06')).quote('aldi', { itemKey: 'apple', amount: 300, unit: 'g' })?.cost).toBe(159);
    expect((await loadPrices('2027-01-07')).quote('aldi', { itemKey: 'apple', amount: 300, unit: 'g' })).toBeNull();
  });
});
