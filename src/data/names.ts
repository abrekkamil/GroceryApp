import type { ListLine } from '../domain/combine';
import { ingredientById, INGREDIENTS } from '../domain/ingredients';
import { itemKeyOf } from '../domain/home';
import { nameKey } from '../domain/match';
import { parseLine, parseRecipeText } from '../domain/parse';
import type { AisleId, BaseUnit, Unit } from '../domain/types';
import { baseFor, convert } from '../domain/units';
import { db, newId } from './db';
import { putStock } from './home';
import { loadIngredients } from './store';

export async function addIngredientName(name: string, ingredientId: string): Promise<void> {
  await db.ingredientNames.add({
    id: newId(),
    name,
    ingredientId,
    updatedAt: Date.now(),
    deletedAt: null,
  });
  await readAgain();
}

export async function addIngredient(input: {
  en: string;
  it: string;
  aisle: AisleId;
  base: BaseUnit;
  cupboard: boolean;
}): Promise<string> {
  const id = `own-${newId()}`;
  const en = input.en.trim();
  await db.ingredients.add({
    ...input,
    id,
    en,
    it: input.it.trim() || en,
    updatedAt: Date.now(),
    deletedAt: null,
  });
  await readAgain();
  return id;
}

/** Whether the user says where it goes in the shop. The app knows that of its own products. */
export const choosesAisle = (line: Pick<ListLine, 'ingredientId'>): boolean =>
  !line.ingredientId || !ingredientById.has(line.ingredientId);

/** Puts something in the section the user chose, now and whenever it is typed again. */
export async function chooseAisle(line: Pick<ListLine, 'ingredientId' | 'nameEn' | 'unit'>, aisle: AisleId): Promise<void> {
  if (!choosesAisle(line)) return;
  if (line.ingredientId) {
    await db.ingredients.update(line.ingredientId, { aisle, updatedAt: Date.now() });
    return;
  }
  // "Dulse, dried" is dulse.
  const en = line.nameEn.split(/[,(]/)[0]!.trim() || line.nameEn;
  const id = await addIngredient({
    en: en.charAt(0).toUpperCase() + en.slice(1),
    it: '',
    aisle,
    base: baseFor(line.unit),
    cupboard: false,
  });
  if (nameKey(line.nameEn) !== nameKey(en)) await addIngredientName(line.nameEn, id);
}

export async function removeIngredientName(id: string): Promise<void> {
  await db.ingredientNames.update(id, { deletedAt: Date.now(), updatedAt: Date.now() });
  await readAgain();
}

export async function removeIngredient(id: string): Promise<void> {
  await db.ingredients.update(id, { deletedAt: Date.now(), updatedAt: Date.now() });
  await readAgain();
}

/** Reads everything saved again after the known names have changed. */
export async function readAgain(): Promise<void> {
  const { matcher, byId } = await loadIngredients();
  const ids = (list: { ingredientId: string | null }[]) => list.map((i) => i.ingredientId).join();

  /** Where something saved under an unknown name belongs now, or null if it is still unknown. */
  const placeFor = (itemKey: string, unit: Unit | null) => {
    if (!itemKey.startsWith('name=')) return null;
    const name = itemKey.slice('name='.length);
    const line = parseLine(unit === null ? name : `1 ${unit === 'piece' ? '' : unit} ${name}`, matcher);
    return byId.get(line.ingredientId ?? '') ?? null;
  };
  const splitKey = (key: string) => {
    const itemKey = itemKeyOf(key);
    const unit = key.slice(itemKey.length + 1);
    return { itemKey, unit: unit === 'none' ? null : (unit as Unit) };
  };

  await db.transaction('rw', db.tables, async () => {
    for (const recipe of await db.recipes.toArray()) {
      const old = await db.recipeItems.where('recipeId').equals(recipe.id).sortBy('position');
      const fresh = parseRecipeText(recipe.ingredientsText, matcher);
      if (ids(old) === ids(fresh)) continue;
      await db.recipeItems.bulkDelete(old.map((i) => i.id));
      await db.recipeItems.bulkAdd(
        fresh.map((parsed, position) => ({ ...parsed, id: newId(), recipeId: recipe.id, position })),
      );
    }
    await db.listItems.toCollection().modify((row) => {
      Object.assign(row, parseLine(row.text, matcher));
    });

    // Food at home, ticks and prices follow the name to its new place.
    const now = Date.now();
    for (const item of await db.stock.filter((s) => !s.deletedAt).toArray()) {
      const { itemKey, unit } = splitKey(item.key);
      const ingredient = placeFor(itemKey, unit);
      if (!ingredient) continue;
      const moved = item.amount !== null && unit ? convert(item.amount, unit, ingredient) : null;
      const key = `${ingredient.id}:${moved?.unit ?? 'none'}`;
      await putStock({
        key,
        ingredientId: ingredient.id,
        name: ingredient.en,
        amount: moved?.amount ?? null,
        unit: moved?.unit ?? null,
      });
      const there = await db.stock.get(key);
      if (item.useBy && (!there?.useBy || item.useBy < there.useBy)) await db.stock.update(key, { useBy: item.useBy });
      await db.stock.update(item.key, { amount: 0, useBy: null, deletedAt: now, updatedAt: now });
    }

    for (const status of await db.listStatus.filter((s) => s.state !== 'none').toArray()) {
      const { itemKey, unit } = splitKey(status.key);
      const ingredient = placeFor(itemKey, unit);
      if (!ingredient) continue;
      const moved = unit ? convert(status.amount ?? 1, unit, ingredient) : null;
      const key = `${ingredient.id}:${moved?.unit ?? 'none'}`;
      const there = await db.listStatus.get([status.week, key]);
      if (!there || there.state === 'none') {
        await db.listStatus.put({
          ...status,
          key,
          amount: status.amount === null || !moved ? status.amount : moved.amount,
          updatedAt: now,
        });
      }
      await db.listStatus.put({ ...status, state: 'none', amount: null, updatedAt: now });
    }

    for (const item of await db.detailed.toArray()) {
      const ingredient = placeFor(item.itemKey, null);
      if (!ingredient) continue;
      const there = await db.detailed.get([item.week, ingredient.id]);
      if (!there) await db.detailed.put({ ...item, itemKey: ingredient.id, updatedAt: now });
      await db.detailed.put({ ...item, on: false, updatedAt: now });
    }

    for (const product of await db.products.toArray()) {
      const ingredient = placeFor(product.itemKey, product.packUnit);
      if (!ingredient) continue;
      const pack =
        product.packSize === null || product.loose ? null : convert(product.packSize, product.packUnit, ingredient);
      await db.products.update(product.id, {
        itemKey: ingredient.id,
        // A pack never counts for more pieces than it holds.
        ...(pack && {
          packUnit: pack.unit,
          packSize: pack.unit === 'piece' ? Math.max(1, Math.floor(pack.amount + 1e-9)) : pack.amount,
        }),
        updatedAt: now,
      });
    }
    for (const choice of await db.productChoices.toArray()) {
      const product = choice.productId ? await db.products.get(choice.productId) : undefined;
      if (!product || product.itemKey === choice.itemKey || !choice.itemKey.startsWith('name=')) continue;
      await db.productChoices.put({ ...choice, itemKey: product.itemKey, updatedAt: now });
      await db.productChoices.put({ ...choice, productId: null, updatedAt: now });
    }
  });
}

/** Changes whenever a built-in product or one of its names does. */
function listVersion(): string {
  let hash = 0;
  for (const c of JSON.stringify(INGREDIENTS)) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) | 0;
  return `${INGREDIENTS.length}:${hash}`;
}

/** After an update that added products, reads everything saved once more. */
export async function readAgainIfListChanged(): Promise<boolean> {
  const version = listVersion();
  if ((await db.settings.get('listVersion'))?.value === version) return false;
  await readAgain();
  await db.settings.put({ key: 'listVersion', value: version });
  return true;
}
