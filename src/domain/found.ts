/** A price in cents, and the day it was on the shop's page. */
export interface FoundPrice {
  seen: string;
  normal: number;
  /** Reduced for now. The shop does not say until when. */
  offer?: number;
}

/** What the weekly read leaves for the app, by the shop's own product number. */
export interface FoundFile {
  store: 'unicoop-firenze';
  readOn: string;
  prices: Record<string, FoundPrice>;
}

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isMoney = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;

/** Null when it is not such a file. A single price that makes no sense is left out. */
export function readFound(data: unknown): FoundFile | null {
  const file = data as Partial<FoundFile> | null;
  if (file?.store !== 'unicoop-firenze' || !isDate(file.readOn) || typeof file.prices !== 'object' || !file.prices) return null;
  const good = Object.entries(file.prices).filter(
    ([, p]) => p && isDate(p.seen) && isMoney(p.normal) && (p.offer === undefined || (isMoney(p.offer) && p.offer < p.normal)),
  );
  return { store: file.store, readOn: file.readOn, prices: Object.fromEntries(good) };
}
