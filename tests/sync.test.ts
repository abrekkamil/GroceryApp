import 'fake-indexeddb/auto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildWeekList } from '../src/domain/rows';
import type { Remote } from '../src/data/sync';
import { TestServer } from './server';

const WEEK = '2026-12-21';
const DAY = '2026-12-24';
let server: TestServer;
let household: string;
let people: string[];
let count = 0;

/** Loads the whole app a second time, with its own storage, as another phone would. */
async function phone(person: number) {
  const saved = new Map([['shopping-list:space', JSON.stringify({ id: `phone${++count}`, name: 'Home' })]]);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  });
  vi.resetModules();
  const [{ db }, store, lists, home, names, prices, receipts, sync] = await Promise.all([
    import('../src/data/db'), import('../src/data/store'), import('../src/data/lists'), import('../src/data/home'),
    import('../src/data/names'), import('../src/data/prices'), import('../src/data/receipts'), import('../src/data/sync'),
  ]);
  const remote = server.remote(people[person]!, household);
  return {
    db, remote, waiting: sync.waiting, syncWith: sync.syncOnce,
    ...store, ...lists, ...home, ...names, ...prices, ...receipts,
    sync: () => sync.syncOnce(remote),
    list: async () => {
      const { current, all } = store.activeStores(await store.loadSettings());
      return buildWeekList({ ...(await store.loadWeek(WEEK)), prices: await prices.loadPrices(DAY), storeId: current, storeIds: all });
    },
  };
}
type Phone = Awaited<ReturnType<typeof phone>>;
const names = async (p: Phone) => (await p.list()).rows.map((r) => r.line.nameEn).sort();
const state = async (p: Phone, key: string) => (await p.list()).rows.find((r) => r.line.key === key)?.status.state;

let ana: Phone;
let ben: Phone;
const both = async () => {
  await ana.sync();
  await ben.sync();
  await ana.sync();
};

beforeAll(async () => {
  server = await TestServer.start();
});
beforeEach(async () => {
  people = [await server.user(`a${++count}@example.com`), await server.user(`b${count}@example.com`)];
  household = await server.call(people[0]!, 'create_household', 'Home', 'Ana');
  await server.call(people[1]!, 'join_household', await server.call(people[0]!, 'create_invite', household), 'Ben');
  ana = await phone(0);
  ben = await phone(1);
});
afterEach(() => vi.useRealTimers());

describe('two phones with one list', () => {
  it('see what the other adds, ticks and removes', async () => {
    await ana.addManualItems(WEEK, 'milk\n6 eggs');
    await both();
    expect(await names(ben)).toEqual(['Eggs', 'Semi-skimmed milk']);

    await ben.setStatus(WEEK, 'egg:piece', 'bought', 6);
    await ben.sync();
    await ana.sync();
    expect(await state(ana, 'egg:piece')).toBe('bought');

    const milk = (await ana.db.listItems.toArray()).find((i) => i.ingredientId === 'milk')!;
    await ana.removeManualItem(milk.id);
    await both();
    expect(await names(ben)).toEqual(['Eggs']);
  });

  it('keep both people\'s ticks when both were without a signal', async () => {
    await ana.addManualItems(WEEK, 'milk\n6 eggs\n250 g butter');
    await both();
    await ana.setStatus(WEEK, 'milk:none', 'bought', null);
    await ben.setStatus(WEEK, 'egg:piece', 'bought', 6);
    await ben.setStatus(WEEK, 'butter:g', 'bought', 250);
    await both();
    for (const p of [ana, ben]) {
      expect(await Promise.all(['milk:none', 'egg:piece', 'butter:g'].map((k) => state(p, k)))).toEqual(['bought', 'bought', 'bought']);
    }
  });

  it('share the detailed list, the product chosen and its price', async () => {
    await ana.addManualItems(WEEK, '250 g butter\n1 kg burrata');
    await ana.pick(WEEK, 'butter', 'aldi', 'test-aldi-butter');
    await ana.setPrice({ storeId: 'tesco', itemKey: 'name=burrata', name: 'Burrata', pence: 210, packSize: null, packUnit: 'piece', loose: false, type: 'normal', validTo: null }, DAY);
    await both();
    const { shopping } = await ben.list();
    expect(shopping).toMatchObject([{ itemKey: 'butter', storeId: 'aldi' }]);
    expect(await ben.db.prices.toArray()).toMatchObject([{ pence: 210 }]);
  });

  it('share recipes, the week and food at home', async () => {
    const id = await ana.saveRecipe({ name: 'Cake', servings: 2, ingredientsText: '300 g butter\n2 eggs' });
    await ana.addMeal(DAY, id, 4);
    await ana.addStock('1 egg');
    await both();
    const { rows } = await ben.list();
    expect(rows.map((r) => [r.line.key, r.line.amount, r.atHome])).toEqual(expect.arrayContaining([['butter:g', 600, 0], ['egg:piece', 4, 1]]));

    await ben.saveRecipe({ id, name: 'Cake', servings: 2, ingredientsText: '100 g butter' });
    await both();
    expect((await ana.list()).rows.map((r) => [r.line.key, r.line.amount])).toEqual([['butter:g', 200]]);
  });

  it('understand a name the other phone was taught', async () => {
    await ben.addManualItems(WEEK, '250 g burrow');
    await both();
    await ana.addIngredientName('burrow', 'butter');
    await both();
    await both();
    expect(await names(ben)).toEqual(['Butter']);
    expect(await names(ana)).toEqual(['Butter']);
  });

  it('count food at home once, also after "some" became an amount', async () => {
    await ana.addStock('rice');
    await both();
    await ana.addStock('1 kg rice');
    await both();
    expect((await ben.loadStock()).map((s) => [s.key, s.amount])).toEqual([['rice:g', 1000]]);
  });

  it('keep their own country and stores', async () => {
    await ana.saveSetting('country', 'IT');
    await both();
    expect((await ben.loadSettings()).country).toBe('UK');
  });
});

describe('a poor signal', () => {
  it('loses nothing: changes wait on the phone and are sent later', async () => {
    const offline: Remote = { pull: () => Promise.reject(new TypeError('Failed to fetch')), push: () => Promise.reject(new TypeError('Failed to fetch')) };
    await ana.addManualItems(WEEK, 'milk');
    await expect(ana.syncWith(offline)).rejects.toThrow();
    expect(await names(ana)).toEqual(['Semi-skimmed milk']);
    expect(await ana.waiting()).toBe(1);
    await both();
    expect(await ana.waiting()).toBe(0);
    expect(await names(ben)).toEqual(['Semi-skimmed milk']);
  });

  it('can stop halfway and carry on', async () => {
    await ana.addManualItems(WEEK, Array.from({ length: 450 }, (_, n) => `${n + 1} thing${n}`).join('\n'));
    let pushes = 0;
    const breaks: Remote = {
      pull: ana.remote.pull,
      push: (e) => (++pushes > 1 ? Promise.reject(new TypeError('Failed to fetch')) : ana.remote.push(e)),
    };
    await expect(ana.syncWith(breaks)).rejects.toThrow();
    const left = await ana.waiting();
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(450);
    await both();
    expect(await ben.db.listItems.count()).toBe(450);
  });

  it('sends nothing twice', async () => {
    await ana.addManualItems(WEEK, 'milk\n6 eggs');
    expect(await ana.sync()).toMatchObject({ sent: 2 });
    // Its own changes come back once, and then it is quiet.
    expect(await ana.sync()).toMatchObject({ sent: 0 });
    expect(await ana.sync()).toEqual({ sent: 0, received: 0 });
    await ben.sync();
    expect(await ben.sync()).toEqual({ sent: 0, received: 0 });
  });
});

describe('changes that meet', () => {
  it('follow the order they were made in, even when one phone\'s clock is an hour slow', async () => {
    await ana.addManualItems(WEEK, 'milk');
    await ana.setStatus(WEEK, 'milk:none', 'bought', null);
    await both();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() - 3_600_000 });
    await ben.setStatus(WEEK, 'milk:none', 'none', null);
    vi.useRealTimers();
    await both();
    expect(await state(ana, 'milk:none')).toBe('to-buy');
  });

  it('end the same on both phones when they were made in the same instant', async () => {
    await ana.addManualItems(WEEK, 'milk');
    await both();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 1000 });
    await ana.setStatus(WEEK, 'milk:none', 'bought', null);
    await ben.setStatus(WEEK, 'milk:none', 'none', null);
    vi.useRealTimers();
    await both();
    await both();
    expect(await state(ben, 'milk:none')).toBe(await state(ana, 'milk:none'));
  });

  it('do not lose a change made in the same instant as the one before', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    await ana.addManualItems(WEEK, 'milk');
    await ana.setStatus(WEEK, 'milk:none', 'bought', null);
    await both();
    await ana.setStatus(WEEK, 'milk:none', 'none', null);
    await both();
    expect(await state(ben, 'milk:none')).toBe('to-buy');
  });
});

describe('what arrives', () => {
  it('is ignored when it is not something the app could have saved', async () => {
    await server.push(people[0]!, household, [
      { kind: 'listItems', key: 'x', updatedAt: 5, data: { id: 'x', week: 'never', text: 7 } },
      { kind: 'settings', key: 'country', updatedAt: 5, data: { key: 'country', value: 'IT' } },
      { kind: 'recipes', key: 'mine', updatedAt: 5, data: { id: 'other', name: 'A', servings: 1, ingredientsText: '', updatedAt: 5, deletedAt: null } },
    ]);
    await ana.addManualItems(WEEK, 'milk');
    await both();
    expect(await names(ben)).toEqual(['Semi-skimmed milk']);
    expect(await ben.db.recipes.count()).toBe(0);
    expect((await ben.loadSettings()).country).toBe('UK');
  });
});
