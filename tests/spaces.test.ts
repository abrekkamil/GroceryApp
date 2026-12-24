import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const WEEK = '2026-12-21';
const HOME = { id: 'home', name: 'Home' };
const PARTY = { id: 'party', name: 'Party' };
let saved: Map<string, string>;

/** Starts the app again on the same phone, as it does whenever another list is opened. */
async function start() {
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  });
  vi.resetModules();
  const [{ db }, space, household, store, prices, sync] = await Promise.all([
    import('../src/data/db'), import('../src/data/space'), import('../src/data/household'), import('../src/data/store'),
    import('../src/data/prices'), import('../src/data/sync'),
  ]);
  return {
    db, ...space, ...household, ...store, ...prices, waiting: sync.waiting,
    items: async () => (await store.loadWeek(WEEK)).lines.map((l) => l.nameEn).sort(),
  };
}
const databases = async () => (await indexedDB.databases()).map((d) => d.name).sort();

beforeEach(async () => {
  saved = new Map();
  for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name!);
});

/** A phone with some food typed in, a recipe and a price, that opened its first list with all of it. */
async function withHome() {
  let app = await start();
  await app.addManualItems(WEEK, 'milk');
  await app.saveRecipe({ name: 'Soup', servings: 2, ingredientsText: '2 leeks' });
  await app.setPrice({
    storeId: 'tesco', itemKey: 'leek', name: 'Leeks', pence: 120, packSize: 500, packUnit: 'g', loose: false, type: 'normal', validTo: null,
  }, '2026-12-24');
  await app.saveSetting('stores', { UK: ['tesco', 'aldi'], IT: ['coop'] });
  await app.openSpace(HOME, 'everything');
  app = await start();
  return app;
}

describe('several lists on one phone', () => {
  it('each have their own items', async () => {
    let app = await withHome();
    expect(await app.items()).toEqual(['Semi-skimmed milk']);
    await app.openSpace(PARTY, 'nothing');
    app = await start();
    expect(await app.items()).toEqual([]);
    await app.addManualItems(WEEK, 'crisps');
    await app.openSpace(HOME, 'nothing');
    app = await start();
    expect(await app.items()).toEqual(['Semi-skimmed milk']);
    await app.openSpace(PARTY, 'nothing');
    expect(await (await start()).items()).toEqual(['Crisps']);
  });

  it('a new one can take the recipes and prices along, but never the items', async () => {
    let app = await withHome();
    await app.openSpace(PARTY, 'basics');
    app = await start();
    expect(await app.items()).toEqual([]);
    expect((await app.loadRecipes()).map((r) => r.name)).toEqual(['Soup']);
    expect((await app.loadPrices('2026-12-24')).quote('tesco', { itemKey: 'leek', amount: 500, unit: 'g' })?.cost).toBe(120);
    expect((await app.loadSettings()).stores.UK).toEqual(['tesco', 'aldi']);
  });

  it('keep their own country and stores when they are opened again', async () => {
    let app = await withHome();
    await app.openSpace(PARTY, 'nothing');
    app = await start();
    await app.saveSetting('country', 'IT');
    await app.openSpace(HOME, 'nothing');
    app = await start();
    expect((await app.loadSettings()).country).toBe('UK');
    await app.openSpace(PARTY, 'nothing');
    expect((await (await start()).loadSettings()).country).toBe('IT');
  });

  it('are remembered, with their names, so that they can be opened without a signal', async () => {
    let app = await start();
    expect(app.listsHere()).toEqual([]);
    app = await withHome();
    await app.openSpace(PARTY, 'nothing');
    app = await start();
    expect(app.listsHere()).toEqual([HOME, PARTY]);
    app.setSpace({ ...PARTY, name: 'New Year' });
    expect(app.listsHere().map((l) => l.name)).toEqual(['Home', 'New Year']);
    app.openOwn();
    app = await start();
    expect(app.currentSpace()).toBeNull();
    expect(app.listsHere()).toHaveLength(2);
    expect(await app.items()).toEqual(['Semi-skimmed milk']);
  });

  it('include the one that was open before the app knew several', async () => {
    saved.set('shopping-list:space', JSON.stringify(HOME));
    expect((await start()).listsHere()).toEqual([HOME]);
    saved.set('shopping-list:lists', 'not a list');
    expect((await start()).listsHere()).toEqual([HOME]);
  });

  it('say how much of the others was never sent', async () => {
    let app = await withHome();
    expect(await app.waitingElsewhere()).toBe(0);
    const here = await app.waiting();
    expect(here).toBeGreaterThan(0);
    await app.openSpace(PARTY, 'nothing');
    app = await start();
    expect(await app.waitingElsewhere()).toBe(here);
  });

  it('leave the phone one at a time, or all when signing out', async () => {
    let app = await withHome();
    await app.openSpace(PARTY, 'nothing');
    app = await start();
    await app.closeSpace(false);
    app = await start();
    expect(app.listsHere()).toEqual([HOME]);
    expect(await databases()).toEqual(['shopping-list', 'shopping-list-home']);

    await app.openSpace(PARTY, 'nothing');
    app = await start();
    await app.closeAllSpaces();
    expect(await databases()).toEqual(['shopping-list']);
    app = await start();
    expect([app.listsHere(), app.currentSpace()]).toEqual([[], null]);
    expect(await app.items()).toEqual(['Semi-skimmed milk']);
  });
});
