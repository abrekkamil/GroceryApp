import Dexie from 'dexie';
import { db, openedSpace, ShoppingDb } from './db';
import { databaseName, forgetList, listsHere, setSpace, type Space } from './space';
import { SHARED, waiting } from './sync';

/** What is useful on any list: how to cook, what things are called and what they cost. */
const BASICS = ['recipes', 'ingredients', 'ingredientNames', 'products', 'prices', 'productChoices', 'receiptNames'];

/** What a list starts with, of the one that was open. */
export type Bring = 'everything' | 'basics' | 'nothing';

/** Copies what can be shared. Where both have something, the newer one stays. */
async function copyInto(target: ShoppingDb, source: ShoppingDb, kinds: string[] = SHARED): Promise<void> {
  const rows = await Promise.all(kinds.map((kind) => source.table(kind).toArray()));
  const items = await source.recipeItems.toArray();
  await target.transaction('rw', target.tables, async (tx) => {
    (tx as { asIs?: boolean }).asIs = true;
    for (const [n, kind] of kinds.entries()) {
      const table = target.table(kind);
      const path = table.schema.primKey.keyPath!;
      for (const row of rows[n]!) {
        const mine = await table.get(Array.isArray(path) ? path.map((p) => row[p]) : row[path]);
        if (mine && (mine.updatedAt ?? mine.createdAt) >= (row.updatedAt ?? row.createdAt)) continue;
        await table.put(row);
        if (kind !== 'recipes') continue;
        await target.recipeItems.where('recipeId').equals(row.id).delete();
        await target.recipeItems.bulkPut(items.filter((i) => i.recipeId === row.id));
      }
    }
  });
}

/** Whether there is anything here that somebody might want to bring along. */
export async function hasOwnData(): Promise<boolean> {
  const own = openedSpace ? new ShoppingDb(databaseName(null)) : db;
  const counts = await Promise.all([own.recipes.count(), own.listItems.count(), own.stock.count(), own.prices.count()]);
  if (own !== db) own.close();
  return counts.some((n) => n > 0);
}

/**
 * Turns this phone to a list of the account. The one that was open stays on the
 * phone, and is copied to the new one only as far as asked for.
 * The app has to start again afterwards.
 */
export async function openSpace(space: Space, bring: Bring): Promise<void> {
  const next = new ShoppingDb(databaseName(space));
  // A list that was open here before keeps its own country and stores.
  if ((await next.settings.count()) === 0) {
    await next.settings.bulkPut((await db.settings.toArray()).filter((s) => s.key !== 'lastBackup'));
  }
  if (bring !== 'nothing') await copyInto(next, db, bring === 'basics' ? BASICS : SHARED);
  next.close();
  setSpace(space);
}

/** Turns this phone to its own list. The others stay on it. */
export const openOwn = (): void => setSpace(null);

/** Changes in the other lists on this phone that were never sent. */
export async function waitingElsewhere(): Promise<number> {
  let count = 0;
  for (const list of listsHere().filter((l) => l.id !== openedSpace?.id)) {
    const other = new ShoppingDb(databaseName(list));
    count += await waiting(other);
    other.close();
  }
  return count;
}

/** Turns this phone back to its own list, and takes the one that is open off it. */
export async function closeSpace(keepCopy: boolean): Promise<void> {
  if (keepCopy) {
    const own = new ShoppingDb(databaseName(null));
    await copyInto(own, db);
    own.close();
  }
  if (openedSpace) await takeOff(openedSpace);
}

/** When signing out: whoever uses the phone next must not find any of them. */
export async function closeAllSpaces(): Promise<void> {
  for (const list of listsHere()) await takeOff(list);
}

async function takeOff(list: Space): Promise<void> {
  forgetList(list.id);
  if (list.id === openedSpace?.id) await db.delete();
  else await Dexie.delete(databaseName(list));
}
