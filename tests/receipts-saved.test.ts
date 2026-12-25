import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportBackup, importBackup } from '../src/data/backup';
import { db } from '../src/data/db';
import { loadPrices, setPrice } from '../src/data/prices';
import { deleteReceipt, loadReceipts, sameReceipt, saveReceipt, startReview } from '../src/data/receipts';
import type { Review } from '../src/domain/review';
import { activeStores, addManualItems, loadIngredients, loadSettings, loadWeek } from '../src/data/store';

const TODAY = '2026-12-24';
const TEXT = `UNICOOP FIRENZE
BANANE     1,24
0,826 kg x 1,50 €/kg
PASSATA MUTTI 700G     3,18
2 x 1,59
SHOPPER BIO     0,10
TOTALE     4,52
24/12/2026`;
const rows = (text: string) => text.split('\n').map((t) => ({ text: t }));
const review = (text = TEXT): Promise<Review> => startReview(rows(text), 'IT', TODAY);
const cost = async (itemKey: string, amount: number, unit: 'g' | 'piece' = 'g', store = 'unicoop-firenze') =>
  (await loadPrices(TODAY)).quote(store, { itemKey, amount, unit })?.cost ?? null;

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('checking a receipt', () => {
  it('is ready to save known products, and asks about the others', async () => {
    const r = await review();
    expect(r).toMatchObject({ storeId: 'unicoop-firenze', country: 'IT', date: TODAY, total: 452 });
    expect(r.items.map((i) => [i.ingredientId, i.suggestionId, i.save])).toEqual([
      ['banana', null, true], [null, 'passata', false], [null, null, false],
    ]);
  });

  it('never prepares a doubtful price for saving', async () => {
    const r = await review('COOP\nBANANE     4%     124\nTOTALE     9,99');
    expect(r.items[0]).toMatchObject({ ingredientId: 'banana', doubt: true, save: false });
  });

  it('uses today and the chosen country when the receipt does not say', async () => {
    expect(await startReview(rows('PANE   1,30'), 'UK', TODAY)).toMatchObject({ date: TODAY, country: 'UK', storeId: null });
  });
});

describe('saving a receipt', () => {
  it('records the spending, and only the prices that were approved', async () => {
    await saveReceipt(await review());
    expect(await loadReceipts()).toMatchObject([{ storeId: 'unicoop-firenze', shop: 'Unicoop Firenze', date: TODAY, pence: 452, country: 'IT' }]);
    expect((await loadReceipts())[0]!.lines).toHaveLength(3);
    expect(await cost('banana', 1000)).toBe(150);
    expect(await db.prices.count()).toBe(1);
  });

  it('remembers a product the user chose, for the next receipt', async () => {
    const r = await review();
    r.items[1] = { ...r.items[1]!, ingredientId: 'passata', save: true };
    await saveReceipt(r);
    expect(await cost('passata', 700)).toBe(159);
    expect((await review()).items[1]).toMatchObject({ ingredientId: 'passata', save: true });
  });

  it('needs the total, because the items alone may be missing a line', async () => {
    await expect(saveReceipt(await review('COOP\nBANANE     1,24'))).rejects.toThrow(/total/);
    expect(await loadReceipts()).toEqual([]);
  });

  it('is saved once, however often the button is tapped', async () => {
    const r = await review();
    await Promise.all([saveReceipt(r), saveReceipt(r)]);
    expect(await db.receipts.count()).toBe(1);
    expect(await db.prices.count()).toBe(1);
  });

  it('notices a receipt that is already there', async () => {
    const r = await review();
    expect(await sameReceipt(r)).toBe(false);
    await saveReceipt(r);
    expect(await sameReceipt(await review())).toBe(true);
    expect(await sameReceipt(await review(TEXT.replace('4,52', '4,53')))).toBe(false);
  });

  it('dates the price by the receipt, so an old receipt never replaces a newer price', async () => {
    await setPrice({ storeId: 'unicoop-firenze', itemKey: 'banana', name: 'Banana', pence: 180, packSize: null, packUnit: 'g', loose: true, type: 'normal', validTo: null }, '2026-12-23');
    await saveReceipt(await review(TEXT.replace('24/12/2026', '10/12/2026')));
    const quote = (await loadPrices(TODAY)).offers('unicoop-firenze', { itemKey: 'banana', amount: 1000, unit: 'g' });
    expect(quote.map((q) => [q.price.pence, q.price.seenOn])).toContainEqual([180, '2026-12-23']);
    const saved = (await db.prices.toArray()).find((p) => p.receiptId);
    expect(saved).toMatchObject({ seenOn: '2026-12-10', source: 'user' });
  });

  it('prices loose fruit that the list counts in pieces', async () => {
    await saveReceipt(await review('COOP\nLIMONI     1,25\n0,500 kg x 2,50 €/kg\nTOTALE   1,25'));
    // The list already takes one lemon as 100 g or so.
    const grams = (await loadIngredients()).byId.get('lemon')!.count!.g;
    expect(await cost('lemon', 2, 'piece', 'coop')).toBe(Math.round((2 * grams * 250) / 1000));
  });

  it('adds a shop the user had not turned on, so its prices are seen', async () => {
    expect(activeStores({ ...(await loadSettings()), country: 'IT' }).all).not.toContain('carrefour-express');
    await saveReceipt(await review(TEXT.replace('UNICOOP FIRENZE', 'CARREFOUR EXPRESS')));
    expect(activeStores({ ...(await loadSettings()), country: 'IT' }).all).toContain('carrefour-express');
    expect(await cost('banana', 1000, 'g', 'carrefour-express')).toBe(150);
  });

  it('keeps only the spending from a shop the app has no prices for', async () => {
    const r = await review(TEXT.replace('UNICOOP FIRENZE', 'WAITROSE'));
    await saveReceipt(r);
    expect(await loadReceipts()).toMatchObject([{ storeId: null, shop: 'Waitrose', pence: 452 }]);
    expect(await db.prices.count()).toBe(0);
  });

  it('shows the price on the shopping list', async () => {
    await saveReceipt(await review());
    await addManualItems('2026-12-21', '2 kg bananas');
    const [line] = (await loadWeek('2026-12-21')).lines;
    expect(await cost('banana', line!.amount!)).toBe(300);
  });
});

describe('a receipt saved by mistake', () => {
  it('takes its prices away with it, and no others', async () => {
    await setPrice({ storeId: 'unicoop-firenze', itemKey: 'butter', name: 'Butter', pence: 250, packSize: 250, packUnit: 'g', loose: false, type: 'normal', validTo: null }, TODAY);
    await saveReceipt(await review());
    const [saved] = await loadReceipts();
    await deleteReceipt(saved!.id);
    expect(await loadReceipts()).toEqual([]);
    expect(await cost('banana', 1000)).not.toBe(150);
    expect(await cost('butter', 250)).toBe(250);
  });
});

describe('backups with receipts', () => {
  it('bring back the receipts, their prices and the names that were learned', async () => {
    const r = await review();
    r.items[1] = { ...r.items[1]!, ingredientId: 'passata', save: true };
    await saveReceipt(r);
    const file = JSON.stringify(await exportBackup());
    await Promise.all(db.tables.map((t) => t.clear()));
    await importBackup(file);
    expect(await loadReceipts()).toHaveLength(1);
    expect(await cost('passata', 700)).toBe(159);
    expect((await review()).items[1]!.ingredientId).toBe('passata');
    await expect(importBackup(file.replace('"pence":452', '"pence":"lots"'))).rejects.toThrow(/backup/i);
  });
});
