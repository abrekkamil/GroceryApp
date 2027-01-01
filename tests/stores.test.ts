import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/data/db';
import { fetchFound } from '../src/data/found';
import { loadPrices, setPrice } from '../src/data/prices';
import { activeStores, loadSettings, saveSetting, turnCard, turnStore } from '../src/data/store';
import { compareStores } from '../src/domain/compare';
import { PriceBook } from '../src/domain/pricing';
import { parseReceipt } from '../src/domain/receipt';
import { firstStores, storeById, storesIn } from '../src/domain/stores';
import { readFound } from '../src/domain/found';
import { pricesIn, UNICOOP_FIRENZE } from '../src/domain/unicoopFirenze';
import { FIRENZE_PRODUCTS } from '../src/domain/unicoopFirenzeProducts';
import { kindOf } from '../scripts/unicoopFirenze';
import { ingredientsById } from './helpers';

const TODAY = '2026-12-24';
const FIRENZE = 'unicoop-firenze';
/** The prices of 24 December 2026. The published ones change every week, so no test counts on them. */
const FOUND = readFound(JSON.parse(readFileSync('tests/fixtures/unicoop-firenze.json', 'utf8')))!;
const PRICES = pricesIn(FOUND);
const bringPrices = () => fetchFound(async () => new Response(JSON.stringify(FOUND)));

describe('the stores to choose from', () => {
  it('keeps co-operatives and shop sizes with their own prices apart', () => {
    const names = storesIn('IT').map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(['Coop', 'Unicoop Firenze', 'Conad', 'Carrefour', 'Carrefour Express']));
    expect(new Set(names).size).toBe(names.length);
  });

  it('adds none of the new ones to a list that is already in use', () => {
    expect(firstStores('IT')).toEqual(['coop', 'conad', 'eurospin']);
    expect(firstStores('UK')).toEqual(['tesco', 'aldi', 'asda', 'morrisons']);
  });

  it('does not say that prices from Unicoop Firenze are from another Coop', () => {
    expect(storeById.get('coop')!.onlineFrom).toBe('Unicoop Etruria');
    expect(storeById.get(FIRENZE)!.onlineFrom).toBeUndefined();
  });
});

describe('the shop on a receipt', () => {
  const shop = (...top: string[]) => {
    const { storeId, shop: name } = parseReceipt([...top, 'PANE   1,30', 'TOTALE   1,30'].map((text) => ({ text })), TODAY);
    return storeId ?? name;
  };

  it('tells Unicoop Firenze from the other Coops', () => {
    expect(shop('UNICOOP FIRENZE S.C.')).toBe(FIRENZE);
    expect(shop('Coop.fi')).toBe(FIRENZE);
    // The logo comes first, the company below it.
    expect(shop('COOP', 'UNICOOP FIRENZE SOC. COOP.')).toBe(FIRENZE);
    expect(shop('COOP', 'VIA ROMA 1', 'P.IVA 00407780485')).toBe(FIRENZE);
    expect(shop('UNICOOP ETRURIA')).toBe('coop');
    expect(shop('COOP ALLEANZA 3.0')).toBe('coop');
  });

  it('is not decided by a street or a town', () => {
    expect(shop('COOP', 'VIA FIRENZE 12')).toBe('coop');
    expect(shop('CONAD CITY', 'ROSSI SOC. COOP.', 'FIRENZE')).toBe('conad');
  });

  it('tells a small Carrefour from a big one, also under its new name', () => {
    expect(shop('CARREFOUR EXPRESS')).toBe('carrefour-express');
    expect(shop('CARREFOUR', 'EXPRESS')).toBe('carrefour-express');
    expect(shop('EXPRESS GS')).toBe('carrefour-express');
    expect(shop('CARREFOUR MARKET')).toBe('carrefour');
  });

  it('knows the other big Italian shops', () => {
    expect(shop('LIDL ITALIA SRL')).toBe('lidl');
    expect(shop('ESSELUNGA S.P.A.')).toBe('esselunga');
    expect(shop('PAM PANORAMA')).toBe('pam');
    expect(shop('PENNY MARKET')).toBe('penny');
  });
});

describe('the prices found at Unicoop Firenze', () => {
  const book = (today = TODAY) => new PriceBook({ products: UNICOOP_FIRENZE, prices: PRICES, choices: [], cards: [], today });
  const cost = (itemKey: string, amount: number | null, unit: 'g' | 'ml' | 'piece' | 'pack' | null, today?: string) =>
    book(today).quote(FIRENZE, { itemKey, amount, unit })?.cost ?? null;

  it('covers what is bought most, and each has a source, a date and a unit the list can use', () => {
    const ids = new Set<string>();
    for (const p of UNICOOP_FIRENZE) {
      expect(ids.has(p.id), p.id).toBe(false);
      ids.add(p.id);
      expect(p.storeId).toBe(FIRENZE);
      expect(ingredientsById.get(p.itemKey)?.base, p.id).toBe(p.gPerPiece ? 'piece' : p.packUnit);
      expect(p.loose ? p.packSize === null : p.packSize! > 0, p.id).toBe(true);
      const prices = PRICES.filter((x) => x.productId === p.id);
      expect(prices.filter((x) => x.type === 'normal'), p.id).toHaveLength(1);
      for (const x of prices) {
        expect(x).toMatchObject({ source: 'online', seenOn: TODAY });
        expect(Number.isInteger(x.pence) && x.pence > 0, p.id).toBe(true);
      }
    }
    expect(new Set(UNICOOP_FIRENZE.map((p) => p.itemKey)).size).toBeGreaterThanOrEqual(60);
  });

  it('looks for each on the page in the unit the list uses', () => {
    for (const product of FIRENZE_PRODUCTS) {
      const base = ingredientsById.get(product[0])!.base;
      expect(kindOf(product), product[1]).toBe(product[3] === 'loose' ? 'g' : base);
    }
  });

  it('prices everyday things as the shop does', () => {
    expect(cost('spaghetti', 500, 'g')).toBe(113);
    expect(cost('butter', 250, 'g')).toBe(185);
    expect(cost('egg', 10, 'piece')).toBe(245);
    // Loose, at 3.98 a kilo.
    expect(cost('courgette', 500, 'g')).toBe(199);
    // Lemons are counted, and sold by weight at 2.98 a kilo.
    expect(cost('lemon', 2, 'piece')).toBe(60);
  });

  it('has a price for water, still and sparkling', () => {
    expect(cost('still-water', 1500, 'ml')).toBe(30);
    expect(cost('sparkling-water', 9000, 'ml')).toBe(180);
    expect(cost('water', null, null)).toBe(30);
  });

  it('keeps an offer apart from the normal price, and drops it after a week', () => {
    expect(cost('mushroom', 500, 'g')).toBe(148);
    expect(cost('mushroom', 500, 'g', '2026-12-31')).toBe(148);
    expect(cost('mushroom', 500, 'g', '2027-01-01')).toBe(268);
  });

  it('is not used once it is 14 days old', () => {
    expect(cost('butter', 250, 'g', '2027-01-06')).toBe(185);
    expect(cost('butter', 250, 'g', '2027-01-07')).toBeNull();
  });
});

describe('a store without prices', () => {
  const items = [
    { key: 'a', costs: { x: 100, y: 120, z: null } },
    { key: 'b', costs: { x: 200, y: 150, z: null } },
  ];

  it('is left out of the comparison instead of stopping it, and is named', () => {
    const result = compareStores(items, ['x', 'y', 'z']);
    expect(result).toMatchObject({ shared: 2, cheapest: ['y'], unpriced: ['z'] });
    expect(result.stores.map((s) => s.storeId)).toEqual(['y', 'x', 'z']);
  });

  it('still counts once it has a price for anything on the list', () => {
    const some = [items[0]!, { key: 'b', costs: { x: 200, y: 150, z: 90 } }];
    expect(compareStores(some, ['x', 'y', 'z'])).toMatchObject({ shared: 1, cheapest: [], unpriced: [] });
  });

  it('leaves nothing to compare when only one store has prices', () => {
    expect(compareStores(items, ['x', 'z'])).toMatchObject({ shared: 0, cheapest: [], unpriced: ['z'] });
  });
});

describe('choosing stores', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('counts how many products have a price at each', async () => {
    await bringPrices();
    const before = await loadPrices(TODAY);
    expect(before.pricedAt(FIRENZE)).toBeGreaterThanOrEqual(60);
    expect(before.pricedAt('carrefour-express')).toBe(0);
    await setPrice({
      storeId: 'carrefour-express', itemKey: 'butter', name: 'Butter', pence: 250, packSize: 250, packUnit: 'g',
      loose: false, type: 'normal', validTo: null,
    });
    expect((await loadPrices(TODAY)).pricedAt('carrefour-express')).toBe(1);
    // Online prices run out, and are then not promised.
    expect((await loadPrices('2027-02-01')).pricedAt(FIRENZE)).toBe(0);
  });

  it('keeps every change when several are tapped quickly', async () => {
    await Promise.all([
      turnStore('IT', FIRENZE, true), turnStore('IT', 'carrefour-express', true), turnStore('IT', 'eurospin', false),
      turnCard(FIRENZE, true), turnCard('conad', true),
    ]);
    const { stores, cards } = await loadSettings();
    expect(stores.IT).toEqual(['coop', FIRENZE, 'conad', 'carrefour-express']);
    expect(stores.UK).toEqual(['tesco', 'aldi', 'asda', 'morrisons']);
    expect([...cards].sort()).toEqual(['conad', FIRENZE]);
  });

  it('always leaves one store', async () => {
    await Promise.all(['coop', 'conad', 'eurospin'].map((id) => turnStore('IT', id, false)));
    expect((await loadSettings()).stores.IT).toEqual(['eurospin']);
  });

  it('can use one Coop instead of the other', async () => {
    await saveSetting('country', 'IT');
    await saveSetting('stores', { ...(await loadSettings()).stores, IT: [FIRENZE, 'conad', 'carrefour-express'] });
    expect(activeStores(await loadSettings())).toEqual({ current: FIRENZE, all: [FIRENZE, 'conad', 'carrefour-express'] });
  });
});

describe('changing a price', () => {
  it('changes the product that was tapped, when two are the same size', async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    await bringPrices();
    const uht = `test-${FIRENZE}-0100723161000`;
    await setPrice({
      storeId: FIRENZE, itemKey: 'milk', productId: uht, name: 'Semi-skimmed milk, 1 l', pence: 105, packSize: 1000,
      packUnit: 'ml', loose: false, type: 'normal', validTo: null,
    });
    const now = (await loadPrices(TODAY)).offers(FIRENZE, { itemKey: 'milk', amount: 1000, unit: 'ml' });
    expect(now.map((o) => [o.product.name, o.price.pence]).sort()).toEqual([
      ['Semi-skimmed milk, 1 l, UHT', 105], ['Semi-skimmed milk, 1 l, fresh', 136],
    ]);
  });
});
