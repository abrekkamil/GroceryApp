import { parseRecipeText } from '../domain/parse';
import { isValid } from './backup';
import { db, newId, type ShoppingDb } from './db';
import { readAgain } from './names';
import { loadIngredients } from './store';

type Row = Record<string, unknown>;

/** One saved thing on its way to or from the other phones. */
export interface Entry {
  /** The table it belongs to. */
  kind: string;
  key: string;
  updatedAt: number;
  data: Row;
}

export interface StampedEntry extends Entry {
  /** The order in which changes reached the server. */
  seq: number;
}

/** The shared copy. In the app this is Supabase, in tests a database in memory. */
export interface Remote {
  /** The next changes after that number, oldest first. Empty when there are no more. */
  pull(after: number): Promise<StampedEntry[]>;
  push(entries: Entry[]): Promise<void>;
}

/** Recipe lines are left out: every phone reads them from the recipe's text. Settings stay on each phone. */
const KEYS: Record<string, (row: Row) => string> = {
  recipes: (r) => String(r.id),
  meals: (r) => String(r.id),
  listItems: (r) => String(r.id),
  listStatus: (r) => `${r.week}|${r.key}`,
  detailed: (r) => `${r.week}|${r.itemKey}`,
  ingredients: (r) => String(r.id),
  ingredientNames: (r) => String(r.id),
  stock: (r) => String(r.key),
  products: (r) => String(r.id),
  prices: (r) => String(r.id),
  productChoices: (r) => `${r.storeId}|${r.itemKey}`,
  receipts: (r) => String(r.id),
  receiptNames: (r) => String(r.name),
};
export const SHARED = Object.keys(KEYS);

const PER_PUSH = 200;
/** Prices are never changed, so they only have the time they were added. */
const timeOf = (row: Row) => (row.updatedAt ?? row.createdAt) as number;

/** What changed on this phone since it was last sent. Nothing has to remember to say so. */
async function unsent(store: ShoppingDb = db): Promise<Entry[]> {
  return store.transaction('r', [...SHARED, 'sent'], async () => {
    const sent = new Map((await store.sent.toArray()).map((s) => [`${s.kind}|${s.key}`, s.updatedAt]));
    const entries: Entry[] = [];
    for (const kind of SHARED) {
      for (const data of (await store.table(kind).toArray()) as Row[]) {
        const key = KEYS[kind]!(data);
        const updatedAt = timeOf(data);
        if (sent.get(`${kind}|${key}`) !== updatedAt) entries.push({ kind, key, updatedAt, data });
      }
    }
    return entries;
  });
}

/** How many changes the other phones have not been sent. */
export const waiting = async (store?: ShoppingDb): Promise<number> => (await unsent(store)).length;

/** A newer version of the app may know more kinds, and then has to ask for everything again. */
const known = SHARED.join();

async function receive(entries: StampedEntry[]): Promise<{ recipes: string[]; names: boolean }> {
  return db.transaction('rw', [...SHARED, 'sent', 'syncState'], async (tx) => {
    // Keep the time each change was really made. See the hook in db.ts.
    (tx as { asIs?: boolean }).asIs = true;
    const recipes: string[] = [];
    let names = false;
    for (const { kind, key, updatedAt, data } of entries) {
      // Someone else's phone wrote this, so check it like a backup file.
      if (!KEYS[kind] || !isValid(kind, data) || KEYS[kind](data) !== key || timeOf(data) !== updatedAt) continue;
      const table = db.table(kind);
      const at = kind === 'listStatus' ? [data.week, data.key]
        : kind === 'detailed' ? [data.week, data.itemKey]
        : kind === 'productChoices' ? [data.storeId, data.itemKey]
        : key;
      const mine = (await table.get(at as never)) as Row | undefined;
      if (!mine || updatedAt >= timeOf(mine)) {
        await table.put(data);
        if (kind === 'recipes') recipes.push(key);
        if (kind === 'ingredients' || kind === 'ingredientNames') names = true;
      }
      await db.sent.put({ kind, key, updatedAt });
    }
    await db.syncState.put({ name: 'cursor', value: entries.at(-1)!.seq, known });
    return { recipes, names };
  });
}

/** Sends what changed here and fetches what changed elsewhere. Safe to stop at any point and run again. */
export async function syncOnce(remote: Remote): Promise<{ sent: number; received: number }> {
  let received = 0;
  const recipes = new Set<string>();
  let names = false;
  try {
    for (;;) {
      const cursor = await db.syncState.get('cursor');
      const after = cursor?.known === known ? cursor.value : 0;
      const entries = await remote.pull(after);
      if (entries.length === 0) break;
      const got = await receive(entries);
      got.recipes.forEach((id) => recipes.add(id));
      // The first time, it may have been read by a version that knew fewer products.
      names ||= got.names || after === 0;
      received += entries.length;
    }
  } finally {
    // Also after a lost signal, so what did arrive is complete.
    if (recipes.size > 0) await readRecipes([...recipes]);
    if (names) await readAgain();
  }

  const entries = await unsent();
  for (let n = 0; n < entries.length; n += PER_PUSH) {
    const some = entries.slice(n, n + PER_PUSH);
    await remote.push(some);
    // As it was when sent. If it changed meanwhile, it goes again next time.
    await db.sent.bulkPut(some.map(({ kind, key, updatedAt }) => ({ kind, key, updatedAt })));
  }
  return { sent: entries.length, received };
}

/** Makes the ingredient lines of recipes that arrived. */
async function readRecipes(ids: string[]): Promise<void> {
  const { matcher } = await loadIngredients();
  await db.transaction('rw', db.recipes, db.recipeItems, async () => {
    for (const recipe of await db.recipes.where('id').anyOf(ids).toArray()) {
      await db.recipeItems.where('recipeId').equals(recipe.id).delete();
      await db.recipeItems.bulkAdd(
        parseRecipeText(recipe.ingredientsText, matcher).map((parsed, position) => ({
          ...parsed, id: newId(), recipeId: recipe.id, position,
        })),
      );
    }
  });
}
