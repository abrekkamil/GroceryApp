import type { Price, Product } from '../domain/pricing';
import { learnedKey, shopName, type ReceiptRow } from '../domain/receipt';
import { priceOf, review, trusted, type Review, type ReviewItem } from '../domain/review';
import type { Country, Unit } from '../domain/types';
import { db, newId } from './db';
import { activeStores, loadIngredients, loadSettings, saveSetting } from './store';

/** A shop that has been paid for. */
export interface SavedReceipt {
  id: string;
  /** Null for a shop the app has no prices for. */
  storeId: string | null;
  shop: string;
  country: Country;
  /** YYYY-MM-DD */
  date: string;
  /** What was paid, in pence or cents. */
  pence: number;
  lines: { name: string; pence: number | null; ingredientId: string | null }[];
  updatedAt: number;
  deletedAt: number | null;
}

/** What the user taught the app about a name on a receipt. */
export interface ReceiptName {
  name: string;
  ingredientId: string;
  updatedAt: number;
}

export async function startReview(rows: ReceiptRow[], country: Country, today: string): Promise<Review> {
  const [{ matcher, byId }, names] = await Promise.all([loadIngredients(), db.receiptNames.toArray()]);
  const learned = new Map(names.filter((n) => byId.has(n.ingredientId)).map((n) => [n.name, n.ingredientId]));
  return review(rows, { id: newId(), country, today, matcher, byId, learned });
}

export const loadReceipts = async (): Promise<SavedReceipt[]> =>
  (await db.receipts.orderBy('date').reverse().toArray()).filter((r) => !r.deletedAt);

export async function sameReceipt(review: Pick<Review, 'date' | 'total' | 'storeId' | 'shop'>): Promise<boolean> {
  const shop = shopName(review.storeId, review.shop);
  return (await loadReceipts()).some((r) => r.date === review.date && r.pence === review.total && r.shop === shop);
}

/** Records the spending and the approved prices. Saving the same review again changes nothing. */
export async function saveReceipt(done: Review): Promise<void> {
  const { byId } = await loadIngredients();
  const { storeId, total } = done;
  // The sum of the items is not used instead: a line may be missing.
  if (total === null) throw new Error('A receipt needs its total.');
  const now = Date.now();
  const ready = trusted(done);

  await db.transaction('rw', [db.receipts, db.receiptNames, db.products, db.prices, db.settings], async () => {
    if (await db.receipts.get(done.id)) return;
    await db.receipts.add({
      id: done.id,
      storeId,
      shop: shopName(storeId, done.shop) || 'Shop',
      country: done.country,
      date: done.date,
      pence: total,
      lines: done.items.map((i) => ({
        name: i.text,
        pence: i.pence === null ? null : i.pence - i.discount,
        ingredientId: i.ingredientId,
      })),
      updatedAt: now,
      deletedAt: null,
    });

    for (const item of done.items) {
      const ingredient = byId.get(item.ingredientId ?? '');
      if (!ingredient || !item.save) continue;
      const name = learnedKey(item.text);
      if (name) await db.receiptNames.put({ name, ingredientId: ingredient.id, updatedAt: now });

      const found = storeId && ready ? priceOf(item, byId) : null;
      if (!storeId || !found) continue;
      const { normal, reduced, ...pack } = found;
      const productId = await productFor({
        ...pack,
        storeId,
        itemKey: ingredient.id,
        name: productName(item, pack.loose),
        ownBrand: item.ownBrand,
        ...(pack.loose && ingredient.base === 'piece' && ingredient.count ? { gPerPiece: ingredient.count.g } : {}),
      });
      const price = { productId, source: 'user' as const, seenOn: done.date, validTo: null, receiptId: done.id };
      await addPrice({ ...price, pence: normal, type: 'normal' });
      if (reduced) await addPrice({ ...price, ...reduced });
    }

    // Its prices would not be seen otherwise.
    const settings = await loadSettings();
    const { all } = activeStores({ ...settings, country: done.country });
    if (storeId && !all.includes(storeId)) {
      await saveSetting('stores', { ...settings.stores, [done.country]: [...all, storeId] });
    }
  });
}

/** Tills print in capitals. "PASSATA MUTTI 700G" becomes "Passata mutti 700g". */
function productName({ text }: ReviewItem, loose: boolean): string {
  const lower = text.toLowerCase();
  return `${lower.charAt(0).toUpperCase()}${lower.slice(1)}${loose ? ', per kg' : ''}`;
}

type NewProduct = Omit<Product, 'id' | 'updatedAt' | 'deletedAt'> & { packUnit: Unit };

/** The product bought before under the same name and size, or a new one. */
async function productFor(input: NewProduct): Promise<string> {
  const known = await db.products.where('[storeId+itemKey]').equals([input.storeId, input.itemKey]).toArray();
  const same = known.find(
    (p) =>
      !p.deletedAt &&
      p.name === input.name &&
      p.packSize === input.packSize &&
      p.packUnit === input.packUnit &&
      p.loose === input.loose,
  );
  if (same) return same.id;
  const id = newId();
  await db.products.add({ ...input, id, updatedAt: Date.now(), deletedAt: null });
  return id;
}

async function addPrice(price: Omit<Price, 'id' | 'createdAt'>): Promise<void> {
  const earlier = await db.prices.where('productId').equals(price.productId).toArray();
  const createdAt = Math.max(Date.now(), ...earlier.map((p) => p.createdAt + 1));
  await db.prices.add({ ...price, id: newId(), createdAt });
}

/** Its prices stop counting too. They are kept, as every price is, but no longer read. */
export async function deleteReceipt(id: string): Promise<void> {
  await db.receipts.update(id, { deletedAt: Date.now(), updatedAt: Date.now() });
}
