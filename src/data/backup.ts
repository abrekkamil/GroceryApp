import type { Table } from 'dexie';
import type { RecipeItem } from '../domain/types';
import { db } from './db';
import { readAgain } from './names';

const APP = 'shopping-app';
const VERSION = 1;

type Row = Record<string, unknown>;
type Check = (row: Row) => boolean;

const text = (v: unknown) => typeof v === 'string' && v.length > 0;
const anyText = (v: unknown) => typeof v === 'string';
const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const positive = (v: unknown) => number(v) && (v as number) > 0;
const orNull = (check: (v: unknown) => boolean) => (v: unknown) => v === null || check(v);
const date = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const orMissing = (check: (v: unknown) => boolean) => (v: unknown) => v === undefined || check(v);
const slot = (v: unknown) => v === 'lunch' || v === 'dinner';
const line: Check = (r) =>
  anyText(r.text) && anyText(r.name) && orNull(number)(r.amount) && orNull(text)(r.unit) && orNull(text)(r.ingredientId);

const CHECKS: Record<string, Check> = {
  recipes: (r) =>
    text(r.id) && anyText(r.name) && positive(r.servings) && anyText(r.ingredientsText) &&
    orMissing(text)(r.ideaId) && number(r.updatedAt),
  recipeItems: (r) => text(r.id) && text(r.recipeId) && number(r.position) && line(r),
  meals: (r) =>
    text(r.id) && date(r.date) && orMissing(slot)(r.slot) && text(r.recipeId) && positive(r.servings) && number(r.updatedAt),
  listItems: (r) => text(r.id) && date(r.week) && line(r) && number(r.updatedAt),
  listStatus: (r) =>
    date(r.week) && text(r.key) && ['to-buy', 'bought', 'at-home', 'off', 'none'].includes(String(r.state)) &&
    orNull(number)(r.amount) && number(r.updatedAt),
  ingredients: (r) =>
    text(r.id) && text(r.en) && text(r.it) && text(r.aisle) && ['g', 'ml', 'piece'].includes(String(r.base)) && number(r.updatedAt),
  ingredientNames: (r) => text(r.id) && text(r.name) && text(r.ingredientId) && number(r.updatedAt),
  stock: (r) => text(r.key) && anyText(r.name) && orNull(number)(r.amount) && orNull(text)(r.unit) && orNull(date)(r.useBy) && number(r.updatedAt),
  products: (r) =>
    text(r.id) && text(r.storeId) && text(r.itemKey) && anyText(r.name) && orNull(positive)(r.packSize) && text(r.packUnit) && number(r.updatedAt),
  prices: (r) =>
    text(r.id) && text(r.productId) && positive(r.pence) && ['normal', 'offer', 'loyalty'].includes(String(r.type)) &&
    ['user', 'online'].includes(String(r.source)) && orMissing(text)(r.receiptId) && date(r.seenOn) && orNull(date)(r.validTo) && number(r.createdAt),
  receipts: (r) =>
    text(r.id) && orNull(text)(r.storeId) && text(r.shop) && ['UK', 'IT'].includes(String(r.country)) && date(r.date) &&
    number(r.pence) && Array.isArray(r.lines) && number(r.updatedAt),
  receiptNames: (r) => text(r.name) && text(r.ingredientId) && number(r.updatedAt),
  detailed: (r) =>
    date(r.week) && text(r.itemKey) && typeof r.on === 'boolean' && orNull(text)(r.storeId) &&
    orMissing(orNull(text))(r.kind) && number(r.updatedAt),
  productChoices: (r) => text(r.storeId) && text(r.itemKey) && orNull(text)(r.productId) && number(r.updatedAt),
};

/** Whether the app could have saved this row itself. */
export const isValid = (table: string, row: unknown): boolean =>
  typeof row === 'object' && row !== null && Boolean(CHECKS[table]?.(row as Row));

export interface Backup {
  app: string;
  version: number;
  exportedAt: string;
  tables: Record<string, unknown[]>;
}

export async function exportBackup(): Promise<Backup> {
  const names = Object.keys(CHECKS);
  const rows = await db.transaction('r', db.tables, () =>
    Promise.all(names.map((name) => db.table(name).toArray())),
  );
  return {
    app: APP,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    tables: Object.fromEntries(names.map((name, n) => [name, rows[n]!])),
  };
}

function readBackup(file: string): Record<string, Row[]> {
  const refuse = () => new Error('This file is not a shopping list backup. Nothing was changed.');
  let data: Partial<Backup> | null;
  try {
    data = JSON.parse(file) as Partial<Backup> | null;
  } catch {
    throw refuse();
  }
  if (data?.app !== APP || typeof data.tables !== 'object' || data.tables === null) throw refuse();
  if (typeof data.version !== 'number' || data.version > VERSION) {
    throw new Error('This backup was made by a newer version of the app. Update the app first.');
  }
  const tables: Record<string, Row[]> = {};
  for (const [name, check] of Object.entries(CHECKS)) {
    const rows = data.tables[name] ?? [];
    const ok = Array.isArray(rows) && rows.every((r) => typeof r === 'object' && r !== null && check(r as Row));
    if (!ok) throw refuse();
    tables[name] = rows as Row[];
  }
  return tables;
}

/**
 * Adds a backup to what is already on the phone. For each entry the newer copy
 * wins, so restoring an old file cannot undo later changes.
 */
export async function importBackup(file: string): Promise<{ restored: number; kept: number }> {
  const tables = readBackup(file);
  let restored = 0;
  let kept = 0;

  await db.transaction('rw', db.tables, async () => {
    const merge = async (table: Table<Row, unknown>, rows: Row[], key: (r: Row) => unknown) => {
      const accepted: Row[] = [];
      for (const row of rows) {
        const mine = await table.get(key(row) as never);
        // Prices are never edited, so they carry the time they were added.
        const time = (r: Row) => (r.updatedAt ?? r.createdAt) as number;
        if (mine && time(mine) >= time(row)) kept++;
        else accepted.push(row);
      }
      await table.bulkPut(accepted);
      restored += accepted.length;
      return accepted;
    };
    const byId = (r: Row) => r.id;

    for (const name of ['meals', 'listItems', 'ingredients', 'ingredientNames', 'products', 'prices', 'receipts']) {
      await merge(db.table(name), tables[name]!, byId);
    }
    await merge(db.table('listStatus'), tables.listStatus!, (r) => [r.week, r.key]);
    await merge(db.table('stock'), tables.stock!, (r) => r.key);
    await merge(db.table('receiptNames'), tables.receiptNames!, (r) => r.name);
    await merge(db.table('detailed'), tables.detailed!, (r) => [r.week, r.itemKey]);
    await merge(db.table('productChoices'), tables.productChoices!, (r) => [r.storeId, r.itemKey]);

    // A recipe's lines always travel with the recipe itself.
    const recipes = new Set((await merge(db.table('recipes'), tables.recipes!, byId)).map(byId));
    await db.recipeItems.where('recipeId').anyOf([...recipes] as string[]).delete();
    await db.recipeItems.bulkPut(
      (tables.recipeItems as unknown as RecipeItem[]).filter((i) => recipes.has(i.recipeId)),
    );
  });
  // An older backup may hold names that the app has learned since.
  await readAgain();
  return { restored, kept };
}
