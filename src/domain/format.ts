import type { ListLine } from './combine';
import type { Rate } from './pricing';
import type { Country, Unit } from './types';

const LABELS: Partial<Record<Unit, [string, string]>> = {
  tin: ['tin', 'tins'],
  pack: ['pack', 'packs'],
  clove: ['clove', 'cloves'],
  bulb: ['bulb', 'bulbs'],
  head: ['head', 'heads'],
  slice: ['slice', 'slices'],
  stick: ['stick', 'sticks'],
  bunch: ['bunch', 'bunches'],
  sprig: ['sprig', 'sprigs'],
  leaf: ['leaf', 'leaves'],
  cup: ['cup', 'cups'],
  glass: ['glass', 'glasses'],
  handful: ['handful', 'handfuls'],
};

/** You can buy half a kilo but not half an egg. */
const CAN_SPLIT = new Set<Unit>(['g', 'ml', 'cup', 'glass', 'handful']);

const EPS = 1e-6;
const upTo = (n: number, step: number) => Math.ceil((n - EPS) / step) * step;
const plain = (n: number, decimals = 2) => String(Number(n.toFixed(decimals)));

/** An amount in a base unit or in the recipe's own unit, rounded up for shopping. */
export function formatQuantity(amount: number, unit: Unit): string {
  if (unit === 'g' || unit === 'ml') {
    const [small, big] = unit === 'g' ? ['g', 'kg'] : ['ml', 'l'];
    if (amount >= 1000 - EPS) return `${plain(upTo(amount, 10) / 1000)} ${big}`;
    return `${amount < 10 ? plain(upTo(amount, 0.5), 1) : plain(upTo(amount, 1), 0)} ${small}`;
  }
  const value = CAN_SPLIT.has(unit) ? amount : upTo(amount, 1);
  const label = LABELS[unit];
  return label ? `${plain(value)} ${value > 1 ? label[1] : label[0]}` : plain(value);
}

/** The recipe's own wording, for showing how a line was understood. */
export function formatAsWritten(amount: number, unit: Unit): string {
  const label = LABELS[unit];
  if (label) return `${plain(amount)} ${amount > 1 ? label[1] : label[0]}`;
  if (unit === 'piece') return plain(amount);
  const names: Partial<Record<Unit, string>> = { etto: amount === 1 ? 'etto' : 'etti' };
  return `${plain(amount)} ${names[unit] ?? unit}`;
}

const FRACTIONS: [number, string][] = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];

/** A recipe's own amount for another number of people, such as "½" or "1½ tbsp". */
export function formatPortion(amount: number, unit: Unit): string {
  if (unit === 'g' || unit === 'ml') return formatQuantity(amount, unit);
  const whole = Math.floor(amount + 0.02);
  const part = FRACTIONS.find(([size]) => Math.abs(amount - whole - size) < 0.02);
  const written = formatAsWritten(amount, unit);
  return part ? written.replace(/^[\d.]+/, `${whole || ''}${part[1]}`) : written;
}

/** The amount on a shopping list line. Empty when no recipe gives one. */
export function formatAmount(line: Pick<ListLine, 'amount' | 'unit' | 'count'>): string {
  if (line.amount === null || line.unit === null) return '';
  const total = formatQuantity(line.amount, line.unit);
  if (!line.count) return total;
  const pieces = formatQuantity(line.count.value, line.count.unit);
  return `${line.count.exact ? '' : 'about '}${pieces} (${total})`;
}

export const currency = (country: Country): string => (country === 'IT' ? '€' : '£');

export const formatMoney = (pence: number, country: Country): string =>
  `${currency(country)}${(pence / 100).toFixed(2)}`;

/** "£0.95 per kg", or "£0.19 each". */
export const formatRate = ({ pence, unit }: Rate, country: Country): string =>
  `${formatMoney(pence, country)} ${unit === 'piece' ? 'each' : `per ${unit}`}`;

/** Reads a typed price such as "1.95" or "1,95". Null when it is not a price. */
export function readPrice(text: string): number | null {
  const m = text.replace(/[£€\s]/g, '').match(/^(\d{1,4})(?:[.,](\d{1,2}))?$/);
  if (!m) return null;
  const pence = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return pence > 0 ? pence : null;
}
