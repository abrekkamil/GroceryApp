import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readPage, refresh, rulesFor, type Answer } from '../scripts/unicoopFirenze';
import type { FoundFile } from '../src/domain/found';
import type { ShopProduct } from '../src/domain/unicoopFirenzeProducts';

const TODAY = '2027-01-01';
const ROBOTS = `User-agent: *

Disallow: /*on/demandware*
Disallow: /cart*
Disallow: *search?q*
Disallow: /*prefn*

Allow: /on/demandware.store/*
Sitemap: https://shop.example/sitemap_index.xml`;

interface Shown {
  code: string;
  name?: string;
  size: string;
  price: string;
  per: string;
  before?: string;
  extra?: string;
}

/** Laid out like the shop's pages, with prices of other things around the one that counts. */
const page = ({ code, name = 'Prodotto', size, price, per, before, extra = '' }: Shown) => `<!doctype html>
<title>UniCoop Firenze - ${name}</title>
<script type="application/ld+json">{"offers":{"price":"9.99"}}</script>
<div class="cc-productTile"><span class="value">&euro; 7,77</span> <span class="cc-prices__unit">&euro; 7,77/KG</span></div>
<div class="cc-pdp__main__info" id="product-info-content">
  <div class="cc-pdp__head"> <div class="cc-pdp__head__unitQty"> ${size} </div> </div>
  <h1 class="cc-pdp__name"> ${name} </h1>
  <div class="d-none"> <span class="product-id"> ${code}</span> </div>
  <div class="cc-pdp__promotionsPriceAndActions"> <div class="cc-pdp__promotions"> </div>
  <div class="cc-pdp__priceSection"> <!-- &euro; 1,11 --> <div class="cc-prices">
    <span class="cc-prices__item"> <span class="value cc-value" content="${price.replace(',', '.')}"> &euro; ${price} </span> </span>
    <div class="cc-prices__item__mobile"> <span class="value cc-value"> &euro; ${price} </span> </div>
    <span class="cc-prices__unit"> &euro; ${per} </span>
    ${before ? `<span class="sr-only">Prezzo precedente</span> <span>&euro; ${before}</span>` : ''}${extra}
  </div> </div>
  <div class="cc-pdp__ctaSection__price"> </div> </div>
</div>
<div class="cc-productTile"><span class="value">&euro; 8,88</span></div>`;

const SPAGHETTI: ShopProduct = ['spaghetti', '0100314217300', 'Spaghetti', 500, '500 g'];
const LEMON: ShopProduct = ['lemon', '0100185340010', 'Lemons', 'loose'];
const EGGS: ShopProduct = ['egg', '0100756352900', 'Large eggs', 10, '10'];
const WATER: ShopProduct = ['still-water', '0100720663100', 'Still water', 1500, '1.5 l bottle'];
const TIN: ShopProduct = ['cannellini', '0100766086900', 'Tinned cannellini beans', 400, '400 g', { shown: 240 }];
const spaghetti: Shown = { code: SPAGHETTI[1], size: '500g', price: '1,13', per: '2,26/KG' };

const price = (html: string, product: ShopProduct) => {
  const r = readPage(html, product, TODAY);
  return 'price' in r ? r.price : r.problem;
};

describe('reading a price on the shop’s page', () => {
  it('takes the price of the product itself', () => {
    expect(price(page(spaghetti), SPAGHETTI)).toEqual({ seen: TODAY, normal: 113 });
    expect(price(page({ code: WATER[1], size: '150cl', price: '0,30', per: '0,20/LT' }), WATER)).toEqual({ seen: TODAY, normal: 30 });
    expect(price(page({ code: SPAGHETTI[1], size: '500g', price: '1.112,50', per: '2.225,00/KG' }), SPAGHETTI)).toEqual({ seen: TODAY, normal: 111250 });
  });

  it('takes the price of a kilo for what is sold by weight', () => {
    // The page prices a bag of about 850 g.
    expect(price(page({ code: LEMON[1], size: '850g', price: '2,53', per: '2,98/KG' }), LEMON)).toEqual({ seen: TODAY, normal: 298 });
  });

  it('counts eggs by the name, because the page calls a box one piece', () => {
    const eggs = { code: EGGS[1], size: '1pz', price: '2,45', per: '2,45/PZ' };
    expect(price(page({ ...eggs, name: 'Uova grandi fresche 10 pz' }), EGGS)).toEqual({ seen: TODAY, normal: 245 });
    expect(price(page({ ...eggs, name: 'Uova grandi fresche 6 pz' }), EGGS)).toBe('changed');
    expect(price(page({ ...eggs, name: 'Uova grandi fresche' }), EGGS)).toBe('changed');
  });

  it('knows that a tin is weighed without its water', () => {
    expect(price(page({ code: TIN[1], size: '240g', price: '0,52', per: '2,17/KG' }), TIN)).toEqual({ seen: TODAY, normal: 52 });
  });

  it('keeps an offer apart from the normal price', () => {
    const offer = { ...spaghetti, price: '0,87', per: '1,74/KG', before: '1,13' };
    expect(price(page(offer), SPAGHETTI)).toEqual({ seen: TODAY, normal: 113, offer: 87 });
    const lemons = { code: LEMON[1], size: '1000g', price: '1,98', per: '1,98/KG', before: '2,98' };
    expect(price(page(lemons), LEMON)).toEqual({ seen: TODAY, normal: 298, offer: 198 });
  });

  it('takes nothing when the pack is not the one the app knows', () => {
    expect(price(page({ ...spaghetti, size: '400g', per: '2,83/KG' }), SPAGHETTI)).toBe('changed');
    expect(price(page({ ...spaghetti, size: '50cl', per: '2,26/LT' }), SPAGHETTI)).toBe('changed');
    expect(price(page({ code: LEMON[1], size: '1pz', price: '0,50', per: '0,50/PZ' }), LEMON)).toBe('changed');
  });

  it('takes nothing when the page does not add up, or says something unknown', () => {
    for (const bad of [
      page({ ...spaghetti, per: '3,26/KG' }),
      page({ ...spaghetti, price: '0,00', per: '0,00/KG' }),
      page({ ...spaghetti, price: 'n.d.' }),
      page({ ...spaghetti, before: '0,99' }),
      page({ ...spaghetti, extra: ' <span>Prezzo soci &euro; 0,79</span>' }),
      page({ ...spaghetti, code: '0100000000001' }),
      '<!doctype html><title>Are you a robot?</title>',
      '',
    ]) {
      expect(price(bad, SPAGHETTI)).toBe('unreadable');
    }
  });
});

describe('the shop’s rules for automatic visitors', () => {
  it('allows product pages, and not the parts it closes', () => {
    const { allows } = rulesFor(ROBOTS);
    expect(allows('/0100314217300.html')).toBe(true);
    expect(allows('/cart')).toBe(false);
    expect(allows('/ricerca/search?q=pasta')).toBe(false);
    expect(allows('/pasta?prefn1=brand')).toBe(false);
    expect(allows('/on/demandware.store/Page')).toBe(true);
    expect(allows('/x/on/demandware.store/Page')).toBe(false);
  });

  it('follows rules meant for this visitor alone, and how long to wait', () => {
    expect(rulesFor(`${ROBOTS}\n\nUser-agent: weekly-price-check\nDisallow: /`).allows('/0100314217300.html')).toBe(false);
    expect(rulesFor('User-agent: *\nDisallow:\nCrawl-delay: 10')).toMatchObject({ delay: 10 });
    expect(rulesFor('User-agent: *\nDisallow: /').allows('/0100314217300.html')).toBe(false);
    expect(rulesFor('User-agent: other\nDisallow: /').allows('/0100314217300.html')).toBe(true);
  });
});

describe('the weekly read', () => {
  const products: ShopProduct[] = Array.from({ length: 20 }, (_, n) => ['spaghetti', `01000000000${10 + n}`, `Pasta ${n}`, 500, '500 g']);
  const code = (n: number) => products[n]![1];
  const previous: FoundFile = {
    store: 'unicoop-firenze',
    readOn: '2026-12-25',
    prices: Object.fromEntries(products.map((p) => [p[1], { seen: '2026-12-25', normal: 100 }])),
  };
  const run = async (special: Record<string, Answer | Error> = {}, robots: Answer = { status: 200, text: ROBOTS }) => {
    const asked: string[] = [];
    const waits: number[] = [];
    let open = 0;
    const get = async (path: string): Promise<Answer> => {
      asked.push(path);
      expect(++open, 'one page at a time').toBe(1);
      await Promise.resolve();
      open--;
      if (path === '/robots.txt') return robots;
      const answer = special[path.slice(1, -5)] ?? { status: 200, text: page({ ...spaghetti, code: path.slice(1, -5) }) };
      if (answer instanceof Error) throw answer;
      return answer;
    };
    const result = await refresh({ get, wait: async (s) => void waits.push(s), products, previous, today: TODAY }).catch((e: Error) => e);
    return { asked, waits, result, file: result instanceof Error ? null : result.file, notes: result instanceof Error ? [] : result.notes };
  };

  it('reads the rules first, then each page once, with a pause between them', async () => {
    const { asked, waits, file, notes } = await run();
    expect(asked).toEqual(['/robots.txt', ...products.map((p) => `/${p[1]}.html`)]);
    expect(waits).toHaveLength(20);
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(3);
    expect(file).toMatchObject({ store: 'unicoop-firenze', readOn: TODAY });
    expect(Object.values(file!.prices)).toEqual(products.map(() => ({ seen: TODAY, normal: 113 })));
    expect(notes).toEqual([]);
  });

  it('reads nothing when the rules do not allow it, or cannot be read', async () => {
    for (const robots of [
      { status: 200, text: 'User-agent: *\nDisallow: /*.html' }, { status: 403, text: '' }, { status: 500, text: '' },
      { status: 200, text: '<!doctype html><title>Error</title>' },
    ]) {
      const { asked, result } = await run({}, robots);
      expect(asked).toEqual(['/robots.txt']);
      expect(result).toBeInstanceOf(Error);
    }
  });

  it('stops at once when the shop refuses, and saves nothing', async () => {
    for (const status of [401, 403, 429, 451, 503]) {
      const { asked, result } = await run({ [code(3)]: { status, text: '' } });
      expect(asked).toHaveLength(5);
      expect(String(result)).toContain('refused');
    }
  });

  it('waits as long as the shop asks', async () => {
    const { waits } = await run({}, { status: 200, text: `${ROBOTS}\nCrawl-delay: 8` });
    expect(new Set(waits)).toEqual(new Set([8]));
  });

  it('keeps the last price, with its own date, when one page cannot be read', async () => {
    const { file, notes } = await run({
      [code(0)]: { status: 500, text: '' }, [code(5)]: new Error('timeout'), [code(9)]: { status: 200, text: '<p>?</p>' },
    });
    for (const n of [0, 5, 9]) expect(file!.prices[code(n)]).toEqual({ seen: '2026-12-25', normal: 100 });
    expect(file!.prices[code(1)]).toEqual({ seen: TODAY, normal: 113 });
    expect(notes).toHaveLength(3);
    expect(notes[0]).toContain('Pasta 0');
  });

  it('drops what is no longer sold, or is now another size', async () => {
    const { file, notes } = await run({
      [code(2)]: { status: 404, text: '' },
      [code(4)]: { status: 200, text: page({ ...spaghetti, code: code(4), size: '450g', per: '2,51/KG' }) },
    });
    expect(Object.keys(file!.prices)).toHaveLength(18);
    expect(file!.prices[code(2)]).toBeUndefined();
    expect(file!.prices[code(4)]).toBeUndefined();
    expect(notes).toHaveLength(2);
  });

  it('stops, and saves nothing, when the pages have changed or the shop is down', async () => {
    const all = (answer: Answer) => Object.fromEntries(products.map((p) => [p[1], answer]));
    for (const answer of [{ status: 200, text: '<title>New shop</title>' }, { status: 500, text: '' }, { status: 404, text: '' }]) {
      const { asked, result } = await run(all(answer));
      expect(result).toBeInstanceOf(Error);
      // It does not go on asking for page after page.
      expect(asked.length).toBeLessThanOrEqual(6);
    }
    const every2nd = Object.fromEntries(products.filter((_, n) => n % 2).map((p) => [p[1], { status: 500, text: '' }]));
    expect((await run(every2nd)).result).toBeInstanceOf(Error);
  });
});

describe('the weekly job', () => {
  const job = readFileSync('.github/workflows/refresh-prices.yml', 'utf8');

  it('runs once a week, uses no key, and only changes the file of prices', () => {
    expect(job).toMatch(/cron: '\d+ \d+ \* \* [0-6]'/);
    expect(job).not.toMatch(/secrets\.|vars\./);
    expect(job).toMatch(/git (?:commit|add).* public\/prices/);
  });
});
