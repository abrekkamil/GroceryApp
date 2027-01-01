import type { FoundFile } from './found';
import { ingredientById } from './ingredients';
import type { Price, Product } from './pricing';
import { FIRENZE_PRODUCTS } from './unicoopFirenzeProducts';

const STORE = 'unicoop-firenze';
/** Prices and choices the user saved refer to these ids, so they stay as they are. */
const idOf = (code: string) => `test-${STORE}-${code}`;

export const UNICOOP_FIRENZE: Product[] = FIRENZE_PRODUCTS.map(([itemKey, code, name, size, pack, more]) => {
  const { base, count } = ingredientById.get(itemKey)!;
  const loose = size === 'loose';
  // Lemons are counted on the list but weighed at the till.
  const weighed = loose && base === 'piece' && count;
  return {
    id: idOf(code),
    storeId: STORE,
    itemKey,
    name: `${name}, ${loose ? 'per kg' : pack}`,
    ownBrand: !more?.brand,
    packSize: loose ? null : size,
    packUnit: weighed ? 'g' : base,
    loose,
    ...(weighed ? { gPerPiece: count.g } : {}),
    updatedAt: 0,
    deletedAt: null,
  };
});

/** They follow the normal rules for online prices, so they stop being used after 14 days. */
export const pricesIn = (found: FoundFile | null): Price[] =>
  Object.entries(found?.prices ?? {}).flatMap(([code, { seen, normal, offer }]) => {
    const price = (type: Price['type'], pence: number): Price => ({
      id: `${idOf(code)}-${type}`, productId: idOf(code), pence, type,
      source: 'online', seenOn: seen, validTo: null, createdAt: 0,
    });
    return offer ? [price('normal', normal), price('offer', offer)] : [price('normal', normal)];
  });
