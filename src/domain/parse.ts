import { isOnlyDescription, withoutDescription, type Matcher } from './match';
import type { ParsedLine, Unit } from './types';

type UnitWord = Unit | 'none';

const UNIT_WORDS = new Map<string, UnitWord>();
const unitWords = (unit: UnitWord, list: string) =>
  list.split(' ').forEach((w) => UNIT_WORDS.set(w, unit));

unitWords('g', 'g gr grs gram grams gramme grammes grammo grammi');
unitWords('kg', 'kg kgs kilo kilos kilogram kilograms chilo chili chilogrammo chilogrammi');
unitWords('etto', 'etto etti hg');
unitWords('oz', 'oz ounce ounces');
unitWords('lb', 'lb lbs pound pounds');
unitWords('ml', 'ml millilitre millilitres milliliter milliliters millilitro millilitri');
unitWords('cl', 'cl centilitre centilitres centilitro centilitri');
unitWords('dl', 'dl decilitro decilitri');
unitWords('l', 'l lt litre litres liter liters litro litri');
unitWords('pint', 'pint pints');
unitWords('tsp', 'tsp tsps teaspoon teaspoons cucchiaino cucchiaini');
unitWords('tbsp', 'tbsp tbsps tbs tablespoon tablespoons cucchiaio cucchiai');
unitWords('tin', 'tin tins can cans scatola scatole scatoletta scatolette barattolo barattoli lattina lattine');
unitWords('pack', 'pack packs packet packets pkt bag bags punnet punnets tub tubs carton cartons jar jars bottle bottles confezione confezioni pacco pacchi pacchetto pacchetti busta buste bustina bustine vasetto vasetti bottiglia bottiglie');
unitWords('clove', 'clove cloves spicchio spicchi');
unitWords('bulb', 'bulb bulbs testa teste');
unitWords('head', 'head heads cespo cespi');
unitWords('slice', 'slice slices rasher rashers fetta fette fettina fettine');
unitWords('stick', 'stick sticks stalk stalks rib ribs gambo gambi costa coste');
unitWords('bunch', 'bunch bunches mazzo mazzi mazzetto mazzetti');
unitWords('sprig', 'sprig sprigs rametto rametti');
unitWords('leaf', 'leaf leaves foglia foglie');
unitWords('cup', 'cup cups tazza tazze');
unitWords('glass', 'glass glasses bicchiere bicchieri');
unitWords('handful', 'handful handfuls manciata manciate');
unitWords('piece', 'piece pieces pezzo pezzi pz loaf loaves');
// Amounts too small or vague to measure: treated like "q.b."
unitWords('none', 'pinch pinches pizzico pizzichi drizzle filo splash dash goccio goccia knob noce spolverata sprinkle sprinkling grinding');

const MEASURED = new Set<UnitWord>(['g', 'kg', 'etto', 'oz', 'lb', 'ml', 'cl', 'dl', 'l', 'pint', 'tsp', 'tbsp']);
const CONTAINERS = new Set<UnitWord>(['tin', 'pack']);

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10,
};

const FRACTIONS: Record<string, string> = {
  '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
};

const NUM = String.raw`(?:\d+\s+\d\/\d+|\d+\/\d+|\d+(?:[.,]\d+)*)`;
const RANGE = String.raw`(${NUM})(?:\s*(?:-|to|or|a|o)\s*(${NUM}))?`;
const HALF_MORE = /^\s*(?:e\s+mezz[oa]|and\s+a\s+half)(?![\p{L}])/iu;
const TO_TASTE =
  /(?<![\p{L}])(?:q\.?\s?b\.?|quanto\s+basta|to\s+taste|a\s+piacere|a\s+gusto|as\s+needed)(?![\p{L}])/giu;
const SIZE_WORDS =
  /^\s*(?:(?:large|small|medium|big|heaped|level|rounded|scant|generous|good|fat|grandi|grande|piccol[oaie]|bel|bella|buon|buona|abbondant[ei])\s+)+/i;
const JOINER = /^\s*(?:(?:of|di|del|dello|della|dei|degli|delle)\s+|(?:d|dell)'\s*)/i;
const EACH = /(?:each|ciascun[oaie]?|cadaun[oa]|cad\.?|l'un[oa])/i;

function clean(text: string): string {
  return text
    .replace(/[½¼¾⅓⅔⅛⅜⅝⅞]/g, (c) => ` ${FRACTIONS[c]}`)
    .replace(/[’‘`´]/g, "'")
    .replace(/[\u00a0\u2009\u202f\t]/g, ' ')
    .replace(/×/g, 'x')
    .replace(/[\u2012-\u2015]/g, '-')
    .replace(/^\s*(?:[-•*·▪◦]|\[\s?\])\s*/, '')
    .trim();
}

/** Takes out numbers that describe the product: "farina 00", "5% fat". */
const dropProductNumbers = (s: string) =>
  s
    .replace(/\b\d+(?:[.,]\d+)?\s?%/g, ' ')
    .replace(/\b(?:tipo|type)\s*0{1,2}(?!\d)/gi, ' ')
    .replace(/\b(farina|flour)\s+0{1,2}(?![\d.,/])/gi, '$1')
    .replace(/\b00(?=\s+(?:flour|farina)\b)/gi, ' ');

/**
 * "1,5" and "1.5" are both one and a half. "1,500 g" and "1.500 g" are both
 * fifteen hundred, but "1,500 kg" is one and a half: nobody shops for tonnes.
 */
function toNumber(raw: string, unit: UnitWord | null): number {
  const mixed = raw.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = raw.match(/^(\d+)\/(\d+)$/);
  if (fraction) {
    const [top, bottom] = [Number(fraction[1]), Number(fraction[2])];
    // "500/600 g" is a range, not a fraction
    return top >= 10 ? Math.max(top, bottom) : top / bottom;
  }
  if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(raw) && (unit === 'g' || unit === 'ml')) {
    return Number(raw.replace(/[.,]/, ''));
  }
  if (/[.,].*[.,]/.test(raw)) return Number(raw.replace(/[.,](?=.*[.,])/g, '').replace(',', '.'));
  return Number(raw.replace(',', '.'));
}

interface Quantity {
  /** A range counts as its larger end, so there is enough. */
  value: (unit: UnitWord | null) => number;
  rest: string;
}

function readNumber(s: string): Quantity | null {
  const digits = s.match(new RegExp(String.raw`^\s*(?:about|circa|approx\.?|ca\.?)?\s*${RANGE}`, 'i'));
  if (digits) {
    const ends = [digits[1], digits[2]].filter((n): n is string => Boolean(n));
    return {
      value: (unit) => Math.max(...ends.map((n) => toNumber(n, unit))),
      rest: s.slice(digits[0].length),
    };
  }
  const dozen = s.match(/^\s*(?:(half\s+an?|(?:una\s+)?mezza)\s+|(?:an?|una)\s+)?(?:dozen|dozzina)\s+/i);
  if (dozen) return { value: () => (dozen[1] ? 6 : 12), rest: s.slice(dozen[0].length) };
  const half = s.match(/^\s*(?:(?:half|mezz[oa])\s+(?:an?\s+)?|(?:an?|one|una?)\s+(?:half|mezz[oa])\s+|mezz')/i);
  if (half) return { value: () => 0.5, rest: s.slice(half[0].length) };
  const word = s.match(/^\s*([a-z]+)(?:\s+|')/i);
  const value = word && NUMBER_WORDS[word[1]!.toLowerCase()];
  if (word && value) return { value: () => value, rest: s.slice(word[0].length) };
  return null;
}

function readUnit(s: string): { unit: UnitWord; word: string; rest: string } | null {
  const m = s.match(/^\s*([\p{L}]+)\.?(?![\p{L}'])/u);
  if (!m) return null;
  const word = m[1]!;
  const unit = UNIT_WORDS.get(word.toLowerCase());
  const rest = s.slice(m[0].length);
  if (!unit) return null;
  // "2 chili di patate" is kilos, "2 chili peppers" is not
  if (/^chili$/i.test(word) && !/^\s*(?:di\b|d'|e\s+mezzo)/i.test(rest)) return null;
  return { unit, word, rest };
}

function readUnitAfterSize(s: string) {
  const direct = readUnit(s);
  if (direct) return direct;
  const size = s.match(SIZE_WORDS);
  return size ? readUnit(s.slice(size[0].length)) : null;
}

/** Fruit whose juice is sold in cartons. */
const CARTONS: Record<string, string> = { orange: 'orange-juice', apple: 'apple-juice' };

interface Reading {
  amount: number | null;
  unit: UnitWord | null;
  name: string;
}

/** Reads "2 x 400 g tins chopped tomatoes" from the start of the text. */
function readAmountAndName(s: string, nameCameFirst = false): Reading | null {
  const number = readNumber(s);
  if (!number) {
    // "Pinch of salt", "Spicchio d'aglio": a unit with no number means one
    const unit = readUnitAfterSize(s);
    if (!unit || MEASURED.has(unit.unit) || !(JOINER.test(unit.rest) || SIZE_WORDS.test(s))) return null;
    return { amount: 1, unit: unit.unit, name: unit.rest.replace(JOINER, '') };
  }

  // "2 x 400 g tins", "2 400 g tins", "2 (400 g) tins"
  const packs = number.rest.match(
    new RegExp(String.raw`^\s*(x\s*)?\(?\s*(${NUM})\s*(\p{L}+)(?:\s*each)?\s*\)?`, 'iu'),
  );
  if (packs) {
    const unit = UNIT_WORDS.get(packs[3]!.toLowerCase());
    const after = number.rest.slice(packs[0].length);
    const container = readUnit(after);
    const isContainer = container !== null && CONTAINERS.has(container.unit);
    if (unit && MEASURED.has(unit) && (packs[1] || isContainer)) {
      return {
        amount: number.value(null) * toNumber(packs[2]!, unit),
        unit,
        name: (isContainer ? container.rest : after).replace(JOINER, ''),
      };
    }
  }

  const found = readUnitAfterSize(number.rest);
  let unit: UnitWord | null = found?.unit ?? null;
  let rest = found ? found.rest : number.rest;
  let amount = number.value(unit);

  const halfMore = rest.match(HALF_MORE);
  if (halfMore) {
    amount += 0.5;
    rest = rest.slice(halfMore[0].length);
  }

  // "2 tins (400 g each) chickpeas", "2 scatole da 400 g di ceci". Without a
  // container, a weight in brackets only counts when the text says "each".
  const stated = rest.match(
    new RegExp(String.raw`(?:\(\s*(?:about|circa|approx\.?)?\s*|\bda\s+)(${NUM})\s*(\p{L}+)\.?([^)]*)\)?`, 'iu'),
  );
  if (stated) {
    const size = UNIT_WORDS.get(stated[2]!.toLowerCase());
    const bracketed = stated[0].startsWith('(');
    const isContainer = unit !== null && CONTAINERS.has(unit);
    if (size && MEASURED.has(size) && (isContainer || !bracketed || EACH.test(stated[3]!))) {
      amount *= toNumber(stated[1]!, size);
      unit = size;
      const tail = bracketed ? '' : stated[3]!;
      rest = `${rest.slice(0, stated.index)} ${tail} ${rest.slice(stated.index! + stated[0].length)}`;
      rest = rest.replace(/^\s+/, '');
    }
  } else if (unit && MEASURED.has(unit)) {
    // "400 g tin of chickpeas": the tin adds nothing
    const container = readUnit(rest);
    if (container && CONTAINERS.has(container.unit)) rest = container.rest;
  }

  let name = rest.replace(JOINER, '');
  if (!mainPart(name) && found && !nameCameFirst) {
    // "3 cloves" with nothing after it is the spice, not a measure
    unit = null;
    name = number.rest;
  }
  return { amount, unit, name };
}

/** The part before a comma or bracket: "2 onions, finely chopped". */
function mainPart(name: string): string {
  const open = name.replace(/\([^)]*\)?/g, ' ');
  const main = open.split(/[,;:]|\s-\s|\s(?:such as|mixed with|like|tipo)\s/i).find((part) => part.trim()) ?? '';
  return main.replace(/\s+/g, ' ').replace(/^[\s.'-]+|[\s.'-]+$/g, '');
}

/** Finds an amount later in the text: "Spaghetti 400 g", "Succo di 1 limone". */
function readLaterAmount(s: string): Reading | null {
  const open = s.replace(/\([^)]*\)?/g, (b) => ' '.repeat(b.length));
  const digits = open.match(new RegExp(String.raw`[\s,:]${NUM}(?![\d%])`));
  const word = open.match(/\b(?:of|di)\s+(?=(?:half|mezz[oa]|one|two|three|una?|due|tre)\b)/i);
  const at = digits ? digits.index! + 1 : word ? word.index! + word[0].length : -1;
  if (at < 0) return null;
  const reading = readAmountAndName(s.slice(at), true);
  if (!reading) return null;
  return { ...reading, name: `${mainPart(s.slice(0, at))} ${mainPart(reading.name)}`.trim() };
}

export function parseLine(text: string, matcher: Matcher): ParsedLine {
  const source = dropProductNumbers(clean(text)).replace(TO_TASTE, ' ').trim();
  const reading: Reading = readAmountAndName(source) ??
    readLaterAmount(source) ?? { amount: null, unit: null, name: source };

  let { amount } = reading;
  let unit: UnitWord | null = reading.unit;
  let name = mainPart(reading.name) || clean(text);
  let match = matcher.match(name);

  // "2 garlic cloves", "10 basil leaves": the unit comes after the name
  if (!match.ingredient && (unit === null || unit === 'piece')) {
    const tail = name.match(/^(.+)\s+([\p{L}]+)$/u);
    const tailUnit = tail && UNIT_WORDS.get(tail[2]!.toLowerCase());
    if (tail && tailUnit && !MEASURED.has(tailUnit)) {
      const shorter = matcher.match(tail[1]!);
      if (shorter.ingredient) {
        match = shorter;
        unit = tailUnit;
        name = tail[1]!;
      }
    }
  }

  let ingredientId = match.ingredient?.id ?? null;
  // In English "pepper" is a vegetable when counted and a spice when not.
  if (
    ingredientId === 'bell-pepper' &&
    withoutDescription(name) === 'pepper' &&
    (amount === null || unit === 'none' || unit === 'tsp' || unit === 'tbsp')
  ) {
    ingredientId = 'black-pepper';
  }

  // Lemons are bought for their juice, but 200 ml of orange juice is a carton.
  // "Succo di 1 arancia" is the fruit again.
  const saysJuice = /\b(?:juice|succo)\b/i.test(name);
  const measured = unit !== null && MEASURED.has(unit);
  if (saysJuice && ingredientId) {
    const carton = CARTONS[ingredientId];
    const fruit = Object.keys(CARTONS).find((id) => CARTONS[id] === ingredientId);
    if (carton && (measured || amount === null)) ingredientId = carton;
    else if (fruit && amount !== null && !measured && unit !== 'pack') ingredientId = fruit;
    else if (measured && !fruit && !['lemon', 'lime', 'fruit-juice'].includes(ingredientId)) ingredientId = null;
  }

  if (unit === 'none' || amount === null || !Number.isFinite(amount) || amount <= 0) {
    amount = null;
    unit = null;
  }
  return {
    text: text.trim(),
    amount,
    unit: amount === null ? null : ((unit ?? 'piece') as Unit),
    name,
    ingredientId,
    suggestionId: ingredientId ? null : ((match.suggestion ?? match.ingredient)?.id ?? null),
  };
}

const HEADING =
  /^(?:ingredients?|ingredienti|method|procedimento|preparazione|(?:serves|per|dosi per|serve)\s+\d+(?:\s+\p{L}+)?)$/iu;

/** Reads "sale e pepe q.b." as two items, but leaves "macaroni and cheese" alone. */
function parseSourceLine(line: string, matcher: Matcher): ParsedLine[] {
  const parts = clean(line)
    .replace(TO_TASTE, ' ')
    .split(/(?<!\d),|,(?!\d)|\s+(?:and|e|ed)\s+(?!mezz|a\s+half)|\s*&\s*|\s*\+\s*/i)
    .map((p) => p.trim())
    .filter((p) => p && !isOnlyDescription(p));
  if (parts.length > 1 && !/[()]/.test(line)) {
    const items = parts.map((p) => parseLine(p, matcher));
    const allKnown = items.every((i) => i.ingredientId !== null);
    const measured = items.filter((i) => i.amount !== null).length;
    if (allKnown && (measured === 0 || measured === items.length)) return items;
  }
  return [parseLine(line, matcher)];
}

export function parseRecipeText(text: string, matcher: Matcher): ParsedLine[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !(line.endsWith(':') && !/\d/.test(line)) && !HEADING.test(line))
    .flatMap((line) => parseSourceLine(line, matcher));
}
