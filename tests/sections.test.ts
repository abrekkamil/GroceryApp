import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { addStock } from '../src/data/home';
import { moveToDetailed } from '../src/data/lists';
import { chooseAisle } from '../src/data/names';
import { db } from '../src/data/db';
import { addManualItems, loadIngredients, loadWeek, setStatus } from '../src/data/store';
import { AISLES, ingredientById, INGREDIENTS } from '../src/domain/ingredients';
import { placeOf } from '../src/domain/sections';
import type { AisleId } from '../src/domain/types';
import { listFor, matcher } from './helpers';

const WEEK = '2026-12-21';

/** Where somebody would look for it: known products by themselves, anything else by its words. */
const sectionOf = (text: string): AisleId => listFor([], [text])[0]!.aisle;

const wrong = (aisle: AisleId, text: string) =>
  text.split('|').flatMap((t) => (sectionOf(t) === aisle ? [] : [`${t}: ${sectionOf(t)}, not ${aisle}`]));

describe('the section of something the app does not know', () => {
  it('fits plain words', () => {
    expect([
      ...wrong('fruit-veg', 'fruit|vegetables|veg|veggies|salad|berries|herbs|greens|runner beans|dragon fruit'),
      ...wrong('meat-fish', 'chicken|meat|beef|pork|lamb|turkey|fish|mince|duck|burgers|meatballs|seafood|crab|trout'),
      ...wrong('dairy-eggs', 'cheese|brie|custard|kefir|cottage cheese'),
      ...wrong('bakery', 'cake|bagels|muffins|crumpets|doughnuts|pancakes'),
      ...wrong('pasta-rice', 'grains|pulses'),
      ...wrong('tins-jars', 'soup|beans|pickles'),
      ...wrong('baking', 'nuts|sprinkles|seeds'),
      ...wrong('snacks', 'chocolate|snacks|chewing gum|cereal bars'),
      ...wrong('oils-spices', 'sauce|spices|vinegar|stuffing|salt and pepper'),
      ...wrong('frozen', 'pizza|ice|ice lollies'),
      ...wrong('drinks', 'juice|wine|squash drink|lemonade|gin|hot chocolate|drinks|smoothies'),
      ...wrong(
        'household',
        'condoms|tampons|plasters|paracetamol|vitamins|candles|sun cream|moisturiser|mouthwash|cotton buds|dental floss|sandwich bags|wrapping paper',
      ),
    ]).toEqual([]);
  });

  it('goes by what the thing is, not by its flavour', () => {
    expect([
      ...wrong('drinks', 'lemon tea|mint tea|peach iced tea|ginger beer|cranberry juice|coconut water|orange squash'),
      ...wrong('dairy-eggs', 'cherry yoghurt|chocolate milk|garlic and herb cheese'),
      ...wrong('bakery', 'banana bread|carrot cake|apple pie|hot dog buns|garlic bread|cinnamon buns'),
      ...wrong('tins-jars', 'tomato soup|chicken soup|tinned fruit|tinned peaches'),
      ...wrong('snacks', 'cheese crackers|ginger biscuits|chocolate cereal|jelly beans'),
      ...wrong('oils-spices', 'mint sauce|garlic mayo|lemon vinegar'),
      ...wrong('meat-fish', 'chicken kiev|hot dogs|garlic prawns|lemon chicken|turkey in gravy|fish for dinner'),
      ...wrong('fruit-veg', 'fruit salad|potato salad|bag of apples for the kids'),
      ...wrong('frozen', 'frozen fruit|frozen dumplings|strawberry ice cream|pepperoni pizza'),
    ]).toEqual([]);
  });

  it('keeps things for people, pets and the house away from the food', () => {
    expect(
      wrong(
        'household',
        'face cream|hand cream|body butter|coconut shampoo|cat treats|dog biscuits|toilet cleaner|lemon washing up liquid|tea towels|wine glasses|baby shampoo|hair oil|cake tin|pizza cutter',
      ),
    ).toEqual([]);
  });

  it('understands Italian, where the thing comes first', () => {
    expect([
      ...wrong('fruit-veg', 'frutta|verdura|verdure|insalata di frutta|frutta di stagione'),
      ...wrong('meat-fish', 'pollo|carne|pesce|maiale|pollo al limone|hamburger|polpette al sugo'),
      ...wrong('dairy-eggs', 'formaggio|yogurt al limone|latte al cioccolato|formaggio con noci'),
      ...wrong('bakery', 'torta di mele|torta|pane all’olio'),
      ...wrong('tins-jars', 'zuppa di pesce|minestrone|sugo di carne'),
      ...wrong('snacks', 'cioccolato|biscotti al limone|merendine'),
      ...wrong('frozen', 'pizza|pizza ai funghi|ghiaccio|verdure surgelate'),
      ...wrong('drinks', 'tè al limone|vino|succo tropicale|bibite'),
      ...wrong('household', 'preservativi|cerotti|crema solare|cotton fioc|candele'),
    ]).toEqual([]);
  });

  it('is Other only when no word helps', () => {
    for (const text of ['xyzzy', 'something nice', 'present for Ana', '???']) expect(placeOf(text).aisle, text).toBe('other');
  });

  it('only ever fills in a real section, and the picture of a real product', () => {
    const aisles = new Set(AISLES.map((a) => a.id));
    for (const i of INGREDIENTS) {
      for (const name of [i.en, i.it, ...i.names]) {
        const { aisle, like } = placeOf(`${name} xyzzy`);
        expect(aisles.has(aisle), name).toBe(true);
        expect(like === null || ingredientById.has(like), name).toBe(true);
      }
    }
  });

  it('agrees with the product list', () => {
    const differ = INGREDIENTS.filter((i) => placeOf(i.en).aisle !== i.aisle || placeOf(i.it).aisle !== i.aisle);
    expect(differ.map((i) => `${i.en} / ${i.it}`)).toEqual([]);
  });
});

describe('a guessed section', () => {
  it('changes nothing else: no product, no price and no amount is made up', () => {
    const [line] = listFor([], ['lemon tea']);
    expect(line).toMatchObject({
      key: 'name=lemon tea:none', ingredientId: null, nameEn: 'lemon tea', nameIt: null, aisle: 'drinks', picture: 'tea',
      amount: null, unit: null, cupboard: false, costsMoney: true,
    });
    expect(matcher.match('lemon tea').ingredient).toBeNull();
    expect(matcher.match('chicken').ingredient).toBeNull();
  });

  it('is never used for a product the app knows', () => {
    expect(listFor([], ['olive oil'])[0]).toMatchObject({ ingredientId: 'olive-oil', aisle: 'oils-spices', picture: 'olive-oil' });
  });
});

describe('choosing the section by hand', () => {
  beforeEach(() => Promise.all(db.tables.map((t) => t.clear())));

  const lines = async () => (await loadWeek(WEEK)).lines;
  const only = async () => {
    const all = await lines();
    expect(all).toHaveLength(1);
    return all[0]!;
  };

  it('moves the item, and is remembered the next time', async () => {
    await addManualItems(WEEK, 'dulse');
    expect((await only()).aisle).toBe('other');
    await chooseAisle(await only(), 'fruit-veg');
    expect(await only()).toMatchObject({ aisle: 'fruit-veg', nameEn: 'Dulse', amount: null });

    await addManualItems('2026-12-28', '2 Dulse');
    expect((await loadWeek('2026-12-28')).lines[0]).toMatchObject({ aisle: 'fruit-veg', amount: 2 });
  });

  it('corrects a wrong guess, and can be changed again', async () => {
    await addManualItems(WEEK, 'chicken kiev');
    await chooseAisle(await only(), 'frozen');
    expect((await only()).aisle).toBe('frozen');
    await chooseAisle(await only(), 'meat-fish');
    expect((await only()).aisle).toBe('meat-fish');
    expect((await loadIngredients()).list.filter((i) => i.id.startsWith('own-'))).toHaveLength(1);
  });

  it('keeps the amount, the tick and the place on the detailed list', async () => {
    await addManualItems(WEEK, '300 g dulse, dried');
    const before = await only();
    await setStatus(WEEK, before.key, 'bought', 300);
    await moveToDetailed(WEEK, [before.key.split(':')[0]!]);
    await chooseAisle(before, 'fruit-veg');

    const { lines: after, statuses, detailed } = await loadWeek(WEEK);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ aisle: 'fruit-veg', amount: 300, unit: 'g' });
    expect(statuses.get(after[0]!.key)).toMatchObject({ state: 'bought', amount: 300 });
    expect(detailed.get(after[0]!.ingredientId!)).toMatchObject({ on: true });
  });

  it('leaves the products of the app as they are', async () => {
    await addManualItems(WEEK, 'butter');
    await chooseAisle(await only(), 'frozen');
    expect(await only()).toMatchObject({ ingredientId: 'butter', aisle: 'dairy-eggs' });
  });

  it('follows something at home too', async () => {
    await addStock('dulse');
    await addManualItems(WEEK, 'dulse');
    await chooseAisle(await only(), 'fruit-veg');
    const stock = (await db.stock.toArray()).filter((s) => !s.deletedAt);
    const { byId } = await loadIngredients();
    expect(stock.map((s) => byId.get(s.ingredientId!)?.aisle)).toEqual(['fruit-veg']);
  });
});
