import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exportBackup } from '../src/data/backup';
import { db } from '../src/data/db';
import { fetchFound } from '../src/data/found';
import { loadPrices, setPrice } from '../src/data/prices';
import { loadSettings } from '../src/data/store';
import { readFound, type FoundFile } from '../src/domain/found';
import { FIRENZE_PRODUCTS } from '../src/domain/unicoopFirenzeProducts';

const FIRENZE = 'unicoop-firenze';
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as FoundFile;
const FILE = read('tests/fixtures/unicoop-firenze.json');
const SPAGHETTI = FIRENZE_PRODUCTS.find((p) => p[0] === 'spaghetti')![1];
const spaghetti = { itemKey: 'spaghetti', amount: 500, unit: 'g' as const };

const answer = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));
const later = (readOn: string, pence: number): FoundFile => ({
  ...FILE, readOn, prices: { ...FILE.prices, [SPAGHETTI]: { seen: readOn, normal: pence } },
});
const cost = async (today: string) => (await loadPrices(today)).quote(FIRENZE, spaghetti)?.cost ?? null;

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('the file of prices that is published', () => {
  const live = read('public/prices/unicoop-firenze.json');

  it('can be read by the app, and only has products the app knows', () => {
    expect(readFound(live)).toEqual(live);
    const known = new Set(FIRENZE_PRODUCTS.map((p) => p[1]));
    expect(Object.keys(live.prices).filter((code) => !known.has(code))).toEqual([]);
    expect(Object.keys(live.prices).length).toBeGreaterThan(50);
  });

  it('has no price dated after the day it was read', () => {
    expect(Object.values(live.prices).filter((p) => p.seen > live.readOn)).toEqual([]);
  });
});

describe('bringing new prices to the phone', () => {
  it('has none before the first look, and the published ones after it', async () => {
    expect(await cost('2026-12-26')).toBeNull();
    expect(await fetchFound(answer(FILE))).toBe(true);
    expect(await cost('2026-12-26')).toBe(113);
  });

  it('uses the new price in place of the old one, with its own date', async () => {
    await fetchFound(answer(FILE));
    await fetchFound(answer(later('2027-01-02', 119)));
    const quote = (await loadPrices('2027-01-10')).quote(FIRENZE, spaghetti)!;
    expect([quote.cost, quote.price.seenOn, quote.price.source]).toEqual([119, '2027-01-02', 'online']);
  });

  it('drops an offer that the shop no longer has', async () => {
    const mushrooms = { itemKey: 'mushroom', amount: 500, unit: 'g' as const };
    const code = FIRENZE_PRODUCTS.find((p) => p[0] === 'mushroom-button')![1];
    await fetchFound(answer(FILE));
    expect((await loadPrices('2026-12-26')).quote(FIRENZE, mushrooms)!.cost).toBe(148);
    await fetchFound(answer({ ...FILE, readOn: '2026-12-26', prices: { ...FILE.prices, [code]: { seen: '2026-12-26', normal: 268 } } }));
    expect((await loadPrices('2026-12-26')).quote(FIRENZE, mushrooms)!.cost).toBe(268);
  });

  it('lets prices run out after 14 days when no new ones come', async () => {
    await fetchFound(answer(FILE));
    expect(await cost('2027-01-06')).toBe(113);
    expect(await cost('2027-01-07')).toBeNull();
    // It can still say when they were found.
    expect((await loadPrices('2027-01-07')).foundOn(FIRENZE)).toBe('2026-12-24');
  });

  it('keeps what it has when there is no signal, or the answer is no use', async () => {
    await fetchFound(answer(FILE));
    const noSignal = vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')));
    for (const bad of [
      noSignal,
      answer('Not found', 404),
      answer('<!doctype html><title>Sign in to the Wi-Fi</title>'),
      answer({ ...FILE, store: 'conad' }),
      answer({ ...FILE, readOn: 'soon' }),
      answer({ ...FILE, prices: null }),
      // An older copy, from somewhere on the way.
      answer({ ...later('2026-12-20', 99) }),
    ]) {
      expect(await fetchFound(bad)).toBe(false);
      expect(await cost('2026-12-26')).toBe(113);
    }
  });

  it('leaves out a price that makes no sense, and keeps the others', () => {
    for (const price of [
      { seen: '2026-12-24', normal: 0 }, { seen: '2026-12-24', normal: -5 }, { seen: '2026-12-24', normal: 1.5 },
      { seen: '2026-12-24', normal: '113' }, { seen: '24/12/2026', normal: 113 }, { normal: 113 }, null,
      { seen: '2026-12-24', normal: 113, offer: 0 }, { seen: '2026-12-24', normal: 113, offer: 120 },
    ]) {
      const found = readFound({ ...FILE, prices: { ...FILE.prices, [SPAGHETTI]: price } })!;
      expect(found.prices[SPAGHETTI], JSON.stringify(price)).toBeUndefined();
      expect(Object.keys(found.prices)).toHaveLength(Object.keys(FILE.prices).length - 1);
    }
  });

  it('never puts a price from the shop before one the user typed', async () => {
    await fetchFound(answer(FILE));
    await setPrice({
      storeId: FIRENZE, itemKey: 'spaghetti', name: 'Spaghetti', pence: 99, packSize: 500, packUnit: 'g',
      loose: false, type: 'normal', validTo: null,
    }, '2026-12-26');
    await fetchFound(answer(later('2027-01-02', 119)));
    expect(await cost('2027-01-03')).toBe(99);
  });

  it('is not part of a backup, or of the settings', async () => {
    await fetchFound(answer(FILE));
    expect(JSON.stringify(await exportBackup())).not.toContain(SPAGHETTI);
    expect(JSON.stringify(await loadSettings())).not.toContain(SPAGHETTI);
  });
});
