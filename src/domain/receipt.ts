import { nameKey, rawWords, type Matcher } from './match';
import { STORES, storeById } from './stores';
import type { Country, Ingredient, Unit } from './types';
import { convert } from './units';
import { addDays } from './week';

/** One line of a receipt. */
export interface ReceiptRow {
  text: string;
  /** Other readings of the price at the end of the line. */
  again?: string[];
}

export interface ReceiptItem {
  /** The row it came from, for showing that strip of the photo. */
  row: number;
  text: string;
  /** What the line cost before any discount. Null when it could not be read. */
  pence: number | null;
  /** Taken off this item, as a positive amount. */
  discount: number;
  /** The discount needs the shop's card. */
  card: boolean;
  count: number;
  weight: { grams: number; perKg: number } | null;
  pack: { amount: number; unit: Unit } | null;
  /** The price was not read clearly, so the user has to check it. */
  doubt: boolean;
  /** What the price may be, when it was read in more than one way. */
  options: number[];
}

export interface Receipt {
  storeId: string | null;
  /** The shop's name, or empty when it is not known. */
  shop: string;
  country: Country | null;
  date: string | null;
  total: number | null;
  /** Taken off the whole shop, not off one item. */
  discount: number;
  items: ReceiptItem[];
}

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();
const without = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Prices

interface Money {
  pence: number;
  sure: boolean;
  negative: boolean;
  /** Where it starts in the line. */
  at: number;
}

const TAX = String.raw`(?:\s*(?:[*#]|[A-Z]{1,2}\*?|\d{1,2}\s?%))?`;
const CLEAR = new RegExp(String.raw`(-\s?)?[£€]?\s?(-\s?)?(?<![\d.,])(\d{1,4})[.,]\s?(\d{2})(?!\d)\s?(-)?\s?(?:€|EUR)?${TAX}\s*$`);
/** A gap, a slash or nothing where the comma should be. Only counts in the price column. */
const UNCLEAR = new RegExp(String.raw`(?:\s{2,}|^\s*)(-\s?)?[£€]?\s?(-\s?)?(\d{1,3})(?:\s?[/:;'\s]\s?)?(\d{2})\s?(-)?\s?€?${TAX}\s*$`);

function moneyAtEnd(line: string): Money | null {
  for (const [pattern, sure] of [[CLEAR, true], [UNCLEAR, false]] as const) {
    const m = pattern.exec(line);
    if (m) {
      const pence = Number(m[3]) * 100 + Number(m[4]);
      return { pence, sure, negative: Boolean(m[1] || m[2] || m[5]), at: m.index };
    }
  }
  return null;
}

/** Something was printed in the price column, but it is not a number. */
const BROKEN = /^(.*\S)\s{3,}\S{1,8}(?:\s[A-Z*#])?\s*$/;

interface Reading {
  money: Money | null;
  options: number[];
}

function readMoney({ text, again = [] }: ReceiptRow): Reading {
  const money = moneyAtEnd(text);
  const others = again.map((a) => moneyAtEnd(`   ${a}`)).filter((m): m is Money => m !== null);
  const options = [...new Set([money, ...others].flatMap((m) => (m ? [m.pence] : [])))];
  if (!money) return { money: null, options };
  // Two readings that agree are as good as a clear one.
  const agreed = others.some((o) => o.sure && o.pence === money.pence);
  return { money: { ...money, sure: options.length === 1 && (money.sure || agreed) }, options };
}

// Words

function near(word: string, target: string): boolean {
  if (Math.abs(word.length - target.length) > 1) return false;
  let row = Array.from({ length: target.length + 1 }, (_, n) => n);
  for (let i = 1; i <= word.length; i++) {
    const next = [i];
    for (let j = 1; j <= target.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (word[i - 1] === target[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[target.length]! <= 1;
}

const SUBTOTAL = /^sub/;
const SAVED = /sconto|sconti|saving|risparm|discount|buono|coupon|offerta|promo|multi\s?buy|meal deal|price cut|reduced|\bcc\b|clubcard|nectar|more card/;
const CARD = /soci\b|carta|fidelity|\bcc\b|clubcard|more card|nectar/;
const PAID = /pagamento|importo|pagato|bancomat|\bcard\b|\bvisa\b|mastercard|maestro|debit|credit|contactless/;
const NOT_AN_ITEM = /descrizione|prezzo|p\.?\s?iva|\biva\b|\bvat\b|documento|vendita o|\btel\b|telefono|www\.|cassa\b|cassiere|operatore|\bpunti\b|contant|\bcash\b|\bresto\b|\bchange\b|arrotond|\bn\.?ro\b|items?\s*(?:sold|purchased)|articoli/;

/** The first real word. Creases and edges are read as one or two characters. */
const firstWord = (line: string) => rawWords(line).find((w) => w.length > 2) ?? '';

function isTotal(line: string): boolean {
  const first = firstWord(line);
  if (SUBTOTAL.test(first) || SAVED.test(line)) return false;
  if (/\b(?:euro|compless\w*)\b/.test(line) && /^.{1,3}ale$/.test(first)) return true;
  return near(first, 'totale') || near(first, 'total') || /^(?:balance due|amount due|to pay)/.test(line);
}

// Amounts under or over an item: "0,826 kg x 1,50" and "2 x 1,59"

const PRICE = String.raw`[£€]?\s?(\d{1,3}[.,]\d{2})(?!\d)`;
const WEIGHT = new RegExp(String.raw`(\d{1,2}[.,]\d{2,3})\s?kg\.?\s*(?:net\s*)?[x@a×]?\s*${PRICE}|kg\.?\s?(\d{1,2}[.,]\d{2,3})\s*[x@×]\s*${PRICE}`, 'i');
const COUNT = new RegExp(String.raw`(?:^|\s)(?:n\.?\s?)?(\d{1,2})\s?(?:pz\.?\s*)?[x@×è]\s*${PRICE}`, 'i');

const number = (text: string) => Number(text.replace(',', '.'));
const pennies = (text: string) => Math.round(number(text) * 100);

interface Amount {
  count: number;
  weight: ReceiptItem['weight'];
  value: number;
  at: number;
}

function amountIn(line: string): Amount | null {
  const w = WEIGHT.exec(line);
  if (w) {
    const kg = number((w[1] ?? w[3])!);
    const perKg = pennies((w[2] ?? w[4])!);
    return { count: 1, weight: { grams: Math.round(kg * 1000), perKg }, value: Math.round(kg * perKg), at: w.index };
  }
  const c = COUNT.exec(line);
  if (!c) return null;
  const count = Number(c[1]);
  return count > 0 ? { count, weight: null, value: count * pennies(c[2]!), at: c.index } : null;
}

// Pack sizes in a name: "500G", "KG.1", "6X1,5L", "X6"

const SIZE_UNIT = String.raw`(kg|gr|g|ml|cl|lt|l|pz)`;
const NUM = String.raw`(\d{1,4}(?:[.,]\d{1,3})?)`;
const SIZES: [RegExp, (m: RegExpExecArray) => [amount: number, unit: string]][] = [
  [new RegExp(String.raw`\b(\d{1,2})\s?x\s?${NUM}\s?${SIZE_UNIT}\b`, 'i'), (m) => [Number(m[1]) * number(m[2]!), m[3]!]],
  [new RegExp(String.raw`\b${SIZE_UNIT}\.?\s?${NUM}\s?x\s?(\d{1,2})\b`, 'i'), (m) => [number(m[2]!) * Number(m[3]), m[1]!]],
  [new RegExp(String.raw`\b${NUM}\s?${SIZE_UNIT}\b`, 'i'), (m) => [number(m[1]!), m[2]!]],
  [new RegExp(String.raw`\b${SIZE_UNIT}\.?\s?${NUM}\b`, 'i'), (m) => [number(m[2]!), m[1]!]],
  [/\bx\s?(\d{1,2})\b/i, (m) => [Number(m[1]), 'pz']],
];
const UNITS: Record<string, Unit> = { gr: 'g', lt: 'l', pz: 'piece' };

function sizeIn(name: string): { pack: ReceiptItem['pack']; rest: string } {
  for (const [pattern, get] of SIZES) {
    const m = pattern.exec(name);
    if (!m) continue;
    const [amount, unit] = get(m);
    if (!(amount > 0)) continue;
    const lower = unit.toLowerCase();
    return {
      pack: { amount: Number(amount.toFixed(3)), unit: UNITS[lower] ?? (lower as Unit) },
      rest: tidy(`${name.slice(0, m.index)} ${name.slice(m.index + m[0].length)}`),
    };
  }
  return { pack: null, rest: name };
}

// The shop and the day

/** Shops that are only recorded as spending. */
const OTHER_SHOPS: [RegExp, name: string, Country][] = [
  [/sainsbury/, "Sainsbury's", 'UK'],
  [/waitrose/, 'Waitrose', 'UK'],
  [/\bco-op\b/, 'Co-op', 'UK'],
  [/marks (?:&|and) spencer/, 'M&S', 'UK'],
];

function shopIn(lines: string[]): Pick<Receipt, 'storeId' | 'shop' | 'country'> {
  const top = lines.map(without);
  // The company is often printed below a logo that says less.
  const exact = STORES.find((s) => s.receipt?.test(top.join(' ').replace(/\s+/g, ' ')));
  if (exact) return { storeId: exact.id, shop: exact.name, country: exact.country };
  for (const line of top) {
    for (const [pattern, shop, country] of OTHER_SHOPS) if (pattern.test(line)) return { storeId: null, shop, country };
    const store = STORES.find((s) => new RegExp(String.raw`(?:\b|uni)${s.id}\b`).test(line));
    if (store) return { storeId: store.id, shop: store.name, country: store.country };
  }
  return { storeId: null, shop: '', country: null };
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');

function dayIn(lines: string[], today: string): string | null {
  for (const line of lines) {
    const m = /(?<!\d)(\d{1,2})[-/. ](\d{1,2}|[a-z]{3})[-/. ](20\d{2}|\d{2})(?!\d)/i.exec(line);
    if (!m) continue;
    const month = Number(m[2]) || MONTHS.indexOf(m[2]!.toLowerCase()) + 1;
    const day = Number(m[1]);
    const date = `${m[3]!.length === 2 ? `20${m[3]}` : m[3]}-${pad(month)}-${pad(day)}`;
    const real = month >= 1 && month <= 12 && day >= 1 && addDays(`${date.slice(0, 8)}01`, day - 1) === date;
    if (real && date <= today && date > addDays(today, -400)) return date;
  }
  return null;
}

// The whole receipt

const cleanName = (text: string) =>
  tidy(text.replace(/\s+\d{1,2}(?:[.,]\d{1,2})?\s?[%°]\s*$/, '').replace(/[£€]\s*$/, ''));
const hasWord = (text: string) => /\p{L}{2}/u.test(text);
const paidFor = (i: ReceiptItem) => (i.pence ?? 0) - i.discount;

export function parseReceipt(rows: ReceiptRow[], today: string): Receipt {
  const items: ReceiptItem[] = [];
  const totals: number[] = [];
  let printedTotal: Reading | null = null;
  let extra = 0;
  let ended = false;
  let firstItem = rows.length;
  /** A name still waiting for its price. */
  let name: { text: string; row: number } | null = null;
  /** An amount that belongs to the next item. */
  let waiting: Amount | null = null;
  let totalNext = false;

  const add = (row: number, text: string, { money, options }: Reading, amount: Amount | null) => {
    const item: ReceiptItem = {
      row,
      text,
      pence: money?.pence ?? null,
      discount: 0,
      card: false,
      count: 1,
      weight: null,
      pack: sizeIn(text).pack,
      doubt: !money?.sure,
      options,
    };
    items.push(item);
    firstItem = Math.min(firstItem, row);
    if (amount) attach(item, amount);
  };
  const fits = (item: ReceiptItem, amount: Amount) => item.pence !== null && Math.abs(item.pence - amount.value) <= 1;
  const attach = (item: ReceiptItem, amount: Amount) => {
    item.count = amount.count;
    item.weight = amount.weight;
    if (fits(item, amount)) item.doubt = false;
    else {
      // The amount was printed too, so its result is one of the possible readings.
      item.options = [...new Set([...item.options, amount.value])];
      item.pence ??= amount.value;
      item.doubt = true;
    }
  };

  rows.forEach((source, row) => {
    const { text } = source;
    const line = without(tidy(text));
    if (!line) return;
    const reading = readMoney(source);
    const { money } = reading;
    const before = money ? cleanName(text.slice(0, money.at)) : '';

    if (totalNext && money && !hasWord(before)) {
      totalNext = false;
      printedTotal = reading;
      totals.push(...reading.options);
      return;
    }
    totalNext = false;
    if (isTotal(line)) {
      ended = true;
      if (money) {
        printedTotal ??= reading;
        totals.push(...reading.options);
      } else totalNext = printedTotal === null;
      return;
    }
    if (SUBTOTAL.test(firstWord(line))) {
      ended = true;
      return;
    }
    if (ended) {
      if (money && SAVED.test(line)) extra += money.pence;
      else if (money && PAID.test(line)) totals.push(...reading.options);
      return;
    }

    const amount = amountIn(text);
    const last = items.at(-1);
    if (amount) {
      // "4 @ 0.47   1.88" has its own price at the end. "2 x 1,59" does not.
      const rest = money && money.at > amount.at + 3 && !/^[^a-z]*[x@×è]\s*[£€]?\s*$/i.test(text.slice(amount.at, money.at)) ? money : null;
      const own = rest && /\d[.,]\d{2}\D+\d/.test(text.slice(amount.at)) ? reading : null;
      const itsName = cleanName(text.slice(0, amount.at));
      if (hasWord(itsName) && own) add(row, itsName, own, amount);
      else if (own && name) add(name.row, name.text, own, amount);
      else if (last && last.count === 1 && !last.weight && fits(last, amount)) attach(last, amount);
      else waiting = amount;
      name = null;
      return;
    }
    if (money && (money.negative || SAVED.test(line))) {
      if (last) {
        last.discount += money.pence;
        last.card ||= CARD.test(line);
        if (!money.sure) last.doubt = true;
      }
      return;
    }
    if (NOT_AN_ITEM.test(line)) return;

    const broken = money ? null : BROKEN.exec(text);
    // Before the first item, only a line with a tax rate can be one.
    const label = money ? before : broken && (items.length > 0 || /\d\s?%/.test(text)) ? cleanName(broken[1]!) : '';
    if (hasWord(label) && (money || broken)) {
      // An amount that does not fit this item belonged to the one before.
      if (waiting && last && last.doubt && !(money && Math.abs(money.pence - waiting.value) <= 1)) {
        attach(last, waiting);
        last.doubt = last.pence !== waiting.value;
        waiting = null;
      }
      add(row, label, reading, waiting);
      waiting = null;
      name = null;
    } else if (money && name) {
      add(name.row, name.text, reading, waiting);
      waiting = null;
      name = null;
    } else if (!money && hasWord(line)) {
      name = { text: cleanName(text), row };
    }
  });
  const lastItem = items.at(-1);
  if (waiting && lastItem?.doubt) {
    attach(lastItem, waiting);
    lastItem.doubt = lastItem.pence !== (waiting as Amount).value;
  }

  const total = settle(items, (printedTotal as Reading | null)?.options ?? [], totals, extra);
  const shop = shopIn(rows.slice(0, Math.max(firstItem, 1)).map((r) => r.text));
  const all = rows.map((r) => r.text);
  const symbol = all.some((t) => t.includes('£')) ? 'UK' : all.some((t) => /€|totale/i.test(t)) ? 'IT' : null;
  return {
    ...shop,
    country: shop.country ?? symbol,
    date: dayIn(all, today),
    total: total.pence,
    discount: total.discount,
    items,
  };
}

/** Too many doubtful prices to try every combination. */
const MOST_COMBINATIONS = 5000;

/**
 * Uses the total to decide between different readings of the same price. Only
 * numbers that were read are tried, and only one combination may fit.
 */
function settle(
  items: ReceiptItem[],
  printed: number[],
  everyTotal: number[],
  extra: number,
): { pence: number | null; discount: number } {
  const aims = [...new Set(everyTotal)];
  const open = items.filter((i) => i.doubt && i.options.length > 0);
  const combinations = open.reduce((n, i) => n * i.options.length, 1);
  const lost = items.some((i) => i.pence === null);

  if (!lost && items.length > 0 && combinations <= MOST_COMBINATIONS) {
    const fixed = items.filter((i) => !open.includes(i)).reduce((sum, i) => sum + paidFor(i), 0);
    const found: { choice: number[]; total: number; discount: number }[] = [];
    for (let n = 0; n < combinations; n++) {
      let rest = n;
      const choice = open.map((i) => {
        const option = i.options[rest % i.options.length]!;
        rest = Math.floor(rest / i.options.length);
        return option;
      });
      const sum = fixed + choice.reduce((s, pence, k) => s + pence - open[k]!.discount, 0);
      if (aims.includes(sum)) found.push({ choice, total: sum, discount: 0 });
      else if (extra > 0 && aims.includes(sum - extra)) found.push({ choice, total: sum - extra, discount: extra });
    }
    if (found.length === 1) {
      const { choice, total, discount } = found[0]!;
      open.forEach((item, k) => {
        item.pence = choice[k]!;
        item.doubt = false;
      });
      return { pence: total, discount };
    }
  }
  return { pence: printed[0] ?? null, discount: 0 };
}

/** How much the total is more than the items found. Zero means everything was read. */
export function difference(r: Pick<Receipt, 'total' | 'discount'> & { items: Pick<ReceiptItem, 'pence' | 'discount'>[] }): number | null {
  if (r.total === null) return null;
  return r.total - r.items.reduce((sum, i) => sum + (i.pence ?? 0) - i.discount, 0) + r.discount;
}

// Which product it is

const OWN_BRANDS = new Set([...STORES.map((s) => s.id), 'unicoop']);
/** Words on receipts that say nothing about the product. */
const EXTRA_WORDS = new Set(['loose', 'sfuso', 'sfusa', 'sfusi', 'sfuse', 'conf', 'pz', 'cat', 'vasc', 'vaschetta']);
/** Tills shorten words. Used for suggestions only, never as certain. */
const SHORT: Record<string, string> = {
  pom: 'pomodori', pomod: 'pomodori', cil: 'ciliegini', mozz: 'mozzarella', parm: 'parmigiano', regg: 'reggiano',
  prosc: 'prosciutto', int: 'intero', scr: 'scremato', parz: 'parzialmente', surg: 'surgelati', spag: 'spaghetti',
  cip: 'cipolle', pat: 'patate', ins: 'insalata', yog: 'yogurt', form: 'formaggio', mac: 'macinato', bov: 'bovino',
  suin: 'suino', pol: 'pollo', evo: 'extravergine', nat: 'naturale', frizz: 'frizzante', acq: 'acqua', det: 'detersivo',
  zucch: 'zucchine', melanz: 'melanzane', pep: 'peperoni', cong: 'surgelati', bisc: 'biscotti',
  skmd: 'skimmed', mlk: 'milk', chkn: 'chicken', brst: 'breast', tom: 'tomatoes', toms: 'tomatoes', chpd: 'chopped',
  pots: 'potatoes', brd: 'bread', wht: 'white', ched: 'cheddar', btr: 'butter', wmeal: 'wholemeal',
};

/** What a receipt calls a product, without its size, so 400 g and 700 g are one name. */
export const learnedKey = (text: string): string => nameKey(sizeIn(text).rest);

export function nameOnReceipt(
  text: string,
  matcher: Matcher,
  /** Names the user has explained before, by `learnedKey`. */
  learned: Map<string, string>,
): { ingredientId: string | null; suggestionId: string | null; ownBrand: boolean } {
  const { rest } = sizeIn(text);
  const words = rawWords(rest).filter((w) => !EXTRA_WORDS.has(w));
  const own = words.some((w) => OWN_BRANDS.has(w));
  const plain = words.filter((w) => !OWN_BRANDS.has(w));

  const exact = matcher.match(plain.join(' '));
  const known = learned.get(learnedKey(text));
  const ownBrand = own || exact.ingredient !== null;
  if (known) return { ingredientId: known, suggestionId: null, ownBrand };
  if (exact.ingredient) return { ingredientId: exact.ingredient.id, suggestionId: null, ownBrand };

  const written = matcher.match(plain.map((w) => SHORT[w] ?? w).join(' '));
  return { ingredientId: null, suggestionId: (written.ingredient ?? written.suggestion)?.id ?? null, ownBrand };
}

// What to save as a price

export interface ReceiptPrice {
  packSize: number | null;
  packUnit: Unit;
  loose: boolean;
  normal: number;
  reduced: { pence: number; type: 'offer' | 'loyalty' } | null;
}

/** The shelf prices behind a line, or null when there is none to trust. */
export function pricesOn(item: ReceiptItem, ingredient: Ingredient): ReceiptPrice | null {
  const { pence, count, weight, pack, discount, card } = item;
  if (weight && ingredient.base !== 'ml') {
    return { packSize: null, packUnit: 'g', loose: true, normal: weight.perKg, reduced: null };
  }
  if (pence === null || pence <= 0 || pence % count !== 0) return null;
  const size = pack && convert(pack.amount, pack.unit, ingredient);
  // One for less is an offer. Two for less may need both, so only the normal price is kept.
  const less = count === 1 && discount > 0 && discount < pence ? pence - discount : null;
  return {
    packSize: size && size.unit === ingredient.base ? size.amount : null,
    packUnit: ingredient.base,
    loose: false,
    normal: pence / count,
    reduced: less === null ? null : { pence: less, type: card ? 'loyalty' : 'offer' },
  };
}

export const shopName = (storeId: string | null, typed: string): string =>
  storeById.get(storeId ?? '')?.name ?? typed.trim();

/** Two photos of one long receipt, without repeating the lines that are in both. */
export function joinRows<T extends ReceiptRow>(first: T[], second: T[]): T[] {
  const letters = (r: ReceiptRow) => without(r.text).replace(/[^a-z0-9]/g, '');
  const [a, b] = [first.map(letters), second.map(letters)];
  const alike = (x: string, y: string) => {
    const [short, long] = x.length < y.length ? [x, y] : [y, x];
    if (short.length < 4) return x === y;
    let same = 0;
    for (let i = 0; i < short.length; i++) if (short[i] === long[i]) same++;
    return same / long.length >= 0.75;
  };
  for (let shared = Math.min(a.length, b.length); shared > 0; shared--) {
    const start = a.length - shared;
    if (b.slice(0, shared).every((line, n) => alike(a[start + n]!, line))) return [...first, ...second.slice(shared)];
  }
  return [...first, ...second];
}
