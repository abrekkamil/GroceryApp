import { db, ShoppingDb } from './db';
import { databaseName, setSpace, type Space } from './space';
import { SHARED } from './sync';

/** Copies everything that can be shared. Where both have something, the newer one stays. */
async function copyInto(target: ShoppingDb, source: ShoppingDb): Promise<void> {
  const rows = await Promise.all(SHARED.map((kind) => source.table(kind).toArray()));
  const items = await source.recipeItems.toArray();
  await target.transaction('rw', target.tables, async (tx) => {
    (tx as { asIs?: boolean }).asIs = true;
    for (const [n, kind] of SHARED.entries()) {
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
  const counts = await Promise.all([db.recipes.count(), db.listItems.count(), db.stock.count(), db.prices.count()]);
  return counts.some((n) => n > 0);
}

/**
 * Turns this phone to a shared list. What was on the phone stays in its own
 * database, and is copied to the shared one only if asked for.
 * The app has to start again afterwards.
 */
export async function openSpace(space: Space, bring: boolean): Promise<void> {
  const shared = new ShoppingDb(databaseName(space));
  await shared.settings.bulkPut(await db.settings.toArray());
  if (bring) await copyInto(shared, db);
  shared.close();
  setSpace(space);
}

/** Turns this phone back to its own list, and takes the shared one off it. */
export async function closeSpace(keepCopy: boolean): Promise<void> {
  if (keepCopy) {
    const own = new ShoppingDb(databaseName(null));
    await copyInto(own, db);
    own.close();
  }
  setSpace(null);
  await db.delete();
}
