import { describe, expect, it } from 'vitest';
import { parseLine, parseRecipeText } from '../src/domain/parse';
import { matcher } from './helpers';

const read = (text: string) => {
  const p = parseLine(text, matcher);
  return [p.amount, p.unit, p.ingredientId];
};

describe('reading one ingredient line', () => {
  it.each([
    // Plain amounts and units, with and without a space
    ['400 g spaghetti', 400, 'g', 'spaghetti'],
    ['400g spaghetti', 400, 'g', 'spaghetti'],
    ['1.5 kg potatoes', 1.5, 'kg', 'potato'],
    ['250 ml whole milk', 250, 'ml', 'whole-milk'],
    ['20 cl double cream', 20, 'cl', 'double-cream'],
    ['1 l passata', 1, 'l', 'passata'],
    ['2 tbsp tomato purée', 2, 'tbsp', 'tomato-puree'],
    ['1 tsp dried oregano', 1, 'tsp', 'oregano'],
    ['2 tins chickpeas', 2, 'tin', 'chickpeas'],
    ['1 pack of mozzarella', 1, 'pack', 'mozzarella'],
    // Italian
    ['2 cucchiai di olio extravergine d’oliva', 2, 'tbsp', 'olive-oil'],
    ['1 cucchiaino di sale', 1, 'tsp', 'salt'],
    ['2 spicchi d’aglio', 2, 'clove', 'garlic'],
    ["1 spicchio d'aglio", 1, 'clove', 'garlic'],
    ['1 scatola di ceci', 1, 'tin', 'chickpeas'],
    ['1 confezione di mozzarella', 1, 'pack', 'mozzarella'],
    ['2 etti di prosciutto crudo', 2, 'etto', 'prosciutto'],
    ['un etto e mezzo di pancetta', 1.5, 'etto', 'pancetta'],
    ['mezzo chilo di patate', 0.5, 'kg', 'potato'],
    ['un chilo e mezzo di pomodori', 1.5, 'kg', 'tomato'],
    ['2 chili di patate', 2, 'kg', 'potato'],
    ['300 g di farina 00', 300, 'g', 'plain-flour'],
    // Amount after the name
    ['Spaghetti 400 g', 400, 'g', 'spaghetti'],
    ['Farina 00: 300 g', 300, 'g', 'plain-flour'],
    ['Farina 00 300 g', 300, 'g', 'plain-flour'],
    ['Uova 3', 3, 'piece', 'egg'],
    ['Burro 50 g (a temperatura ambiente)', 50, 'g', 'butter'],
    // Fractions, words and ranges
    ['½ onion', 0.5, 'piece', 'onion'],
    ['1½ tsp cumin', 1.5, 'tsp', 'cumin'],
    ['1 1/2 tsp cumin', 1.5, 'tsp', 'cumin'],
    ['1/4 tsp nutmeg', 0.25, 'tsp', 'nutmeg'],
    ['Two carrots', 2, 'piece', 'carrot'],
    ['an onion', 1, 'piece', 'onion'],
    ['half a cucumber', 0.5, 'piece', 'cucumber'],
    ['juice of half a lemon', 0.5, 'piece', 'lemon'],
    ['Succo di 1 limone', 1, 'piece', 'lemon'],
    ['2-3 carrots', 3, 'piece', 'carrot'],
    ['2 to 3 carrots', 3, 'piece', 'carrot'],
    // Preparation notes and sizes
    ['2 large onions, finely chopped', 2, 'piece', 'onion'],
    ['3 large garlic cloves, crushed', 3, 'clove', 'garlic'],
    ['1 large clove of garlic', 1, 'clove', 'garlic'],
    ['2 celery sticks', 2, 'stick', 'celery'],
    ['2 heaped tbsp plain flour', 2, 'tbsp', 'plain-flour'],
    ['- 2 carrots', 2, 'piece', 'carrot'],
    ['• 2 carrots', 2, 'piece', 'carrot'],
    ['500 g 5% fat beef mince', 500, 'g', 'beef-mince'],
    // Wording found in real recipes
    ['2 mozzarelle da 125 g', 250, 'g', 'mozzarella'],
    ['4 salmon fillets (about 130g each)', 520, 'g', 'salmon'],
    ['2 scatolette di tonno sott’olio (80 g l’una)', 160, 'g', 'tuna'],
    ['4 rashers smoked streaky bacon, finely chopped', 4, 'slice', 'bacon'],
    ['Small bunch of coriander, chopped', 1, 'bunch', 'coriander'],
    ['small pack basil, leaves picked', 1, 'pack', 'basil'],
    ['1 thumb-sized piece ginger, grated', 1, 'piece', 'ginger'],
    ['2 tsp cornflour mixed with 1 tbsp water', 2, 'tsp', 'cornflour'],
    ['1kg floury potatoes, such as Maris Piper', 1, 'kg', 'potato'],
    ['1kg potatoes such as Maris Piper', 1, 'kg', 'potato'],
    ['2 tins of tuna in brine, drained', 2, 'tin', 'tuna'],
    ['1 loaf of bread', 1, 'piece', 'bread'],
    ['Half a bunch of parsley', 0.5, 'bunch', 'parsley'],
    ['Aglio 2 spicchi', 2, 'clove', 'garlic'],
    ['100 ml lemon juice', 100, 'ml', 'lemon'],
    ['240 g tinned chickpeas', 240, 'g', 'chickpeas'],
  ])('%s', (text, amount, unit, id) => {
    expect(read(text)).toEqual([amount, unit, id]);
  });

  it.each([
    ['1,500 g potatoes', 1500, 'g'],
    ['1.500 g di patate', 1500, 'g'],
    ['1,500 kg di patate', 1.5, 'kg'],
    ['1.500 kg potatoes', 1.5, 'kg'],
    ['0,250 kg di patate', 0.25, 'kg'],
    ['1,5 kg di patate', 1.5, 'kg'],
  ])('reads commas and full stops: %s', (text, amount, unit) => {
    expect(read(text)).toEqual([amount, unit, 'potato']);
  });

  it.each([
    ['2 x 400 g tins chopped tomatoes', 800, 'chopped-tomatoes'],
    ['2 x 400g tins of chopped tomatoes', 800, 'chopped-tomatoes'],
    ['1 x 400g tin chopped tomatoes', 400, 'chopped-tomatoes'],
    ['2 (400 g) tins chickpeas', 800, 'chickpeas'],
    ['2 tins (400 g each) chickpeas', 800, 'chickpeas'],
    ['2 scatole da 400 g di ceci', 800, 'chickpeas'],
    ['1 confezione da 250 g di mascarpone', 250, 'mascarpone'],
    ['1 tin of chickpeas (400 g)', 400, 'chickpeas'],
    ['400 g tin of chickpeas', 400, 'chickpeas'],
  ])('works out packs with a stated size: %s', (text, amount, id) => {
    expect(read(text)).toEqual([amount, 'g', id]);
  });

  it.each([
    ['Sale q.b.', 'salt'],
    ['sale qb', 'salt'],
    ['Sale quanto basta', 'salt'],
    ['Salt to taste', 'salt'],
    ['a pinch of salt', 'salt'],
    ['un pizzico di sale', 'salt'],
    ['2 pinches of salt', 'salt'],
    ['a drizzle of olive oil', 'olive-oil'],
    ['Basilico fresco q.b.', 'basil'],
  ])('leaves the quantity empty: %s', (text, id) => {
    expect(read(text)).toEqual([null, null, id]);
  });
});

describe('telling similar ingredients apart', () => {
  it.each([
    ['butter beans', 'butter-beans'],
    ['butter', 'butter'],
    ['olive oil', 'olive-oil'],
    ['coconut oil', 'coconut-oil'],
    ['olio di semi di girasole', 'sunflower-oil'],
    ['tomatoes', 'tomato'],
    ['tomato purée', 'tomato-puree'],
    ['concentrato di pomodoro', 'tomato-puree'],
    ['passata di pomodoro', 'passata'],
    ['pomodorini', 'cherry-tomato'],
    ['coconut milk', 'coconut-milk'],
    ['milk', 'milk'],
    ['spring onions', 'spring-onion'],
    ['chicken thighs', 'chicken-thigh'],
    ['petto di pollo', 'chicken-breast'],
    ['peanut butter', 'peanut-butter'],
  ])('%s', (name, id) => {
    expect(read(`100 g ${name}`)[2]).toBe(id);
  });

  it('uses the amount to tell a pepper from pepper', () => {
    expect(read('1 pepper')[2]).toBe('bell-pepper');
    expect(read('2 red peppers')[2]).toBe('bell-pepper-red');
    expect(read('1 tsp pepper')[2]).toBe('black-pepper');
    expect(read('pepper to taste')[2]).toBe('black-pepper');
    expect(read('2 peperoni')[2]).toBe('bell-pepper');
    expect(read('pepe q.b.')[2]).toBe('black-pepper');
  });

  it('tells the spice cloves from cloves of garlic', () => {
    expect(read('3 cloves')).toEqual([3, 'piece', 'cloves']);
    expect(read('3 cloves garlic')).toEqual([3, 'clove', 'garlic']);
  });

  it('never merges an unknown item into a similar one, only suggests it', () => {
    const p = parseLine('2 tbsp avocado oil', matcher);
    expect(p.ingredientId).toBeNull();
    expect(p.name).toBe('avocado oil');
    expect(p.amount).toBe(2);
    expect(p.suggestionId).not.toBeNull();
  });

  it.each([
    'dried basil', 'sweet chilli sauce', 'peanut oil', 'potato starch', 'celery salt', 'sugar snap peas',
    'tinned cherry tomatoes', 'pasta sauce', 'butter lettuce', 'crostata di mele', 'apple pie', 'pork pie',
    'coconut water', 'coconut yogurt', 'ginger beer', 'lemon curd', 'potato salad', 'rice pudding',
    'pear cider', 'toilet cleaner', 'baby food', 'chicken', 'beef', 'succo di pera', 'broccoli sprouts',
    'chocolate milk', 'almond biscuits', 'salmon paste', 'ham hock', 'tomato soup', 'garlic bread',
    // Barley in Italian, a pasta shape in English
    'orzo',
  ])('does not mistake "%s" for something on the list', (name) => {
    expect(read(`200 ml ${name}`)[2]).toBeNull();
  });

  it.each([
    ['ground ginger', 'ground-ginger'], ['zenzero in polvere', 'ground-ginger'],
    ['garlic powder', 'garlic-powder'], ['aglio in polvere', 'garlic-powder'],
    ['smoked salmon', 'smoked-salmon'], ['cream cheese', 'cream-cheese'], ['coconut cream', 'coconut-cream'],
    ['rice vinegar', 'rice-vinegar'], ['rice noodles', 'rice-noodles'], ['almond milk', 'almond-milk'],
    ['latte di mandorla', 'almond-milk'], ['fish sauce', 'fish-sauce'], ['black beans', 'black-beans'],
    ['tomato ketchup', 'ketchup'], ['orange juice', 'orange-juice'], ["succo d'arancia", 'orange-juice'],
    ['succo di mela', 'apple-juice'], ['panna da cucina', 'cooking-cream'], ['red lentils', 'red-lentils'],
    ['carne macinata mista', 'mixed-mince'], ['fresh yeast', 'fresh-yeast'], ['frozen spinach', 'frozen-spinach'],
    ['chocolate chips', 'chocolate-chips'], ['cavolo nero', 'cavolo-nero'], ['sun-dried tomatoes', 'sun-dried-tomatoes'],
    ['plum tomatoes', 'plum-tomatoes'], ['tuna steaks', 'tuna-steak'], ['acqua frizzante', 'sparkling-water'],
  ])('knows "%s" as its own product', (name, id) => {
    expect(read(`200 ml ${name}`)[2]).toBe(id);
  });

  it('tells the juice of a fruit from a carton of juice', () => {
    expect(read('succo di 1 arancia')).toEqual([1, 'piece', 'orange']);
    expect(read('juice of 2 oranges')).toEqual([2, 'piece', 'orange']);
    expect(parseLine('orange juice', matcher).ingredientId).toBe('orange-juice');
    expect(read('1 l orange juice')).toEqual([1, 'l', 'orange-juice']);
  });

  it('keeps an unknown item with its amount', () => {
    const p = parseLine('200 g dragon fruit', matcher);
    expect([p.amount, p.unit, p.ingredientId, p.name]).toEqual([200, 'g', null, 'dragon fruit']);
  });
});

describe('reading a pasted recipe', () => {
  it('splits "sale e pepe q.b." into two items', () => {
    const ids = parseRecipeText('Sale e pepe q.b.', matcher).map((p) => p.ingredientId);
    expect(ids).toEqual(['salt', 'black-pepper']);
  });

  it('splits "Olio, sale e pepe q.b." into three items', () => {
    const ids = parseRecipeText('Olio, sale e pepe q.b.', matcher).map((p) => p.ingredientId);
    expect(ids).toEqual(['olive-oil', 'salt', 'black-pepper']);
  });

  it('splits "Salt and freshly ground black pepper"', () => {
    const ids = parseRecipeText('Salt and freshly ground black pepper', matcher).map(
      (p) => p.ingredientId,
    );
    expect(ids).toEqual(['salt', 'black-pepper']);
  });

  it('skips blank lines and headings', () => {
    const text = 'For the sauce:\n\n2 onions\nPer la pasta:\n400 g penne\n';
    const ids = parseRecipeText(text, matcher).map((p) => p.ingredientId);
    expect(ids).toEqual(['onion', 'penne']);
  });
});
