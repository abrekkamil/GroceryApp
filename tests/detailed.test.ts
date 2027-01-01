import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/data/db';
import { fetchFound } from '../src/data/found';
import { setPrice, showsDetailed } from '../src/data/prices';
import { deleteReceipt, loadReceipts, saveReceipt, startReview } from '../src/data/receipts';
import { saveSetting, turnStore } from '../src/data/store';

const TODAY = '2026-12-24';
const FILE = readFileSync('tests/fixtures/unicoop-firenze.json', 'utf8');

const typed = (storeId: string, day = TODAY) =>
  setPrice({
    storeId, itemKey: 'rocket', name: 'Rocket', pence: 90, packSize: 60, packUnit: 'g', loose: false, type: 'normal', validTo: null,
  }, day);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('whether there is a detailed list', () => {
  it('has none in the UK, where the online prices were found a single time', async () => {
    expect(await showsDetailed(TODAY)).toBe(false);
  });

  it('has one as soon as the user types a price at a store they use', async () => {
    await typed('tesco');
    expect(await showsDetailed(TODAY)).toBe(true);
  });

  it('does not count a price at a store that is turned off, or in the other country', async () => {
    await typed('tesco');
    await turnStore('UK', 'tesco', false);
    expect(await showsDetailed(TODAY)).toBe(false);
    await turnStore('UK', 'tesco', true);
    await saveSetting('country', 'IT');
    expect(await showsDetailed(TODAY)).toBe(false);
  });

  it('keeps it when the prices of the user get old, as they are still used', async () => {
    await typed('tesco');
    expect(await showsDetailed('2027-06-01')).toBe(true);
  });

  it('has one once a receipt is saved, and none when that receipt is deleted', async () => {
    const text = 'TESCO\nBANANAS     0.95\nTOTAL     0.95\n24/12/2026';
    const review = await startReview(text.split('\n').map((t) => ({ text: t })), 'UK', TODAY);
    expect(review).toMatchObject({ storeId: 'tesco', total: 95 });
    review.items[0] = { ...review.items[0]!, ingredientId: 'banana', save: true };
    await saveReceipt(review);
    expect(await showsDetailed(TODAY)).toBe(true);
    await deleteReceipt((await loadReceipts())[0]!.id);
    expect(await showsDetailed(TODAY)).toBe(false);
  });

  it('has one in Italy with Unicoop Firenze, as long as its weekly prices are fresh', async () => {
    await saveSetting('country', 'IT');
    await fetchFound(async () => new Response(FILE));
    expect(await showsDetailed(TODAY)).toBe(false);
    await turnStore('IT', 'unicoop-firenze', true);
    expect(await showsDetailed(TODAY)).toBe(true);
    expect(await showsDetailed('2027-01-20')).toBe(false);
  });

  it('does what the user chose in Settings, whatever the prices are', async () => {
    await saveSetting('detailed', 'always');
    expect(await showsDetailed(TODAY)).toBe(true);
    await typed('tesco');
    await saveSetting('detailed', 'never');
    expect(await showsDetailed(TODAY)).toBe(false);
    await saveSetting('detailed', 'auto');
    expect(await showsDetailed(TODAY)).toBe(true);
  });
});
