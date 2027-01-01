/**
 * Reads the prices at Unicoop Firenze again, and saves them for the app.
 * GitHub runs it once a week, see .github/workflows/refresh-prices.yml.
 * By hand: node scripts/refresh-prices.ts
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { FoundFile, FoundPrice } from '../src/domain/found.ts';
import { FIRENZE_PRODUCTS } from '../src/domain/unicoopFirenzeProducts.ts';
import { AGENT, refresh, type Answer } from './unicoopFirenze.ts';

const SHOP = 'https://prenotalaspesa.coopfirenze.it';
const FILE = new URL('../public/prices/unicoop-firenze.json', import.meta.url);

async function get(path: string): Promise<Answer> {
  const answer = await fetch(SHOP + path, {
    headers: { 'User-Agent': `${AGENT}/1.0 (automated)` },
    signal: AbortSignal.timeout(30_000),
  });
  return { status: answer.status, text: await answer.text() };
}

const euros = (p: FoundPrice | undefined) =>
  p ? `€${(p.normal / 100).toFixed(2)}${p.offer ? `, on offer at €${(p.offer / 100).toFixed(2)}` : ''}` : 'no price';

const previous = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as FoundFile) : null;
// The day in Italy, wherever this runs.
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format();

let report: string;
try {
  const { file, notes } = await refresh({
    get, previous, today,
    products: FIRENZE_PRODUCTS,
    wait: (seconds) => new Promise((done) => setTimeout(done, seconds * 1000)),
  });
  // One line for each product, so that a change is easy to see.
  const lines = Object.entries(file.prices)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, price]) => `    ${JSON.stringify(code)}: ${JSON.stringify(price)}`);
  writeFileSync(FILE, `{\n  "store": "${file.store}",\n  "readOn": "${file.readOn}",\n  "prices": {\n${lines.join(',\n')}\n  }\n}\n`);
  const changes = FIRENZE_PRODUCTS.flatMap(([, code, name]) => {
    const [before, now] = [euros(previous?.prices[code]), euros(file.prices[code])];
    return before === now ? [] : [`${name}, ${code}: ${before}, now ${now}.`];
  });
  report = [
    `Read ${lines.length} prices on ${today}. ${changes.length} changed.`,
    ...changes.map((c) => `- ${c}`),
    ...(notes.length > 0 ? ['', 'To look at:', ...notes.map((n) => `- ${n}`)] : []),
  ].join('\n');
} catch (e) {
  report = `Nothing was changed. ${(e as Error).message}`;
  process.exitCode = 1;
}
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
