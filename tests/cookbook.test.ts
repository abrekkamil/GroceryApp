import { describe, expect, it } from 'vitest';
import { COOKBOOK, KINDS, findIdeas, linesOf } from '../src/domain/cookbook';
import { formatPortion } from '../src/domain/format';
import { nameKey } from '../src/domain/match';
import { parseLine, parseRecipeText } from '../src/domain/parse';
import { search } from '../src/domain/search';
import { convert } from '../src/domain/units';
import { ingredientsById, matcher } from './helpers';

const first = (query: string) => findIdeas(query)[0]?.id;
const ids = (query: string) => findIdeas(query).map((d) => d.id);

describe('the built-in recipes', () => {
  it('has at least 120 dishes, each with its own id, both names and a kind', () => {
    expect(COOKBOOK.length).toBeGreaterThanOrEqual(120);
    expect(new Set(COOKBOOK.map((d) => d.id)).size).toBe(COOKBOOK.length);
    expect(new Set(COOKBOOK.map((d) => nameKey(d.en))).size).toBe(COOKBOOK.length);
    expect(new Set(COOKBOOK.map((d) => nameKey(d.it))).size).toBe(COOKBOOK.length);
    for (const d of COOKBOOK) {
      expect(d.en && d.it, d.id).toBeTruthy();
      expect(KINDS.some((k) => k.id === d.kind), d.id).toBe(true);
      expect(d.servings, d.id).toBeGreaterThan(0);
    }
    for (const k of KINDS) expect(COOKBOOK.filter((d) => d.kind === k.id).length, k.name).toBeGreaterThanOrEqual(5);
  });

  it('uses only products the app knows, once each, in units it can add up', () => {
    const problems: string[] = [];
    for (const dish of COOKBOOK) {
      const seen = new Set<string>();
      for (const line of linesOf(dish)) {
        const read = parseRecipeText(line, matcher);
        const item = read[0];
        const ingredient = item?.ingredientId ? ingredientsById.get(item.ingredientId) : undefined;
        if (read.length !== 1 || !item || !ingredient) problems.push(`${dish.id}: "${line}" is not recognised`);
        else if (seen.has(ingredient.id)) problems.push(`${dish.id}: ${ingredient.id} is there twice`);
        else if (item.amount === null) {
          if (!ingredient.cupboard) problems.push(`${dish.id}: "${line}" has no amount`);
        } else if (convert(item.amount, item.unit!, ingredient).unit !== ingredient.base) {
          problems.push(`${dish.id}: "${line}" cannot be added to other ${ingredient.en}`);
        }
        if (ingredient) seen.add(ingredient.id);
      }
      if (linesOf(dish).length < 3) problems.push(`${dish.id}: too few ingredients`);
    }
    expect(problems).toEqual([]);
  });

  it('has sensible amounts for one person', () => {
    const problems: string[] = [];
    for (const dish of COOKBOOK) {
      let grams = 0;
      for (const line of linesOf(dish)) {
        const item = parseLine(line, matcher);
        const ingredient = ingredientsById.get(item.ingredientId ?? '');
        if (!ingredient || item.amount === null || ingredient.id === 'stock' || ingredient.ignore) continue;
        const { amount, unit } = convert(item.amount, item.unit!, ingredient);
        const each = (unit === 'piece' ? amount * (ingredient.count?.g ?? 0) : amount) / dish.servings;
        grams += each;
        const most = { 'meat-fish': 400, 'pasta-rice': 200, 'dairy-eggs': 300 }[ingredient.aisle as string] ?? 400;
        if (each > most) problems.push(`${dish.id}: ${Math.round(each)} g of ${ingredient.en} each`);
        if (ingredient.id === 'salt' || (ingredient.aisle === 'oils-spices' && each > 45)) {
          problems.push(`${dish.id}: ${Math.round(each)} of ${ingredient.en} each`);
        }
      }
      if (grams < 60 || grams > 950) problems.push(`${dish.id}: ${Math.round(grams)} g each in all`);
    }
    expect(problems).toEqual([]);
  });
});

describe('amounts for another number of people', () => {
  it('writes halves and thirds the way a recipe does', () => {
    expect(formatPortion(0.5, 'piece')).toBe('½');
    expect(formatPortion(1.5, 'tbsp')).toBe('1½ tbsp');
    expect(formatPortion(2 / 3, 'clove')).toBe('⅔ clove');
    expect(formatPortion(3, 'clove')).toBe('3 cloves');
    expect(formatPortion(1.6, 'piece')).toBe('1.6');
    expect(formatPortion(120, 'g')).toBe('120 g');
  });
});

describe('searching for a recipe', () => {
  it('finds a dish by either name, with or without accents and capitals', () => {
    for (const q of ['ragù', 'ragu', 'RAGU', 'pasta al ragù', 'pasta with ragu']) expect(first(q), q).toBe('ragu');
    expect(first('melanzane parmigiana')).toBe('parmigiana');
    expect(first("shepherd's pie")).toBe('shepherds-pie');
    expect(first('shepherds pie')).toBe('shepherds-pie');
    expect(first('tiramisu')).toBe('tiramisu');
  });

  it('finds a dish while the word is still being typed', () => {
    expect(first('carbon')).toBe('carbonara');
    expect(first('tiram')).toBe('tiramisu');
  });

  it('finds dishes by ingredient, in English and Italian', () => {
    expect(ids('aubergine')).toEqual(expect.arrayContaining(['norma', 'parmigiana']));
    expect(ids('melanzane').sort()).toEqual(ids('aubergine').sort());
    expect(ids('clams')).toContain('vongole');
  });

  it('puts dishes named after the word before dishes that only contain it', () => {
    const named = findIdeas('chicken').map((d) => /chicken/i.test(d.en));
    expect(named[0]).toBe(true);
    expect(named.lastIndexOf(true)).toBeLessThan(named.indexOf(false) === -1 ? Infinity : named.indexOf(false));
  });

  it('needs every word to match', () => {
    for (const d of findIdeas('chicken curry')) {
      expect(`${d.en} ${linesOf(d).join(' ')}`, d.id).toMatch(/chicken/i);
    }
    expect(first('chicken curry')).toBe('chicken-curry');
    expect(findIdeas('xyzzy')).toEqual([]);
    expect(findIdeas('chicken xyzzy')).toEqual([]);
  });

  it('finds every dish of a kind by the word for it, named ones first', () => {
    const count = (kind: string) => COOKBOOK.filter((d) => d.kind === kind).length;
    expect(findIdeas('pesce').filter((d) => d.kind === 'fish')).toHaveLength(count('fish'));
    expect(findIdeas('fish')[0]!.en).toMatch(/fish/i);
    expect(findIdeas('pasta').filter((d) => d.kind === 'pasta')).toHaveLength(count('pasta'));
    expect(first('pasta')).toBe('ragu');
  });

  it('does not call a dish chicken because it uses chicken stock', () => {
    expect(ids('chicken')).not.toContain('risotto-milanese');
  });

  it('shows everything when nothing is typed, and can be limited to a kind', () => {
    expect(findIdeas('')).toHaveLength(COOKBOOK.length);
    expect(new Set(findIdeas('', 'fish').map((d) => d.kind))).toEqual(new Set(['fish']));
    expect(findIdeas('ragu', 'sweet')).toEqual([]);
  });

  it('keeps the order of equally good matches', () => {
    const list = ['Onion soup', 'Onion tart', 'Leek soup'];
    const found = search('onion', list, (name) => ({ names: [name], ingredients: [] }));
    expect(found).toEqual(['Onion soup', 'Onion tart']);
  });
});
