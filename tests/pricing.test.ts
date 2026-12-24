import { describe, expect, it } from 'vitest';
import { compareStores } from '../src/domain/compare';
import { formatMoney, readPrice } from '../src/domain/format';
import { PRICE_TEST } from '../src/domain/priceTest';
import { PriceBook, type Price, type Product } from '../src/domain/pricing';
import { STORES } from '../src/domain/stores';
import { ingredientsById } from './helpers';

const make = (part: Partial<Product>): Product => ({
  id: 'p', storeId: 'tesco', itemKey: 'butter', name: 'Butter', ownBrand: true, packSize: 250,
  packUnit: 'g', loose: false, updatedAt: 0, deletedAt: null, ...part,
});
const cost = (productId: string, pence: number, part: Partial<Price> = {}): Price => ({
  id: `${productId}-${pence}`, productId, pence, type: 'normal', source: 'online',
  seenOn: '2026-12-23', validTo: null, createdAt: 0, ...part,
});
const quoteOn = (
  today: string,
  products: Product[],
  prices: Price[],
  extra: { choices?: { storeId: string; itemKey: string; productId: string }[]; amount?: number | null } = {},
) =>
  new PriceBook({ products, prices, choices: extra.choices ?? [], cards: [], today }).quote('tesco', {
    itemKey: 'butter',
    amount: extra.amount === undefined ? 100 : extra.amount,
    unit: 'g',
  });

describe('which price is used', () => {
  it('drops an online price once it is 14 days old', () => {
    expect(quoteOn('2027-01-05', [make({})], [cost('p', 195)])?.cost).toBe(195);
    expect(quoteOn('2027-01-06', [make({})], [cost('p', 195)])).toBeNull();
  });

  it('drops an offer with no end date after 7 days', () => {
    const offer = [cost('p', 100, { type: 'offer' })];
    expect(quoteOn('2026-12-30', [make({})], offer)?.cost).toBe(100);
    expect(quoteOn('2026-12-31', [make({})], offer)).toBeNull();
  });

  it("keeps the user's old price, marked as old, when there is nothing newer", () => {
    const mine = [cost('p', 180, { source: 'user', seenOn: '2026-11-01' })];
    expect(quoteOn('2026-12-24', [make({})], mine)).toMatchObject({ cost: 180, old: true });
    expect(quoteOn('2026-12-24', [make({})], [...mine, cost('p', 195)])).toMatchObject({ cost: 195, old: false });
  });

  it('uses the latest of two prices and keeps both', () => {
    const prices = [
      cost('p', 170, { source: 'user', seenOn: '2026-12-20', createdAt: 1 }),
      cost('p', 199, { source: 'user', seenOn: '2026-12-20', createdAt: 2 }),
    ];
    expect(quoteOn('2026-12-24', [make({})], prices)?.cost).toBe(199);
  });
});

describe('which product is used', () => {
  const own = make({ id: 'own' });
  const brand = make({ id: 'brand', ownBrand: false });

  it('prefers own-brand, and shows a brand only when that is all there is', () => {
    const prices = [cost('own', 195), cost('brand', 150)];
    expect(quoteOn('2026-12-24', [brand, own], prices)?.product.id).toBe('own');
    expect(quoteOn('2026-12-24', [brand], prices)?.product.id).toBe('brand');
  });

  it("always uses the user's choice", () => {
    const choices = [{ storeId: 'tesco', itemKey: 'butter', productId: 'brand' }];
    expect(quoteOn('2026-12-24', [brand, own], [cost('own', 195), cost('brand', 300)], { choices })?.product.id).toBe('brand');
  });

  it('takes the lower price per kg when two cost the same', () => {
    const big = make({ id: 'big', packSize: 500 });
    expect(quoteOn('2026-12-24', [own, big], [cost('own', 195), cost('big', 195)])?.product.id).toBe('big');
  });

  it('prices one pack when the recipe gives no amount', () => {
    expect(quoteOn('2026-12-24', [own], [cost('own', 195)], { amount: null })).toMatchObject({ cost: 195, packs: 1 });
  });

  it('does not price an amount it cannot convert', () => {
    const books = new PriceBook({ products: [own], prices: [cost('own', 195)], choices: [], cards: [], today: '2026-12-24' });
    expect(books.quote('tesco', { itemKey: 'butter', amount: 1, unit: 'cup' })).toBeNull();
  });
});

describe('comparing', () => {
  it('names no cheapest store when nothing can be compared', () => {
    expect(compareStores([], ['tesco', 'aldi']).cheapest).toEqual([]);
    expect(compareStores([{ key: 'a', costs: { tesco: 1, aldi: null } }], ['tesco', 'aldi']).cheapest).toEqual([]);
  });

  it('names no cheapest store when there is only one', () => {
    expect(compareStores([{ key: 'a', costs: { tesco: 1 } }], ['tesco']).cheapest).toEqual([]);
  });

  it('names both stores in a tie', () => {
    expect(compareStores([{ key: 'a', costs: { tesco: 5, aldi: 5 } }], ['tesco', 'aldi']).cheapest).toEqual(['tesco', 'aldi']);
  });
});

describe('the prices found on 23 December 2026', () => {
  const at = (storeId: string) =>
    PRICE_TEST.products.filter((p) => p.storeId === storeId && !p.itemKey.startsWith('apple-'));

  it('has as many as the brief counted at each store', () => {
    expect(Object.fromEntries(STORES.filter((s) => !s.extra).map((s) => [s.id, at(s.id).length]))).toEqual({
      tesco: 20, aldi: 19, asda: 20, morrisons: 20, coop: 20, conad: 12, eurospin: 9,
    });
  });

  it('gives every price a known ingredient, a matching unit, a source and a date', () => {
    for (const p of PRICE_TEST.products) {
      // Apples are sold by the piece. Their weight says how many a recipe needs.
      expect(ingredientsById.get(p.itemKey)?.base, p.id).toBe(p.gPerPiece ? 'g' : p.packUnit);
      expect(p.loose || p.packSize! > 0, p.id).toBe(true);
      const prices = PRICE_TEST.prices.filter((x) => x.productId === p.id);
      expect(prices.length, p.id).toBeGreaterThan(0);
      for (const x of prices) {
        expect(x).toMatchObject({ source: 'online', seenOn: p.itemKey.startsWith('apple-') ? '2026-12-24' : '2026-12-23' });
        expect(Number.isInteger(x.pence) && x.pence > 0, p.id).toBe(true);
      }
    }
  });

  it('stops using the Eurospin flyer after 24 December', () => {
    const on = (today: string) =>
      new PriceBook({ ...PRICE_TEST, choices: [], cards: [], today }).quote('eurospin', { itemKey: 'passata', amount: 700, unit: 'g' });
    expect(on('2026-12-24')?.cost).toBe(69);
    expect(on('2026-12-25')).toBeNull();
  });

  it('goes back to the normal price of Asda carrots when the offer ends', () => {
    const on = (today: string) =>
      new PriceBook({ ...PRICE_TEST, choices: [], cards: [], today }).quote('asda', { itemKey: 'carrot', amount: 700, unit: 'g' })?.cost;
    expect(on('2026-12-24')).toBe(7);
    expect(on('2027-01-02')).toBe(69);
  });
});

describe('typing and showing prices', () => {
  it.each([['1.95', 195], ['1,95', 195], ['£1.95', 195], ['€ 2', 200], ['0.5', 50], ['12', 1200], ['19.99', 1999]])(
    'reads %s', (text, pence) => expect(readPrice(text)).toBe(pence),
  );
  it.each(['', '0', '-1', 'abc', '1.955', '1.2.3', '0.00'])('refuses "%s"', (text) => expect(readPrice(text)).toBeNull());

  it('shows pounds and euros', () => {
    expect(formatMoney(195, 'UK')).toBe('£1.95');
    expect(formatMoney(7, 'UK')).toBe('£0.07');
    expect(formatMoney(1200, 'IT')).toBe('€12.00');
  });
});
