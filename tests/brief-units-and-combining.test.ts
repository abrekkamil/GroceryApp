// The six "Units and combining" tests from section 8 of BRIEF.md.
import { describe, expect, it } from 'vitest';
import { formatAmount } from '../src/domain/format';
import { listFor, only } from './helpers';

describe('BRIEF section 8: units and combining', () => {
  it('3 onions in one recipe and 2 in another give one line: 5 onions, 750 g', () => {
    const lines = listFor([
      { name: 'Soup', servings: 4, lines: ['3 onions'] },
      { name: 'Ragu', servings: 4, lines: ['2 cipolle'] },
    ]);
    expect(lines).toHaveLength(1);
    const onion = only(lines, 'onion');
    expect(onion.amount).toBe(750);
    expect(onion.unit).toBe('g');
    expect(onion.count).toEqual({ value: 5, unit: 'piece', exact: true });
    expect(formatAmount(onion)).toBe('5 (750 g)');
    expect(onion.sources.map((s) => s.name)).toEqual(['Soup', 'Ragu']);
  });

  it('"400 g spaghetti" and "0,5 kg di spaghetti" give 900 g', () => {
    const lines = listFor([
      { name: 'Carbonara', servings: 4, lines: ['400 g spaghetti'] },
      { name: 'Aglio e olio', servings: 4, lines: ['0,5 kg di spaghetti'] },
    ]);
    expect(lines).toHaveLength(1);
    expect(only(lines, 'spaghetti')).toMatchObject({ amount: 900, unit: 'g' });
  });

  it('"2 cucchiai di olio" gives 30 ml of oil, under "Check the cupboard"', () => {
    const lines = listFor([{ name: 'Sugo', servings: 4, lines: ['2 cucchiai di olio'] }]);
    expect(lines).toHaveLength(1);
    expect(only(lines, 'olive-oil')).toMatchObject({ amount: 30, unit: 'ml', cupboard: true });
  });

  it('a recipe for 4 planned for 2 halves every amount', () => {
    const lines = listFor([
      {
        name: 'Pasta al forno',
        servings: 4,
        planned: 2,
        lines: ['400 g penne', '500 ml passata', '3 eggs', '2 onions'],
      },
    ]);
    expect(only(lines, 'penne').amount).toBe(200);
    expect(only(lines, 'passata').amount).toBe(250);
    expect(only(lines, 'egg').amount).toBe(1.5);
    expect(only(lines, 'onion').amount).toBe(150);
  });

  it('"Butter beans" is not added to butter', () => {
    const lines = listFor([
      { name: 'Stew', servings: 4, lines: ['400 g butter beans', '50 g butter'] },
    ]);
    expect(lines).toHaveLength(2);
    expect(only(lines, 'butter-beans').amount).toBe(400);
    expect(only(lines, 'butter').amount).toBe(50);
  });

  it('"Sale q.b." creates a cupboard item with no quantity and no cost', () => {
    const lines = listFor([{ name: 'Sugo', servings: 4, lines: ['Sale q.b.'] }]);
    expect(lines).toHaveLength(1);
    expect(only(lines, 'salt')).toMatchObject({
      amount: null,
      cupboard: true,
      costsMoney: false,
    });
  });
});
