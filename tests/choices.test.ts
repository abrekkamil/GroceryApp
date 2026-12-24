import { describe, expect, it } from 'vitest';
import { choicesFor, findProducts } from '../src/domain/choices';
import { PRICE_TEST } from '../src/domain/priceTest';
import { PriceBook, type Price, type Product } from '../src/domain/pricing';
import { parseLine } from '../src/domain/parse';
import { ingredientsById, listFor, matcher } from './helpers';

const UK = ['tesco', 'aldi', 'asda', 'morrisons'];
const IT = ['coop', 'conad', 'eurospin'];
const TODAY = '2026-12-24';
const book = (more: { products: Product[]; prices: Price[] } = { products: [], prices: [] }) =>
  new PriceBook({
    products: [...PRICE_TEST.products, ...more.products],
    prices: [...PRICE_TEST.prices, ...more.prices],
    choices: [],
    cards: [],
    today: TODAY,
  });
const ingredients = { list: [...ingredientsById.values()], byId: ingredientsById, matcher };
const find = (query: string) => findProducts(query, ingredients);
const need = (itemKey: string, amount: number | null, unit: 'g' | 'ml' | 'piece' | 'pack' | 'tin' | null) => ({ itemKey, amount, unit });

describe('what each store has for one thing', () => {
  it('lists the products of every store, cheapest first', () => {
    const { choices, missing } = choicesFor(book(), UK, need('banana', 600, 'g'));
    expect(choices.map((c) => [c.storeId, c.cost])).toEqual([
      ['tesco', 57], ['aldi', 78], ['morrisons', 78], ['asda', 94],
    ]);
    expect(missing).toEqual([]);
  });

  it('says which stores have no price, instead of leaving them out', () => {
    const { choices, missing } = choicesFor(book(), IT, need('banana', null, null));
    expect(choices.map((c) => c.storeId)).toEqual(['coop']);
    expect(missing).toEqual(['conad', 'eurospin']);
  });

  it('shows the price per kilo, so different packs can be compared', () => {
    const { choices } = choicesFor(book(), UK, need('banana', 600, 'g'));
    expect(choices.map((c) => c.perUnit)).toEqual([
      { pence: 95, unit: 'kg' }, { pence: 130, unit: 'kg' }, { pence: 130, unit: 'kg' }, { pence: 131, unit: 'kg' },
    ]);
    expect(choicesFor(book(), ['tesco'], need('egg', 6, 'piece')).choices[0]!.perUnit).toEqual({ pence: 19, unit: 'piece' });
  });

  it('still shows a price per kilo when no amount was given', () => {
    // Loose bananas have a price, but no cost until it is known how many.
    const tesco = choicesFor(book(), ['tesco'], need('banana', null, null));
    expect(tesco.missing).toEqual([]);
    expect(tesco.choices[0]).toMatchObject({ cost: null, perUnit: { pence: 95, unit: 'kg' } });
  });

  it('names the cheapest for the amount needed', () => {
    const { best } = choicesFor(book(), UK, need('beef-mince', 500, 'g'));
    expect(best).toEqual({ label: 'Cheapest', storeIds: ['aldi', 'asda'], productIds: ['test-aldi-beef-mince', 'test-asda-beef-mince'] });
  });

  it('compares the price per kilo when no amount was given, not a big pack with a small one', () => {
    // 2 kg for £12.85 is better value than 300 g for £2.29.
    const { choices, best } = choicesFor(book(), ['tesco', 'aldi'], need('chicken-breast', null, null));
    expect(choices.map((c) => c.storeId)).toEqual(['tesco', 'aldi']);
    expect(best).toMatchObject({ label: 'Cheapest per kg', storeIds: ['tesco'] });
  });

  it('names no cheapest when there is only one', () => {
    expect(choicesFor(book(), IT, need('banana', null, null)).best).toBeNull();
  });

  it('shows more than one product of the same store', () => {
    const mine: Product = {
      id: 'p1', storeId: 'coop', itemKey: 'banana', name: 'Banane, per kg', ownBrand: true, packSize: null,
      packUnit: 'g', loose: true, updatedAt: 0, deletedAt: null,
    };
    const price: Price = {
      id: 'x1', productId: 'p1', pence: 150, type: 'normal', source: 'user', seenOn: TODAY, validTo: null, createdAt: 1,
    };
    const { choices } = choicesFor(book({ products: [mine], prices: [price] }), IT, need('banana', 1000, 'g'));
    expect(choices.map((c) => [c.product.name, c.cost])).toEqual([['Banane, per kg', 150], ['Bananas, organic, 800 g', 476]]);
  });
});

describe('counting packs', () => {
  const cost = (itemKey: string, amount: number, unit: 'pack' | 'tin' | 'piece', store = 'tesco') =>
    book().quote(store, need(itemKey, amount, unit));

  it('prices "2 packs of butter", whatever the size of the pack', () => {
    expect(cost('butter', 2, 'pack')).toMatchObject({ cost: 390, packs: 2, buys: 2 });
  });

  it('counts the tins inside a multipack', () => {
    // Coop sells tuna as 4 x 80 g. Two tins are one pack.
    expect(cost('tuna', 2, 'tin', 'coop')).toMatchObject({ cost: 499, packs: 1 });
    expect(cost('tuna', 5, 'tin', 'coop')).toMatchObject({ cost: 998, packs: 2 });
    expect(cost('tuna', 2, 'tin', 'tesco')).toMatchObject({ cost: 160, packs: 2 });
  });

  it('does not take packs of loose goods for kilos', () => {
    expect(cost('banana', 2, 'pack')).toBeNull();
  });

  it('reads a bare number on the list as packs, when the thing is not counted in pieces', () => {
    const line = (text: string) => listFor([], [text])[0]!;
    expect(line('2 butter')).toMatchObject({ amount: 2, unit: 'pack' });
    expect(line('2 latte')).toMatchObject({ amount: 2, unit: 'pack' });
    expect(line('1 loaf of bread')).toMatchObject({ amount: 1, unit: 'pack' });
    // These are really counted.
    expect(line('6 bananas')).toMatchObject({ amount: 720, unit: 'g' });
    expect(line('6 eggs')).toMatchObject({ amount: 6, unit: 'piece' });
    expect(line('3 dragon fruits')).toMatchObject({ unit: 'piece' });
  });

  it('leaves recipes alone, where "1 steak" is not a pack', () => {
    expect(listFor([{ name: 'A', servings: 2, lines: ['2 butter'] }])[0]).toMatchObject({ unit: 'piece' });
  });

  it('shows a price for everything the app has one for, however it is typed', () => {
    const missing: string[] = [];
    for (const [stores, ids] of [[UK, new Set<string>()], [IT, new Set<string>()]] as const) {
      for (const p of PRICE_TEST.products) if (stores.includes(p.storeId)) ids.add(p.itemKey);
      for (const id of ids) {
        const { en, it: italian } = ingredientsById.get(id)!;
        for (const name of [en, italian]) {
          for (const text of [name, `2 ${name}`, `1 pack ${name}`, `500 g ${name}`]) {
            const line = listFor([], [text])[0]!;
            const { choices } = choicesFor(book(), stores, need(line.ingredientId ?? '?', line.amount, line.unit as 'g'));
            if (!choices.some((c) => c.cost !== null || c.perUnit)) missing.push(text);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('knows a dozen', () => {
    expect(parseLine('a dozen eggs', matcher)).toMatchObject({ amount: 12, ingredientId: 'egg' });
    expect(parseLine('mezza dozzina di uova', matcher)).toMatchObject({ amount: 6, ingredientId: 'egg' });
    expect(parseLine('half a dozen eggs', matcher)).toMatchObject({ amount: 6, ingredientId: 'egg' });
  });
});

describe('finding a product by typing', () => {
  const ids = (query: string) => find(query).map((f) => f.line.ingredientId);

  it('finds it from the first letters, in either language', () => {
    expect(ids('bana')[0]).toBe('banana');
    expect(ids('banane')[0]).toBe('banana');
    expect(ids('latte')[0]).toBe('milk');
  });

  it('offers related products too, the exact one first', () => {
    const milk = ids('milk');
    expect(milk[0]).toBe('milk');
    expect(milk).toContain('whole-milk');
    expect(milk.length).toBeLessThanOrEqual(6);
  });

  it('keeps the amount that was typed', () => {
    expect(find('6 bananas')[0]!.line).toMatchObject({ ingredientId: 'banana', amount: 720, unit: 'g' });
    expect(find('1,5 kg pota')[0]!.line).toMatchObject({ ingredientId: 'potato', amount: 1500, unit: 'g' });
    expect(find('2 burro')[0]!.line).toMatchObject({ ingredientId: 'butter', amount: 2, unit: 'pack' });
  });

  it('gives text that means the same when it is read again', () => {
    for (const query of ['6 bana', '1,5 kg pota', '2 burro', 'milk', '2 tins tuna', '3 spicchi aglio']) {
      const [first] = find(query);
      const again = parseLine(first!.text, matcher);
      expect(again).toMatchObject({ ingredientId: first!.line.ingredientId });
      expect(listFor([], [first!.text])[0]).toMatchObject({ amount: first!.line.amount, unit: first!.line.unit });
    }
  });

  it('finds nothing for nothing, and nothing for words it does not know', () => {
    expect(find('  ')).toEqual([]);
    expect(find('zzzz')).toEqual([]);
  });
});
