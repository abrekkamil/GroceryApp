import type { ListLine } from '../domain/combine';
import { homeFor, itemKeyOf } from '../domain/home';
import { amountBought, type Row } from '../domain/rows';
import { applyStatus } from '../domain/status';
import type { Country } from '../domain/types';
import { db } from './db';
import { haveAtHome } from './home';
import { chooseProduct } from './prices';
import { addManualItems, loadSettings, loadWeek, removeManualItem, saveSetting, setStatus } from './store';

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
  /** The kind to buy, on either list: "apple-gala" for "apple". Null means any. */
  kind?: string | null;
  updatedAt: number;
}

/** Keeps what is not mentioned, such as the kind when an item moves. */
async function put(
  week: string,
  itemKeys: string[],
  change: Partial<Pick<DetailedItem, 'on' | 'storeId' | 'kind'>>,
): Promise<void> {
  await db.transaction('rw', db.detailed, async () => {
    for (const itemKey of itemKeys) {
      const old = await db.detailed.get([week, itemKey]);
      await db.detailed.put({ on: false, storeId: null, ...old, ...change, week, itemKey, updatedAt: Date.now() });
    }
  });
}

/** "Any apples" becomes Gala, or any kind again with null. It stays on the list it is on. */
export const chooseKind = (week: string, itemKey: string, kind: string | null): Promise<void> =>
  put(week, [itemKey], { kind });

export async function moveToDetailed(week: string, itemKeys: string[]): Promise<void> {
  // What is there already keeps the store chosen for it.
  const there = new Set((await db.detailed.where('week').equals(week).toArray()).filter((d) => d.on).map((d) => d.itemKey));
  await put(week, itemKeys.filter((key) => !there.has(key)), { on: true, storeId: null });
}

export async function moveToQuick(week: string, itemKeys: string[]): Promise<void> {
  await put(week, itemKeys, { on: false, storeId: null });
}

/**
 * "This one, from here": moves the item to the detailed list and remembers the
 * product. Null is a store that has no price for it yet. For something sold in
 * several kinds, `wanted` is the kind that was chosen, or the item itself for
 * any. Without it the kind stays as it was.
 */
export async function pick(
  week: string,
  itemKey: string,
  storeId: string,
  productId: string | null,
  wanted?: string,
): Promise<void> {
  await db.transaction('rw', db.detailed, db.productChoices, async () => {
    await put(week, [itemKey], { on: true, storeId, ...(wanted && { kind: wanted === itemKey ? null : wanted }) });
    if (productId) await chooseProduct(storeId, wanted ?? itemKey, productId);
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

/** The same, and returns what undoes it. */
export async function tickOff(week: string, row: Row): Promise<() => Promise<void>> {
  const before = await db.listStatus.get([week, row.line.key]);
  await tick(week, row);
  return () => setStatus(week, row.line.key, before?.state ?? 'none', before?.amount ?? null);
}

/** Records that something is at home already, which takes it off the list. `itemKey` is its kind, if one was chosen. */
export async function alreadyHave(week: string, line: ListLine, itemKey = itemKeyOf(line.key)): Promise<void> {
  // Cupboard items are kept as "some", not as the spoonful a recipe needs.
  const { amount, unit } = line.cupboard ? { amount: null, unit: null } : line;
  await haveAtHome({ ingredientId: line.ingredientId, name: line.nameEn, key: `${itemKey}:${unit ?? 'none'}`, amount, unit });
  await setStatus(week, line.key, 'none', null);
}

/**
 * Deletes a line from the week's list, and returns what undoes that. What was
 * typed is deleted. What a recipe needs is only left out this week: the recipe
 * and the plan stay as they are.
 */
export async function takeOff(week: string, line: ListLine): Promise<() => Promise<void>> {
  const typed = line.sources.flatMap((s) => s.manualId ?? []);
  // In one transaction, so the screen never shows it half done.
  const before = await db.transaction('rw', db.tables, async () => {
    const { lines: old, statuses } = await loadWeek(week);
    for (const id of typed) await removeManualItem(id);
    // Without the "30 g" that was typed, the recipe's own basil has no amount, so it is another line.
    const { lines } = await loadWeek(week);
    const left = lines.filter(
      (l) => l.key === line.key || (itemKeyOf(l.key) === itemKeyOf(line.key) && !old.some((o) => o.key === l.key)),
    );
    for (const l of left) await setStatus(week, l.key, 'off', l.amount);
    // Typed again later, it is something new and not yet ticked.
    if (!left.some((l) => l.key === line.key) && statuses.has(line.key)) await setStatus(week, line.key, 'none', null);
    return [...new Set([line.key, ...left.map((l) => l.key)])].map((key) => statuses.get(key) ?? { key, state: 'none' as const, amount: null });
  });
  return () =>
    db.transaction('rw', db.listItems, db.listStatus, async () => {
      for (const id of typed) await db.listItems.update(id, { deletedAt: null, updatedAt: Date.now() });
      for (const { key, state, amount } of before) await setStatus(week, key, state, amount);
    });
}

/** Buys what was left out after all, on the list it was on. */
export const putBack = (week: string, line: ListLine): Promise<void> => setStatus(week, line.key, 'none', null);

/** Buys the whole week's list at one store. */
export async function shopAt(week: string, country: Country, storeId: string): Promise<void> {
  const { store } = await loadSettings();
  await saveSetting('store', { ...store, [country]: storeId });
  await db.detailed.where('week').equals(week).modify({ storeId: null, updatedAt: Date.now() });
}
