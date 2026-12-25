import { ingredientById } from './ingredients';
import type { Price, Product } from './pricing';

/**
 * Prices read on 24 December 2026 on the public pages of Unicoop Firenze's own
 * online shop, prenotalaspesa.coopfirenze.it. They follow the normal rules for
 * online prices, so they stop being used after 14 days. None was checked on a shelf.
 *
 * Only prices seen on the shop's pages that day are here. Those in search results
 * were older and often wrong, so none of them was used.
 */
const SEEN_ON = '2026-12-24';
const STORE = 'unicoop-firenze';

interface More {
  /** Not the shop's own brand. Fruit and vegetables without a brand count as its own. */
  brand?: true;
  /** Reduced from the normal price. The shop did not say until when. */
  offer?: number;
}
/** Sold by weight: the price is for 1 kg. */
const LOOSE = 'loose';

/** The code is the shop's own number for the product, the last part of its page's address. */
type Row = [itemKey: string, code: string, name: string, euros: number, size: number | typeof LOOSE, pack?: string, more?: More];

const brand: More = { brand: true };

const FOUND: Row[] = [
  // Fruit
  ['apple-gala', '0100302927300', 'Gala apples', 2.14, 900, '900 g'],
  ['apple-gala', '0100628162700', 'Gala apples', 2.9, 2000, '2 kg'],
  ['apple-golden', '0100318196600', 'Golden Delicious apples', 2.14, 1000, '1 kg'],
  ['apple-granny-smith', '0100180005010', 'Granny Smith apples', 1.98, LOOSE],
  // The variety sold as Pink Lady.
  ['apple-pink-lady', '0100443751100', 'Cripps Pink apples', 2.9, 800, '4 (800 g)'],
  ['apple-red-delicious', '0100449232200', 'Red Delicious apples', 2.47, 900, '900 g'],
  ['apple-renetta', '0100716368000', 'Renette apples', 3.17, 900, '4 (900 g)'],
  ['banana', '0100718888000', 'Bananas', 2.18, LOOSE],
  ['banana', '0100111281300', 'Bananas, organic', 2.22, 800, '800 g'],
  ['lemon', '0100185340010', 'Lemons', 2.98, LOOSE],

  // Vegetables and herbs
  ['tomato', '0100181092810', 'Red tomatoes', 2.98, LOOSE],
  ['tomato-beef', '0100633703700', 'Beef tomatoes', 2.98, LOOSE],
  ['cherry-tomato', '0100634033900', 'Cherry tomatoes', 2.03, 300, '300 g'],
  ['cherry-tomato', '0100477870700', 'Cherry tomatoes', 2.83, 400, '400 g'],
  ['courgette', '0100181060010', 'Courgettes', 3.98, LOOSE],
  ['courgette', '0100311902800', 'Dark courgettes', 3.22, 900, '900 g'],
  ['aubergine', '0100490603200', 'Aubergines', 2.98, LOOSE],
  ['bell-pepper-mixed', '0100669495700', 'Mixed peppers', 3.48, LOOSE],
  ['carrot', '0100487224800', 'Carrots', 1.46, 1000, '1 kg'],
  ['carrot', '0100750965900', 'Carrots', 1.28, 500, '500 g'],
  ['onion', '0100181210432', 'Yellow onions', 1.6, 1000, '1 kg'],
  ['red-onion', '0100730643000', 'Red onions', 1.71, 1000, '1 kg'],
  ['shallot', '0100638280100', 'Shallots', 3.01, 500, '500 g'],
  ['garlic', '0100448562100', 'Garlic', 1.46, 150, '150 g'],
  ['leek', '0100181213010', 'Leeks', 2.68, LOOSE],
  ['celery', '0100441925700', 'Celery', 2.48, LOOSE],
  ['broccoli', '0100181101710', 'Broccoli', 1.78, LOOSE],
  ['cauliflower', '0100181100810', 'Cauliflower', 1.78, LOOSE],
  ['cabbage', '0100730605800', 'White cabbage', 1.48, LOOSE],
  ['cavolo-nero', '0100181101110', 'Cavolo nero', 1.98, LOOSE],
  ['lettuce', '0100181000812', 'Lettuce', 2.47, LOOSE],
  ['lettuce-romaine', '0100181001110', 'Romaine lettuce', 2.47, LOOSE],
  ['radicchio', '0100181000010', 'Radicchio', 2.58, LOOSE],
  ['potato-yellow', '0100442090500', 'Yellow potatoes', 3.17, 2000, '2 kg'],
  ['potato-yellow', '0100661151600', 'Small yellow potatoes', 2.14, 1000, '1 kg'],
  ['potato-white', '0100445666100', 'White potatoes', 3.17, 1500, '1.5 kg'],
  ['potato-red', '0100749028800', 'Red potatoes', 3.4, 1500, '1.5 kg'],
  ['sweet-potato', '0100490047500', 'Sweet potatoes', 3.22, 800, '800 g'],
  ['mushroom-button', '0100751031000', 'Button mushrooms', 2.68, 500, '500 g', { offer: 1.48 }],
  ['mushroom-portobello', '0100490680600', 'Portobello mushrooms', 2.79, 300, '300 g'],
  ['basil', '0100749426000', 'Basil', 2.14, 60, '60 g'],
  ['parsley', '0100181200910', 'Parsley', 0.49, 150, 'a bunch (150 g)'],
  ['rosemary', '0100755221100', 'Rosemary', 1.06, 30, '30 g', brand],
  ['sage', '0100755221600', 'Sage', 1.06, 30, '30 g', brand],
  ['thyme', '0100752805700', 'Thyme', 1.25, 20, '20 g', brand],
  ['mint', '0100752805200', 'Mint', 1.25, 20, '20 g', brand],
  ['chives', '0100752805600', 'Chives', 1.25, 20, '20 g', brand],

  // Eggs, milk and cheese
  ['egg', '0100756352900', 'Large eggs', 2.45, 10, '10'],
  ['egg', '0100754019200', 'Eggs', 2.11, 6, '6'],
  ['egg', '0100228007000', 'Eggs, organic', 2.39, 6, '6'],
  ['milk', '0100755191900', 'Semi-skimmed milk', 1.36, 1000, '1 l, fresh'],
  ['milk', '0100723161000', 'Semi-skimmed milk', 0.97, 1000, '1 l, UHT'],
  ['whole-milk', '0100723161300', 'Whole milk', 1.09, 1000, '1 l, UHT'],
  ['butter', '0100377411000', 'Butter', 1.85, 250, '250 g'],
  ['butter', '0100377415000', 'Butter', 3.59, 500, '500 g'],
  ['double-cream', '0100676497900', 'Fresh cream', 1.29, 250, '250 ml'],
  ['cooking-cream', '0100452612500', 'Cooking cream', 0.89, 200, '200 ml'],
  ['yogurt', '0100719371600', 'Plain yogurt', 1.3, 500, '500 g'],
  ['yogurt', '0100303865500', 'Plain yogurt, value range', 1, 500, '500 g'],
  ['mozzarella', '0100379894000', 'Mozzarella', 0.97, 125, '125 g'],
  ['mozzarella', '0100379895000', 'Mozzarella', 2.49, 375, '3 x 125 g'],
  ['parmesan', '0100448166900', 'Parmigiano Reggiano', 7.96, 300, '300 g, 24 months'],
  ['parmesan', '0100723168300', 'Parmigiano Reggiano', 11.29, 400, '400 g, 30 months'],
  ['grana', '0100759467100', 'Grana Padano', 8.19, 400, '400 g'],
  ['ricotta', '0100284700100', 'Ricotta', 0.79, 250, '250 g'],

  // Meat
  ['chicken-breast', '0100753269300', 'Chicken breast slices', 4.88, 400, '400 g'],
  ['chicken-breast', '0100753272400', 'Chicken breast fillets', 4.79, 400, '400 g'],
  ['chicken-thigh', '0100753448300', 'Chicken thighs, skinless', 2.84, 450, '450 g'],
  ['chicken-drumstick', '0100728334200', 'Chicken drumsticks', 4.14, 900, '900 g', brand],
  ['beef-mince', '0100112698200', 'Beef mince', 7.29, 450, '450 g'],
  ['mixed-mince', '0100701372900', 'Beef and pork mince', 5.57, 480, '480 g', brand],
  ['pork-mince', '0100656144000', 'Pork mince', 3.9, 500, '500 g', brand],
  ['sausage', '0100441911700', 'Pork sausages', 3.14, 320, '320 g'],
  ['cooked-ham', '0100163000720', 'Cooked ham', 2.68, 150, '150 g'],
  ['pancetta', '0100311905300', 'Pancetta cubes', 2.5, 200, '200 g'],

  // Bread and the cupboard
  ['bread', '0100010048400', 'Plain loaf', 1, 500, '500 g'],
  ['bread', '0100721066000', 'Sliced white bread', 0.72, 330, '330 g'],
  ['olive-oil', '0100090210120', 'Extra virgin olive oil', 6.6, 1000, '1 l'],
  ['olive-oil', '0100651301700', 'Extra virgin olive oil, Italian', 4.49, 500, '500 ml'],
  ['sunflower-oil', '0100090020020', 'Sunflower oil', 1.93, 1000, '1 l'],
  ['passata', '0100497128300', 'Passata, value range', 1.25, 1000, '1 kg'],
  ['passata', '0100646284700', 'Passata', 1.24, 750, '3 x 250 g'],
  ['chopped-tomatoes', '0100799255100', 'Chopped tomatoes', 1.43, 800, '2 x 400 g'],
  ['chopped-tomatoes', '0100497129000', 'Finely chopped tomatoes', 0.97, 400, '400 g'],
  ['plum-tomatoes', '0100408304300', 'Peeled plum tomatoes', 1.25, 400, '400 g', { ...brand, offer: 0.87 }],
  ['tomato-puree', '0100103010500', 'Tomato purée', 0.89, 140, '140 g'],
  ['spaghetti', '0100314217300', 'Spaghetti', 1.13, 500, '500 g'],
  ['penne', '0100306029200', 'Penne', 0.65, 500, '500 g'],
  ['fusilli', '0100306029400', 'Fusilli', 0.65, 500, '500 g'],
  ['fusilli', '0100781076100', 'Fusilli, value range', 0.97, 1000, '1 kg'],
  ['rice', '0100013030170', 'Ribe rice', 2.27, 1000, '1 kg'],
  ['rice', '0100305310800', 'Long grain rice, value range', 3.3, 2000, '2 kg'],
  ['risotto-rice', '0100013070010', 'Carnaroli rice', 2.79, 1000, '1 kg'],
  ['basmati', '0100289157200', 'Basmati rice', 1.55, 500, '500 g'],
  ['plain-flour', '0100012010360', 'Flour 00', 0.79, 1000, '1 kg'],
  ['plain-flour', '0100305316400', 'Flour 00, value range', 0.56, 1000, '1 kg'],
  ['sugar', '0100521944000', 'Sugar', 1.19, 1000, '1 kg', brand],
  ['salt', '0100626212700', 'Fine sea salt', 0.38, 1000, '1 kg'],
  ['black-pepper', '0100496619000', 'Ground black pepper', 1.34, 50, '50 g', brand],
  ['tuna', '0100319528600', 'Tuna in olive oil', 2.8, 210, '3 x 70 g'],
  ['tuna', '0100319556500', 'Tuna in olive oil', 3.35, 280, '2 x 140 g'],
  ['chickpeas', '0100448370100', 'Tinned chickpeas, organic', 1.19, 400, '400 g'],
  ['cannellini', '0100766086900', 'Tinned cannellini beans', 0.52, 400, '400 g'],
  ['borlotti', '0100766148700', 'Tinned borlotti beans', 0.56, 240, '240 g'],
  ['coffee', '0100293545800', 'Ground coffee', 2.7, 250, '250 g'],
  ['coffee', '0100248226000', 'Ground coffee', 4.85, 500, '2 x 250 g'],

  // The price is for one bottle. The online shop sells at least six.
  ['still-water', '0100720663100', 'Still water', 0.3, 1500, '1.5 l bottle (6 or more online)'],
  ['sparkling-water', '0100720664400', 'Sparkling water', 0.3, 1500, '1.5 l bottle (6 or more online)'],
];

const products: Product[] = [];
const prices: Price[] = [];

for (const [itemKey, code, name, euros, size, pack, more = {}] of FOUND) {
  const { base, count } = ingredientById.get(itemKey)!;
  const id = `test-${STORE}-${code}`;
  const loose = size === LOOSE;
  // Lemons are counted on the list but weighed at the till.
  const weighed = loose && base === 'piece' && count;
  products.push({
    id,
    storeId: STORE,
    itemKey,
    name: `${name}, ${loose ? 'per kg' : pack}`,
    ownBrand: !more.brand,
    packSize: loose ? null : size,
    packUnit: weighed ? 'g' : base,
    loose,
    ...(weighed ? { gPerPiece: count.g } : {}),
    updatedAt: 0,
    deletedAt: null,
  });
  const add = (amount: number, type: Price['type']) =>
    prices.push({
      id: `${id}-${type}`, productId: id, pence: Math.round(amount * 100), type,
      source: 'online', seenOn: SEEN_ON, validTo: null, createdAt: 0,
    });
  add(euros, 'normal');
  if (more.offer) add(more.offer, 'offer');
}

export const UNICOOP_FIRENZE = { products, prices };
