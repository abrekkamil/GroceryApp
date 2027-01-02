import { describe, expect, it } from 'vitest';
import { applyStatus } from '../src/domain/status';
import { formatAmount } from '../src/domain/format';
import { listFor, only } from './helpers';

describe('combining', () => {
  it('keeps two lines when amounts cannot be converted', () => {
    const lines = listFor([
      { name: 'Cake', servings: 4, lines: ['200 g dragon fruit'] },
      { name: 'Salad', servings: 4, lines: ['2 dragon fruit'] },
    ]);
    expect(lines).toHaveLength(2);
    expect(lines.map((l) => [l.amount, l.unit])).toEqual([
      [200, 'g'],
      [2, 'piece'],
    ]);
  });

  it('does not guess the size of a cup', () => {
    const lines = listFor([{ name: 'Cake', servings: 4, lines: ['1 cup rice', '200 g rice'] }]);
    expect(lines.map((l) => [l.ingredientId, l.amount, l.unit])).toEqual([
      ['rice', 1, 'cup'],
      ['rice', 200, 'g'],
    ]);
  });

  it('adds spoons of butter to butter by weight', () => {
    const lines = listFor([{ name: 'Cake', servings: 4, lines: ['100 g butter', '2 tbsp butter'] }]);
    const butter = only(lines, 'butter');
    expect(butter.unit).toBe('g');
    expect(butter.amount).toBeGreaterThan(125);
    expect(butter.amount).toBeLessThan(130);
  });

  it('adds the same unknown item from two recipes', () => {
    const lines = listFor([
      { name: 'A', servings: 4, lines: ['200 g dragon fruit'] },
      { name: 'B', servings: 4, lines: ['100 g Dragon Fruit, diced'] },
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ ingredientId: null, amount: 300, unit: 'g', aisle: 'fruit-veg' });
  });

  it('says "about" when weights and pieces are mixed', () => {
    const lines = listFor([{ name: 'A', servings: 4, lines: ['3 onions', '200 g onions'] }]);
    const onion = only(lines, 'onion');
    expect(onion.amount).toBe(650);
    expect(onion.count).toEqual({ value: 5, unit: 'piece', exact: false });
    expect(formatAmount(onion)).toBe('about 5 (650 g)');
  });

  it('shows only the weight when nobody asked for pieces', () => {
    const lines = listFor([{ name: 'A', servings: 4, lines: ['1 kg potatoes'] }]);
    expect(formatAmount(only(lines, 'potato'))).toBe('1 kg');
  });

  it('rounds pieces up only after adding', () => {
    const half = { servings: 4, planned: 2, lines: ['1 egg'] };
    const lines = listFor([
      { name: 'A', ...half },
      { name: 'B', ...half },
      { name: 'C', ...half },
    ]);
    const egg = only(lines, 'egg');
    expect(egg.amount).toBe(1.5);
    expect(formatAmount(egg)).toBe('2');
  });

  it('keeps the weight total exact when thirds are added', () => {
    const third = { servings: 3, planned: 1, lines: ['100 g rice'] };
    const lines = listFor([
      { name: 'A', ...third },
      { name: 'B', ...third },
      { name: 'C', ...third },
    ]);
    expect(only(lines, 'rice').amount).toBeCloseTo(100, 6);
    expect(formatAmount(only(lines, 'rice'))).toBe('100 g');
  });

  it('counts garlic in cloves', () => {
    const lines = listFor([
      { name: 'A', servings: 4, lines: ['2 cloves garlic'] },
      { name: 'B', servings: 4, lines: ['1 spicchio d’aglio'] },
    ]);
    expect(formatAmount(only(lines, 'garlic'))).toBe('3 cloves (15 g)');
  });

  it('adds "to taste" to a measured amount on one line', () => {
    const lines = listFor([
      { name: 'A', servings: 4, lines: ['10 g salt'] },
      { name: 'B', servings: 4, lines: ['Sale q.b.'] },
    ]);
    expect(only(lines, 'salt')).toMatchObject({ amount: 10, plusExtra: true });
  });

  it('leaves water off the list', () => {
    expect(listFor([{ name: 'A', servings: 4, lines: ['1 l water', '200 ml di acqua'] }])).toEqual([]);
  });

  it('adds items typed by hand to the matching line', () => {
    const lines = listFor([{ name: 'A', servings: 4, lines: ['2 onions'] }], [
      '1 onion',
      'birthday candles',
    ]);
    const onion = only(lines, 'onion');
    expect(onion.amount).toBe(450);
    expect(onion.sources.map((s) => s.kind)).toEqual(['recipe', 'hand']);
    expect(lines.find((l) => l.ingredientId === null)?.nameEn).toBe('birthday candles');
  });

  it('counts the same recipe twice when it is planned twice', () => {
    const dish = { name: 'Soup', servings: 4, lines: ['3 onions'] };
    const lines = listFor([dish, dish]);
    expect(only(lines, 'onion').amount).toBe(900);
  });
});

describe('ticking items', () => {
  const onions = (lines: string[]) => only(listFor([{ name: 'A', servings: 4, lines }]), 'onion');

  it('starts as to buy, or as a cupboard check', () => {
    expect(applyStatus(onions(['2 onions']), undefined).state).toBe('to-buy');
    const oil = only(listFor([{ name: 'A', servings: 4, lines: ['1 tbsp olive oil'] }]), 'olive-oil');
    expect(applyStatus(oil, undefined).state).toBe('check');
    expect(applyStatus(oil, { state: 'to-buy', amount: null }).state).toBe('to-buy');
  });

  it('stays bought when the plan needs the same or less', () => {
    const bought = { state: 'bought' as const, amount: 300 };
    expect(applyStatus(onions(['2 onions']), bought).state).toBe('bought');
    expect(applyStatus(onions(['1 onion']), bought).state).toBe('bought');
  });

  it('asks for the difference when a recipe is added after buying', () => {
    const result = applyStatus(onions(['5 onions']), { state: 'bought', amount: 300 });
    expect(result).toEqual({ state: 'to-buy', remaining: 450, already: 300 });
  });
});
