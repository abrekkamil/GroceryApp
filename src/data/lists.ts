import { homeFor, itemKeyOf } from '../domain/home';
import { amountBought, type Row } from '../domain/rows';
import { applyStatus } from '../domain/status';
import type { Country } from '../domain/types';
import { db } from './db';
import { chooseProduct } from './prices';
import { addManualItems, loadSettings, loadWeek, saveSetting, setStatus } from './store';

/**
 * Which of the week's items are on the detailed list. Everything else is on the
 * quick list. It is kept for the item, not for one line, so it still holds when
 * a recipe adds more of the same.
 */
export interface DetailedItem {
  week: string;
  itemKey: string;
  on: boolean;
  /** Null means wherever the user shops. */
  storeId: string | null;
  updatedAt: number;
}

const put = (week: string, itemKeys: string[], on: boolean, storeId: string | null = null) =>
  db.detailed.bulkPut(itemKeys.map((itemKey) => ({ week, itemKey, on, storeId, updatedAt: Date.now() })));

export async function moveToDetailed(week: string, itemKeys: string[]): Promise<void> {
  // What is there already keeps the store chosen for it.
  const there = new Set((await db.detailed.where('week').equals(week).toArray()).filter((d) => d.on).map((d) => d.itemKey));
  await put(week, itemKeys.filter((key) => !there.has(key)), true);
}

export async function moveToQuick(week: string, itemKeys: string[]): Promise<void> {
  await put(week, itemKeys, false);
}

/**
 * "This one, from here": moves the item to the detailed list and remembers the
 * product. Null is a store that has no price for it yet.
 */
export async function pick(week: string, itemKey: string, storeId: string, productId: string | null): Promise<void> {
  await db.transaction('rw', db.detailed, db.productChoices, async () => {
    await put(week, [itemKey], true, storeId);
    if (productId) await chooseProduct(storeId, itemKey, productId);
  });
}

/** Adds something straight to the detailed list, with or without a chosen product. */
export async function addPicked(
  week: string,
  text: string,
  choice: { storeId: string; productId: string | null } | null,
): Promise<void> {
  const added = await addManualItems(week, text);
  for (const itemKey of added) {
    if (choice) await pick(week, itemKey, choice.storeId, choice.productId);
    else await moveToDetailed(week, [itemKey]);
  }
  // It was asked for, so having some at home does not hide it.
  const { lines, statuses, stock } = await loadWeek(week);
  for (const line of lines.filter((l) => added.includes(itemKeyOf(l.key)))) {
    const { state } = applyStatus(line, statuses.get(line.key), homeFor(line, stock));
    if (state === 'at-home') await setStatus(week, line.key, 'to-buy', null);
  }
}

/** Ticks an item off, or takes the tick away again. */
export const tick = (week: string, row: Row): Promise<void> =>
  row.status.state === 'bought'
    ? setStatus(week, row.line.key, row.line.cupboard ? 'to-buy' : 'none', null)
    : setStatus(week, row.line.key, 'bought', amountBought(row));

/** Buys the whole week's list at one store. */
export async function shopAt(week: string, country: Country, storeId: string): Promise<void> {
  const { store } = await loadSettings();
  await saveSetting('store', { ...store, [country]: storeId });
  await db.detailed.where('week').equals(week).modify({ storeId: null, updatedAt: Date.now() });
}
