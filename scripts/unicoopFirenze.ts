import type { FoundFile, FoundPrice } from '../src/domain/found.ts';
import type { ShopProduct } from '../src/domain/unicoopFirenzeProducts.ts';

/** How the visitor names itself to the shop. */
export const AGENT = 'weekly-price-check';

export interface Answer {
  status: number;
  text: string;
}

type Kind = 'g' | 'ml' | 'piece';
const SIZES: Record<string, [Kind, number]> = {
  g: ['g', 1], gr: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], cl: ['ml', 10], l: ['ml', 1000], lt: ['ml', 1000], pz: ['piece', 1],
};
const PER: Record<string, [Kind, number]> = { KG: ['g', 1000], LT: ['ml', 1000], PZ: ['piece', 1] };

const MONEY = String.raw`€ ?(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})`;
const cents = (text: string) => Math.round(Number(text.replaceAll('.', '').replace(',', '.')) * 100);

export function kindOf([, , , size, pack = '']: ShopProduct): Kind {
  if (size === 'loose' || /\d k?g\b/.test(pack)) return 'g';
  return /\d m?l\b/.test(pack) ? 'ml' : 'piece';
}

/**
 * The price on a product's page. It is only taken when everything on the page fits:
 * the product's number, the size of the pack, and the price against the price of a kilo.
 */
export function readPage(html: string, product: ShopProduct, today: string): { price: FoundPrice } | { problem: 'changed' | 'unreadable' } {
  const [, code, , size, , more] = product;
  const unreadable = { problem: 'unreadable' } as const;

  const page = html.replace(/<!--[\s\S]*?-->|<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ');
  const start = page.indexOf('cc-pdp__main__info');
  const end = page.indexOf('cc-pdp__ctaSection', start);
  if (start < 0 || end < 0) return unreadable;
  const block = page.slice(start, end);
  const inside = (name: string) => new RegExp(`class="${name}">([^<]*)<`).exec(block)?.[1]?.trim() ?? '';
  if (inside('product-id') !== code) return unreadable;

  const text = `${block.split('cc-pdp__priceSection')[1] ?? ''}`
    .replace(/^[^>]*>|<[^>]*$/g, '')
    .replace(/<[^>]*>|&nbsp;/g, ' ')
    .replaceAll('&euro;', '€')
    .replace(/\s+/g, ' ')
    .trim();
  const old = new RegExp(`Prezzo precedente:? ${MONEY}`).exec(text);
  // Anything else that is said about the price, such as one for members, is not understood, so nothing is taken.
  const now = new RegExp(`^((?:${MONEY} )+)${MONEY} ?/ ?(KG|LT|PZ)$`).exec(text.replace(old?.[0] ?? '', '').replace(/\s+/g, ' ').trim());
  const shown = /^(\d+(?:[.,]\d+)?) ?([a-z]+)$/i.exec(inside('cc-pdp__head__unitQty'));
  const unit = SIZES[shown?.[2]?.toLowerCase() ?? ''];
  if (!now || !shown || !unit) return unreadable;

  const said = [...now[1]!.matchAll(new RegExp(MONEY, 'g'))].map((m) => cents(m[1]!));
  const price = said[0]!;
  const rate = cents(now[3]!);
  const [perKind, perSize] = PER[now[4]!]!;
  const amount = Number(shown[1]!.replace(',', '.')) * unit[1];
  const before = old ? cents(old[1]!) : null;
  // Both prices are rounded to a cent.
  const fits = Math.abs(price - (rate * amount) / perSize) <= 0.5 + (0.5 * amount) / perSize + 1e-6;
  if (price <= 0 || said.some((p) => p !== price) || perKind !== unit[0] || !fits) return unreadable;
  if (before !== null && before <= price) return unreadable;

  // A box of eggs is one piece on the page, and its name says how many are in it.
  const count = unit[0] === 'piece' ? Number(/(\d+) ?pz\b/i.exec(inside('cc-pdp__name'))?.[1] ?? 0) : amount;
  if (unit[0] !== kindOf(product) || (size !== 'loose' && count !== (more?.shown ?? size))) return { problem: 'changed' };

  if (size !== 'loose') return { price: before ? { seen: today, normal: before, offer: price } : { seen: today, normal: price } };
  return {
    price: before
      ? { seen: today, normal: Math.round((before * perSize) / amount), offer: rate }
      : { seen: today, normal: rate },
  };
}

/** What robots.txt lets this visitor read, and how many seconds it asks it to wait. */
export function rulesFor(robots: string): { allows: (path: string) => boolean; delay: number } {
  const groups: { agents: string[]; rules: [string, string][] }[] = [];
  let open = false;
  for (const line of robots.split(/\r?\n/)) {
    const [, key = '', value = ''] = /^\s*([\w-]+)\s*:\s*(.*?)\s*(?:#.*)?$/.exec(line) ?? [];
    const name = key.toLowerCase();
    if (name === 'user-agent') {
      if (!open) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value.toLowerCase());
      open = true;
    } else if (['allow', 'disallow', 'crawl-delay'].includes(name)) {
      groups.at(-1)?.rules.push([name, value]);
      open = false;
    }
  }
  const named = groups.filter((g) => g.agents.includes(AGENT));
  const rules = (named.length > 0 ? named : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  const matches = (pattern: string, path: string) =>
    new RegExp(`^${pattern.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replaceAll('*', '.*').replace(/\$(?!$)/g, '\\$')}`).test(path);
  return {
    // The longest rule that fits decides.
    allows: (path) => {
      const [best] = rules
        .filter(([name, pattern]) => name !== 'crawl-delay' && pattern !== '' && matches(pattern, path))
        .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
      return best?.[0] !== 'disallow';
    },
    delay: Number(rules.find(([name]) => name === 'crawl-delay')?.[1]) || 0,
  };
}

const REFUSED = [401, 403, 429, 451, 503];
/** So many failures one after the other mean that the shop is down, or has new pages. */
const IN_A_ROW = 5;
/** With fewer prices than this, something is wrong with the pages or with the list. */
const ENOUGH = 0.75;

/**
 * Reads every product once, one page at a time. It stops with an error, and nothing
 * is saved, when the shop does not allow it, refuses, or has changed its pages.
 */
export async function refresh({ get, wait, products, previous, today }: {
  get: (path: string) => Promise<Answer>;
  wait: (seconds: number) => Promise<void>;
  products: ShopProduct[];
  previous: FoundFile | null;
  today: string;
}): Promise<{ file: FoundFile; notes: string[] }> {
  const robots = await get('/robots.txt');
  if (robots.status !== 200 || !/user-agent\s*:/i.test(robots.text)) {
    throw new Error(`The shop's rules for automatic visitors could not be read (status ${robots.status}).`);
  }
  const { allows, delay } = rulesFor(robots.text);
  const pathOf = (p: ShopProduct) => `/${p[1]}.html`;
  if (!products.every((p) => allows(pathOf(p)))) throw new Error("The shop's rules no longer allow its product pages to be read.");

  const prices: FoundFile['prices'] = {};
  const notes: string[] = [];
  let read = 0;
  let inARow = 0;
  for (const product of products) {
    const [, code, name] = product;
    await wait(Math.max(3, delay));
    const answer = await get(pathOf(product)).catch((e: Error) => ({ status: 0, text: '', why: e.name }));
    if (REFUSED.includes(answer.status)) throw new Error(`The shop refused the visit (status ${answer.status}).`);
    const result = answer.status === 200 ? readPage(answer.text, product, today) : null;
    if (result && 'price' in result) {
      prices[code] = result.price;
      read++;
      inARow = 0;
      continue;
    }
    if (++inARow === IN_A_ROW) throw new Error(`${IN_A_ROW} pages in a row could not be used. The last was ${name}, ${code} (status ${answer.status}).`);
    if (answer.status === 404 || answer.status === 410) {
      notes.push(`${name}, ${code}: no longer sold, so it has no price.`);
    } else if (result?.problem === 'changed') {
      notes.push(`${name}, ${code}: the pack is another size now, so it has no price.`);
    } else {
      const last = previous?.prices[code];
      if (last) prices[code] = last;
      notes.push(`${name}, ${code}: could not be read (status ${answer.status}). ${last ? `The price of ${last.seen} stays until it is 14 days old.` : 'It has no price.'}`);
    }
  }
  if (read < products.length * ENOUGH) throw new Error(`Only ${read} of ${products.length} prices could be read.`);
  return { file: { store: 'unicoop-firenze', readOn: today, prices }, notes };
}
