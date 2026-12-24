import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { expect, it } from 'vitest';
import { loadWeek } from '../src/data/store';

it('keeps what was saved before the two lists existed, and starts it on the quick one', async () => {
  const old = new Dexie('shopping-list');
  old.version(3).stores({
    recipes: 'id', recipeItems: 'id, recipeId', meals: 'id, date, recipeId', listItems: 'id, week',
    listStatus: '[week+key], week', ingredients: 'id', ingredientNames: 'id, ingredientId', settings: 'key',
    products: 'id, [storeId+itemKey]', prices: 'id, productId', productChoices: '[storeId+itemKey]', stock: 'key',
    receipts: 'id, date', receiptNames: 'name',
  });
  await old.table('listItems').add({
    id: 'a', week: '2026-12-21', text: '6 eggs', name: 'eggs', amount: 6, unit: 'piece', ingredientId: 'egg',
    suggestionId: null, updatedAt: 1, deletedAt: null,
  });
  await old.table('listStatus').add({ week: '2026-12-21', key: 'egg:piece', state: 'bought', amount: 6, updatedAt: 1 });
  old.close();

  const { lines, statuses, detailed } = await loadWeek('2026-12-21');
  expect(lines.map((l) => l.nameEn)).toEqual(['Eggs']);
  expect(statuses.get('egg:piece')).toMatchObject({ state: 'bought' });
  expect(detailed.size).toBe(0);
});
