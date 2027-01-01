/**
 * What to look for on the public pages of Unicoop Firenze's own online shop,
 * prenotalaspesa.coopfirenze.it. Their prices are in public/prices/unicoop-firenze.json,
 * which scripts/refresh-prices.ts reads again every week.
 *
 * That script runs this file as it is, so it must not import anything.
 */
export type ShopProduct = [
  itemKey: string,
  /** The shop's own number for the product, the last part of its page's address. */
  code: string,
  name: string,
  /** In grams, millilitres or pieces. Loose things are sold by weight, and priced for 1 kg. */
  size: number | 'loose',
  pack?: string,
  more?: {
    /** Not the shop's own brand. Fruit and vegetables without a brand count as its own. */
    brand?: true;
    /** The size on the page, when that is not the whole pack: a tin is weighed without its water. */
    shown?: number;
  },
];

export const FIRENZE_PRODUCTS: ShopProduct[] = [
  // Fruit
  ['apple-gala', '0100302927300', 'Gala apples', 900, '900 g'],
  ['apple-gala', '0100628162700', 'Gala apples', 2000, '2 kg'],
  ['apple-golden', '0100318196600', 'Golden Delicious apples', 1000, '1 kg'],
  ['apple-granny-smith', '0100180005010', 'Granny Smith apples', 'loose'],
  // The variety sold as Pink Lady.
  ['apple-pink-lady', '0100443751100', 'Cripps Pink apples', 800, '4 (800 g)'],
  ['apple-red-delicious', '0100449232200', 'Red Delicious apples', 900, '900 g'],
  ['apple-renetta', '0100716368000', 'Renette apples', 900, '4 (900 g)'],
  ['banana', '0100718888000', 'Bananas', 'loose'],
  ['banana', '0100111281300', 'Bananas, organic', 800, '800 g'],
  ['lemon', '0100185340010', 'Lemons', 'loose'],

  // Vegetables and herbs
  ['tomato', '0100181092810', 'Red tomatoes', 'loose'],
  ['tomato-beef', '0100633703700', 'Beef tomatoes', 'loose'],
  ['cherry-tomato', '0100634033900', 'Cherry tomatoes', 300, '300 g'],
  ['cherry-tomato', '0100477870700', 'Cherry tomatoes', 400, '400 g'],
  ['courgette', '0100181060010', 'Courgettes', 'loose'],
  ['courgette', '0100311902800', 'Dark courgettes', 900, '900 g'],
  ['aubergine', '0100490603200', 'Aubergines', 'loose'],
  ['bell-pepper-mixed', '0100669495700', 'Mixed peppers', 'loose'],
  ['carrot', '0100487224800', 'Carrots', 1000, '1 kg'],
  ['carrot', '0100750965900', 'Carrots', 500, '500 g'],
  ['onion', '0100181210432', 'Yellow onions', 1000, '1 kg'],
  ['red-onion', '0100730643000', 'Red onions', 1000, '1 kg'],
  ['shallot', '0100638280100', 'Shallots', 500, '500 g'],
  ['garlic', '0100448562100', 'Garlic', 150, '150 g'],
  ['leek', '0100181213010', 'Leeks', 'loose'],
  ['celery', '0100441925700', 'Celery', 'loose'],
  ['broccoli', '0100181101710', 'Broccoli', 'loose'],
  ['cauliflower', '0100181100810', 'Cauliflower', 'loose'],
  ['cabbage', '0100730605800', 'White cabbage', 'loose'],
  ['cavolo-nero', '0100181101110', 'Cavolo nero', 'loose'],
  ['lettuce', '0100181000812', 'Lettuce', 'loose'],
  ['lettuce-romaine', '0100181001110', 'Romaine lettuce', 'loose'],
  ['radicchio', '0100181000010', 'Radicchio', 'loose'],
  ['potato-yellow', '0100442090500', 'Yellow potatoes', 2000, '2 kg'],
  ['potato-yellow', '0100661151600', 'Small yellow potatoes', 1000, '1 kg'],
  ['potato-white', '0100445666100', 'White potatoes', 1500, '1.5 kg'],
  ['potato-red', '0100749028800', 'Red potatoes', 1500, '1.5 kg'],
  ['sweet-potato', '0100490047500', 'Sweet potatoes', 800, '800 g'],
  ['mushroom-button', '0100751031000', 'Button mushrooms', 500, '500 g'],
  ['mushroom-portobello', '0100490680600', 'Portobello mushrooms', 300, '300 g'],
  ['basil', '0100749426000', 'Basil', 60, '60 g'],
  ['parsley', '0100181200910', 'Parsley', 150, 'a bunch (150 g)'],
  ['rosemary', '0100755221100', 'Rosemary', 30, '30 g', { brand: true }],
  ['sage', '0100755221600', 'Sage', 30, '30 g', { brand: true }],
  ['thyme', '0100752805700', 'Thyme', 20, '20 g', { brand: true }],
  ['mint', '0100752805200', 'Mint', 20, '20 g', { brand: true }],
  ['chives', '0100752805600', 'Chives', 20, '20 g', { brand: true }],

  // Eggs, milk and cheese
  ['egg', '0100756352900', 'Large eggs', 10, '10'],
  ['egg', '0100754019200', 'Eggs', 6, '6'],
  ['egg', '0100228007000', 'Eggs, organic', 6, '6'],
  ['milk', '0100755191900', 'Semi-skimmed milk', 1000, '1 l, fresh'],
  ['milk', '0100723161000', 'Semi-skimmed milk', 1000, '1 l, UHT'],
  ['whole-milk', '0100723161300', 'Whole milk', 1000, '1 l, UHT'],
  ['butter', '0100377411000', 'Butter', 250, '250 g'],
  ['butter', '0100377415000', 'Butter', 500, '500 g'],
  ['double-cream', '0100676497900', 'Fresh cream', 250, '250 ml'],
  ['cooking-cream', '0100452612500', 'Cooking cream', 200, '200 ml'],
  ['yogurt', '0100719371600', 'Plain yogurt', 500, '500 g'],
  ['yogurt', '0100303865500', 'Plain yogurt, value range', 500, '500 g'],
  ['mozzarella', '0100379894000', 'Mozzarella', 125, '125 g'],
  ['mozzarella', '0100379895000', 'Mozzarella', 375, '3 x 125 g'],
  ['parmesan', '0100448166900', 'Parmigiano Reggiano', 300, '300 g, 24 months'],
  ['parmesan', '0100723168300', 'Parmigiano Reggiano', 400, '400 g, 30 months'],
  ['grana', '0100759467100', 'Grana Padano', 400, '400 g'],
  ['ricotta', '0100284700100', 'Ricotta', 250, '250 g'],

  // Meat
  ['chicken-breast', '0100753269300', 'Chicken breast slices', 400, '400 g'],
  ['chicken-breast', '0100753272400', 'Chicken breast fillets', 400, '400 g'],
  ['chicken-thigh', '0100753448300', 'Chicken thighs, skinless', 450, '450 g'],
  ['chicken-drumstick', '0100728334200', 'Chicken drumsticks', 900, '900 g', { brand: true }],
  ['beef-mince', '0100112698200', 'Beef mince', 450, '450 g'],
  ['mixed-mince', '0100701372900', 'Beef and pork mince', 480, '480 g', { brand: true }],
  ['pork-mince', '0100656144000', 'Pork mince', 500, '500 g', { brand: true }],
  ['sausage', '0100441911700', 'Pork sausages', 320, '320 g'],
  ['cooked-ham', '0100163000720', 'Cooked ham', 150, '150 g'],
  ['pancetta', '0100311905300', 'Pancetta cubes', 200, '200 g'],

  // Bread and the cupboard
  ['bread', '0100010048400', 'Plain loaf', 500, '500 g'],
  ['bread', '0100721066000', 'Sliced white bread', 330, '330 g'],
  ['olive-oil', '0100090210120', 'Extra virgin olive oil', 1000, '1 l'],
  ['olive-oil', '0100651301700', 'Extra virgin olive oil, Italian', 500, '500 ml'],
  ['sunflower-oil', '0100090020020', 'Sunflower oil', 1000, '1 l'],
  ['passata', '0100497128300', 'Passata, value range', 1000, '1 kg'],
  ['passata', '0100646284700', 'Passata', 750, '3 x 250 g'],
  ['chopped-tomatoes', '0100799255100', 'Chopped tomatoes', 800, '2 x 400 g'],
  ['chopped-tomatoes', '0100497129000', 'Finely chopped tomatoes', 400, '400 g'],
  ['plum-tomatoes', '0100408304300', 'Peeled plum tomatoes', 400, '400 g', { brand: true }],
  ['tomato-puree', '0100103010500', 'Tomato purée', 140, '140 g'],
  ['spaghetti', '0100314217300', 'Spaghetti', 500, '500 g'],
  ['penne', '0100306029200', 'Penne', 500, '500 g'],
  ['fusilli', '0100306029400', 'Fusilli', 500, '500 g'],
  ['fusilli', '0100781076100', 'Fusilli, value range', 1000, '1 kg'],
  ['rice', '0100013030170', 'Ribe rice', 1000, '1 kg'],
  ['rice', '0100305310800', 'Long grain rice, value range', 2000, '2 kg'],
  ['risotto-rice', '0100013070010', 'Carnaroli rice', 1000, '1 kg'],
  ['basmati', '0100289157200', 'Basmati rice', 500, '500 g'],
  ['plain-flour', '0100012010360', 'Flour 00', 1000, '1 kg'],
  ['plain-flour', '0100305316400', 'Flour 00, value range', 1000, '1 kg'],
  ['sugar', '0100521944000', 'Sugar', 1000, '1 kg', { brand: true }],
  ['salt', '0100626212700', 'Fine sea salt', 1000, '1 kg'],
  ['black-pepper', '0100496619000', 'Ground black pepper', 50, '50 g', { brand: true }],
  ['tuna', '0100319528600', 'Tuna in olive oil', 210, '3 x 70 g'],
  ['tuna', '0100319556500', 'Tuna in olive oil', 280, '2 x 140 g'],
  ['chickpeas', '0100448370100', 'Tinned chickpeas, organic', 400, '400 g', { shown: 240 }],
  ['cannellini', '0100766086900', 'Tinned cannellini beans', 400, '400 g', { shown: 240 }],
  ['borlotti', '0100766148700', 'Tinned borlotti beans', 240, '240 g'],
  ['coffee', '0100293545800', 'Ground coffee', 250, '250 g'],
  ['coffee', '0100248226000', 'Ground coffee', 500, '2 x 250 g'],

  // The price is for one bottle. The online shop sells at least six.
  ['still-water', '0100720663100', 'Still water', 1500, '1.5 l bottle (6 or more online)'],
  ['sparkling-water', '0100720664400', 'Sparkling water', 1500, '1.5 l bottle (6 or more online)'],
];
