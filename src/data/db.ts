import Dexie, { type EntityTable, type Table } from 'dexie';
import type { StockItem } from '../domain/home';
import type { Price, Product } from '../domain/pricing';
import type { DetailedItem } from './lists';
import { currentSpace, databaseName } from './space';
import type { ReceiptName, SavedReceipt } from './receipts';
import type {
  CustomIngredient,
  CustomName,
  ListStatus,
  ManualItem,
  Meal,
  Recipe,
  RecipeItem,
} from '../domain/types';

export interface SavedChoice {
  storeId: string;
  itemKey: string;
  /** Null means the user went back to the cheapest. */
  productId: string | null;
  updatedAt: number;
}

export interface Setting {
  key: string;
  value: unknown;
}

/** The version of something that the shared copy already has. */
export interface Sent {
  kind: string;
  key: string;
  updatedAt: number;
}

/** How far this phone has read the shared copy, and which kinds of things it knew then. */
export interface SyncState {
  name: string;
  value: number;
  known: string;
}

/**
 * Everything the user enters, kept on the phone. The tables follow section 5 of
 * BRIEF.md, and `sync.ts` shares them. Ids are made on the phone and never reused,
 * and deletions are marked rather than removed.
 */
export class ShoppingDb extends Dexie {
  recipes!: EntityTable<Recipe, 'id'>;
  recipeItems!: EntityTable<RecipeItem, 'id'>;
  meals!: EntityTable<Meal, 'id'>;
  listItems!: EntityTable<ManualItem, 'id'>;
  listStatus!: Table<ListStatus, [string, string]>;
  ingredients!: EntityTable<CustomIngredient, 'id'>;
  ingredientNames!: EntityTable<CustomName, 'id'>;
  settings!: EntityTable<Setting, 'key'>;
  products!: EntityTable<Product, 'id'>;
  prices!: EntityTable<Price, 'id'>;
  productChoices!: Table<SavedChoice, [string, string]>;
  stock!: EntityTable<StockItem, 'key'>;
  receipts!: EntityTable<SavedReceipt, 'id'>;
  receiptNames!: EntityTable<ReceiptName, 'name'>;
  detailed!: Table<DetailedItem, [string, string]>;
  sent!: Table<Sent, [string, string]>;
  syncState!: EntityTable<SyncState, 'name'>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      recipes: 'id',
      recipeItems: 'id, recipeId',
      meals: 'id, date, recipeId',
      listItems: 'id, week',
      listStatus: '[week+key], week',
      ingredients: 'id',
      ingredientNames: 'id, ingredientId',
      settings: 'key',
    });
    // Prices and what is at home. Everything saved by version 1 is kept.
    this.version(2).stores({
      products: 'id, [storeId+itemKey]',
      prices: 'id, productId',
      productChoices: '[storeId+itemKey]',
      stock: 'key',
    });
    // Receipts, and what the names on them mean.
    this.version(3).stores({ receipts: 'id, date', receiptNames: 'name' });
    // Which items have moved from the quick list to the detailed one.
    this.version(4).stores({ detailed: '[week+itemKey], week' });
    // What has been shared. It is about this phone, so it is not in backups.
    this.version(5).stores({ sent: '[kind+key]', syncState: 'name' });

    // A change is always later than the one it replaces, even when this phone's
    // clock is slow. Otherwise the other phones would take it for the older one.
    for (const table of this.tables) {
      table.hook('updating', (changes, _key, old: { updatedAt?: number }, tx) => {
        if ((tx as { asIs?: boolean }).asIs || typeof old.updatedAt !== 'number' || Object.keys(changes).length === 0) return;
        const next = (changes as { updatedAt?: number }).updatedAt ?? 0;
        return next > old.updatedAt ? undefined : { updatedAt: old.updatedAt + 1 };
      });
    }
  }
}

/** The list this page opened. Another tab may change to a different one, and must not redirect this one's changes. */
export const openedSpace = currentSpace();

export const db = new ShoppingDb(databaseName(openedSpace));

/** crypto.randomUUID needs a secure page, so fall back when testing over Wi-Fi. */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
