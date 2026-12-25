import { PriceBook, type PriceType, type Quote } from '../domain/pricing';
import { PRICE_TEST } from '../domain/priceTest';
import type { Unit } from '../domain/types';
import { UNICOOP_FIRENZE } from '../domain/unicoopFirenze';
import { localDate } from '../domain/week';
import { db, newId } from './db';
import { loadSettings } from './store';

/** What was found online, and is part of the app until it looks prices up itself. */
const ONLINE = {
  products: [...PRICE_TEST.products, ...UNICOOP_FIRENZE.products],
  prices: [...PRICE_TEST.prices, ...UNICOOP_FIRENZE.prices],
};

/** Prices the user typed plus those found online, ready to ask for a cost. */
export async function loadPrices(today: string = localDate()): Promise<PriceBook> {
  const [products, prices, choices, { cards }, receipts] = await Promise.all([
    db.products.toArray(),
    db.prices.toArray(),
    db.productChoices.toArray(),
    loadSettings(),
    db.receipts.toArray(),
  ]);
  const removed = new Set(receipts.filter((r) => r.deletedAt).map((r) => r.id));
  return new PriceBook({
    products: [...ONLINE.products, ...products],
    prices: [...ONLINE.prices, ...prices.filter((p) => !p.receiptId || !removed.has(p.receiptId))],
    choices: choices.flatMap((c) => (c.productId ? [{ ...c, productId: c.productId }] : [])),
    cards,
    today,
  });
}

export interface PriceInput {
  storeId: string;
  /** The product whose price is being changed. Two can have the same size, like fresh and UHT milk. */
  productId?: string | undefined;
  itemKey: string;
  name: string;
  pence: number;
  packSize: number | null;
  packUnit: Unit;
  /** What one weighs, for a pack counted in pieces of something recipes weigh. */
  gPerPiece?: number;
  loose: boolean;
  type: PriceType;
  validTo: string | null;
}

/** Saves a price the user typed. Earlier prices are kept as history. */
export async function setPrice(input: PriceInput, today: string = localDate()): Promise<void> {
  const { pence, type, validTo, productId: changed, ...details } = input;
  await db.transaction('rw', db.products, db.prices, async () => {
    const mine = await db.products
      .where('[storeId+itemKey]')
      .equals([input.storeId, input.itemKey])
      .toArray();
    const alike = [...mine, ...ONLINE.products].filter(
      (p) =>
        !p.deletedAt &&
        p.storeId === input.storeId &&
        p.itemKey === input.itemKey &&
        p.packSize === input.packSize &&
        p.packUnit === input.packUnit &&
        p.loose === input.loose,
    );
    const same = alike.find((p) => p.id === changed) ?? alike[0];
    const productId = same?.id ?? newId();
    if (!same) {
      await db.products.add({ ...details, id: productId, ownBrand: true, updatedAt: Date.now(), deletedAt: null });
    }
    // Always later than the price it replaces, even when saved in the same instant.
    const earlier = await db.prices.where('productId').equals(productId).toArray();
    const createdAt = Math.max(Date.now(), ...earlier.map((p) => p.createdAt + 1));
    await db.prices.add({
      id: newId(),
      productId,
      pence,
      type,
      source: 'user',
      seenOn: today,
      validTo,
      createdAt,
    });
  });
}

/** "Still this price": records it again as the user's own, seen today. */
export async function confirmPrice({ product, price }: Pick<Quote, 'product' | 'price'>): Promise<void> {
  await db.prices.add({
    ...price,
    id: newId(),
    productId: product.id,
    source: 'user',
    seenOn: localDate(),
    createdAt: Date.now(),
  });
}

/** Removes a product the user added by mistake. */
export async function removeProduct(id: string): Promise<void> {
  await db.products.update(id, { deletedAt: Date.now(), updatedAt: Date.now() });
}

/** Keeps a product for an item at a store until the user changes it. Null goes back to the cheapest. */
export async function chooseProduct(storeId: string, itemKey: string, productId: string | null): Promise<void> {
  await db.productChoices.put({ storeId, itemKey, productId, updatedAt: Date.now() });
}
