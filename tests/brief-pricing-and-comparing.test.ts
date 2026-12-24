// The "Pricing" and "Comparing" tests from section 8 of BRIEF.md.
import { describe, expect, it } from 'vitest';
import { compareStores } from '../src/domain/compare';
import { PriceBook, totals, type Price, type Product } from '../src/domain/pricing';

const TODAY = '2026-12-24';
let n = 0;

function product(part: Partial<Product> & { itemKey: string }): Product {
  return {
    id: `p${n++}`,
    storeId: 'tesco',
    name: 'Product',
    ownBrand: true,
    packSize: null,
    packUnit: 'g',
    loose: false,
    updatedAt: 0,
    deletedAt: null,
    ...part,
  };
}
function price(p: Product, pence: number, part: Partial<Price> = {}): Price {
  return {
    id: `x${n++}`,
    productId: p.id,
    pence,
    type: 'normal',
    source: 'online',
    seenOn: '2026-12-23',
    validTo: null,
    createdAt: n,
    ...part,
  };
}
const book = (products: Product[], prices: Price[], cards: string[] = [], today = TODAY) =>
  new PriceBook({ products, prices, choices: [], cards, today });
const grams = (itemKey: string, amount: number) => ({ itemKey, amount, unit: 'g' as const });

describe('BRIEF section 8: pricing', () => {
  const butter = product({ itemKey: 'butter', packSize: 250 });
  const butterBook = book([butter], [price(butter, 195)]);

  it('80 g of butter with a 250 g pack at £1.95 costs £1.95', () => {
    expect(butterBook.quote('tesco', grams('butter', 80))).toMatchObject({ cost: 195, packs: 1 });
  });

  it('300 g of butter with the same pack costs £3.90', () => {
    expect(butterBook.quote('tesco', grams('butter', 300))).toMatchObject({ cost: 390, packs: 2 });
  });

  it('750 g of loose bananas at £0.95 per kg costs £0.71', () => {
    const bananas = product({ itemKey: 'banana', loose: true });
    const quote = book([bananas], [price(bananas, 95)]).quote('tesco', grams('banana', 750));
    expect(quote).toMatchObject({ cost: 71, packs: null });
  });

  it('500 g of chicken at Aldi chooses two 300 g packs at £4.58', () => {
    const at = (packSize: number) => product({ itemKey: 'chicken-breast', storeId: 'aldi', packSize });
    const [small, medium, large] = [at(300), at(650), at(1000)];
    const quote = book(
      [large, medium, small],
      [price(small, 229), price(medium, 469), price(large, 669)],
    ).quote('aldi', grams('chicken-breast', 500));
    expect(quote).toMatchObject({ cost: 458, packs: 2, product: { packSize: 300 } });
  });

  it('an offer price is not used the day after it ends', () => {
    const carrots = product({ itemKey: 'carrot', packSize: 1000 });
    const prices = [price(carrots, 69), price(carrots, 7, { type: 'offer', validTo: '2026-12-24' })];
    const on = (today: string) =>
      book([carrots], prices, [], today).quote('tesco', grams('carrot', 500))?.cost;
    expect(on('2026-12-24')).toBe(7);
    expect(on('2026-12-25')).toBe(69);
  });

  it('a loyalty price is ignored when the card is off', () => {
    const potatoes = product({ itemKey: 'potato', packSize: 2000 });
    const prices = [
      price(potatoes, 139),
      price(potatoes, 8, { type: 'loyalty', validTo: '2026-12-25' }),
    ];
    expect(book([potatoes], prices).quote('tesco', grams('potato', 500))?.cost).toBe(139);
    expect(book([potatoes], prices, ['tesco']).quote('tesco', grams('potato', 500))?.cost).toBe(8);
  });

  it("a user's price is used before an online price for the same store", () => {
    const online = product({ itemKey: 'butter', packSize: 250 });
    const mine = product({ itemKey: 'butter', packSize: 250 });
    const quote = book(
      [online, mine],
      [price(online, 185), price(mine, 210, { source: 'user' })],
    ).quote('tesco', grams('butter', 200));
    expect(quote).toMatchObject({ cost: 210, price: { source: 'user' } });
  });

  it('an unpriced item adds nothing to the total and adds one to the unpriced count', () => {
    expect(
      totals([
        { cost: 195, left: 195 },
        { cost: 71, left: 0 },
        { cost: null, left: null },
      ]),
    ).toEqual({ total: 266, left: 195, unpriced: 1 });
  });
});

describe('BRIEF section 8: comparing', () => {
  const items = (count: number, pricedEverywhere: number) =>
    Array.from({ length: count }, (_, i) => ({
      key: `item${i}`,
      costs: { tesco: 100, aldi: i < pricedEverywhere ? 90 : null },
    }));

  it('with 25 items and 18 priced at every store, uses those 18 and says so', () => {
    const result = compareStores(items(25, 18), ['tesco', 'aldi']);
    expect(result).toMatchObject({ items: 25, shared: 18, cheapest: ['aldi'] });
    expect(result.stores).toEqual([
      { storeId: 'aldi', cost: 1620, missing: items(25, 18).slice(18).map((i) => i.key) },
      { storeId: 'tesco', cost: 1800, missing: [] },
    ]);
  });

  it('with 15 of 25 covered, no store is named cheapest', () => {
    expect(compareStores(items(25, 15), ['tesco', 'aldi'])).toMatchObject({ shared: 15, cheapest: [] });
  });
});
