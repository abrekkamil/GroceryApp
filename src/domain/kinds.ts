import type { Ingredient } from './types';

/**
 * Things sold in several kinds at different prices. Each kind is an ingredient
 * of its own, with its own prices, and knows what it is a kind of.
 *
 * Every line is: id, the word on its button, Italian name, other names.
 */
type Kind = [id: string, short: string, it: string, names?: string, more?: Pick<Ingredient, 'count'>];

const each = (g: number) => ({ count: { unit: 'piece' as const, g } });

/** The first word is what follows the kind in English: "Gala" plus "apples". */
const KINDS: Record<string, [plural: string, ...Kind[]]> = {
  apple: [
    'apples',
    ['gala', 'Gala', 'Mele Gala', 'gala|royal gala|royal gala apple|mele royal gala'],
    ['pink-lady', 'Pink Lady', 'Mele Pink Lady', 'pink lady'],
    ['golden', 'Golden Delicious', 'Mele Golden', 'golden delicious|golden apple|mele golden delicious'],
    ['granny-smith', 'Granny Smith', 'Mele Granny Smith', 'granny smith'],
    ['braeburn', 'Braeburn', 'Mele Braeburn', 'braeburn'],
    ['fuji', 'Fuji', 'Mele Fuji', 'fuji'],
    ['jazz', 'Jazz', 'Mele Jazz'],
    ['cox', 'Cox', 'Mele Cox', 'cox orange pippin'],
    ['bramley', 'Bramley', 'Mele Bramley', 'bramley|cooking apple|bramley cooking apple', each(200)],
    ['red-delicious', 'Red Delicious', 'Mele Stark', 'red delicious|mele red delicious|mele stark delicious'],
    ['renetta', 'Renette', 'Mele Renette', 'renetta|renette|mela renetta'],
  ],
  pear: [
    'pears',
    ['conference', 'Conference', 'Pere Conference'],
    ['williams', 'Williams', 'Pere Williams'],
    ['abate', 'Abate', 'Pere Abate', 'abate fetel|pere abate fetel'],
    ['comice', 'Comice', 'Pere Decana'],
    ['kaiser', 'Kaiser', 'Pere Kaiser'],
  ],
  orange: [
    'oranges',
    ['navel', 'Navel', 'Arance Navel'],
    ['blood', 'Blood', 'Arance rosse', 'arance tarocco|tarocco'],
    ['juicing', 'Juicing', 'Arance da spremuta', 'arance da spremere'],
  ],
  grapes: [
    'grapes',
    ['red', 'Red', 'Uva rossa'],
    ['green', 'Green', 'Uva bianca', 'white grapes'],
    ['black', 'Black', 'Uva nera'],
  ],
  melon: [
    'melon',
    ['cantaloupe', 'Cantaloupe', 'Melone retato', 'cantaloupe|cantalupo|melone cantalupo'],
    ['galia', 'Galia', 'Melone Galia'],
    ['honeydew', 'Honeydew', 'Melone giallo', 'honeydew'],
  ],
  potato: [
    'potatoes',
    ['new', 'New', 'Patate novelle', 'baby potatoes|baby new potatoes', each(40)],
    ['baking', 'Baking', 'Patate da forno', 'jacket potatoes', each(300)],
    ['maris-piper', 'Maris Piper', 'Patate Maris Piper', 'maris piper'],
    ['king-edward', 'King Edward', 'Patate King Edward', 'king edward'],
    ['white', 'White', 'Patate a pasta bianca', 'patate bianche'],
    ['yellow', 'Yellow', 'Patate a pasta gialla', 'patate gialle'],
    ['red', 'Red', 'Patate rosse'],
  ],
  tomato: [
    'tomatoes',
    ['vine', 'Vine', 'Pomodori a grappolo', 'tomatoes on the vine|pomodori ramati'],
    ['salad', 'Salad', 'Pomodori da insalata', 'pomodori insalatari'],
    ['beef', 'Beef', 'Pomodori cuore di bue', 'beefsteak tomatoes|cuore di bue', each(200)],
  ],
  'bell-pepper': [
    'peppers',
    ['red', 'Red', 'Peperoni rossi', 'red bell pepper|peperone rosso'],
    ['green', 'Green', 'Peperoni verdi', 'green bell pepper|peperone verde'],
    ['yellow', 'Yellow', 'Peperoni gialli', 'yellow bell pepper|peperone giallo'],
    ['orange', 'Orange', 'Peperoni arancioni', 'peperone arancione'],
    ['mixed', 'Mixed', 'Peperoni misti'],
  ],
  mushroom: [
    'mushrooms',
    ['chestnut', 'Chestnut', 'Funghi cremini', 'cremini|cremini mushrooms'],
    ['button', 'Button', 'Funghi champignon', 'champignon|white mushrooms'],
    ['portobello', 'Portobello', 'Funghi Portobello', 'portobello', each(80)],
    ['porcini', 'Porcini', 'Funghi porcini freschi', 'fresh porcini'],
  ],
  lettuce: [
    'lettuce',
    ['romaine', 'Romaine', 'Lattuga romana', 'cos lettuce'],
    ['little-gem', 'Little Gem', 'Lattughino', '', each(130)],
    ['iceberg', 'Iceberg', 'Lattuga iceberg', 'insalata iceberg'],
  ],
};

export function kindsFor(plain: Ingredient[]): Ingredient[] {
  return plain.flatMap((base) => {
    const [plural, ...kinds] = KINDS[base.id] ?? [''];
    return kinds.map(
      ([id, short, it, names, more]): Ingredient => ({
        ...base,
        ...more,
        id: `${base.id}-${id}`,
        kindOf: base.id,
        short,
        en: `${short} ${plural}`,
        it,
        names: names ? names.split('|') : [],
      }),
    );
  });
}
