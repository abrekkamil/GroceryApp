import { readFound, type FoundFile } from '../domain/found';
import { db } from './db';

/** Beside the app, on its own site. The phone never asks the shop. */
const ADDRESS = './prices/unicoop-firenze.json';
const KEY = 'foundOnline';
/** An app left open looks again after this long. */
const EVERY = 6 * 60 * 60 * 1000;

export const loadFound = async (): Promise<FoundFile | null> =>
  ((await db.settings.get(KEY))?.value as FoundFile | undefined) ?? null;

/** Brings the prices that were read last, and keeps them for when there is no signal. Says whether they are new. */
export async function fetchFound(get: (url: string, init: RequestInit) => Promise<Response> = fetch): Promise<boolean> {
  let found: FoundFile | null;
  try {
    const answer = await get(ADDRESS, { cache: 'no-cache' });
    found = answer.ok ? readFound(await answer.json()) : null;
  } catch {
    return false;
  }
  if (!found) return false;
  const value = found;
  return db.transaction('rw', db.settings, async () => {
    const saved = await loadFound();
    if (saved && (saved.readOn > value.readOn || JSON.stringify(saved) === JSON.stringify(value))) return false;
    await db.settings.put({ key: KEY, value });
    return true;
  });
}

/** Looks when the app opens, and when it is opened again or finds a signal after a while. */
export function keepPricesFresh(): void {
  let next = 0;
  const look = () => {
    if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() < next) return;
    next = Date.now() + EVERY;
    void fetchFound();
  };
  look();
  document.addEventListener('visibilitychange', look);
  window.addEventListener('online', () => {
    next = 0;
    look();
  });
}
