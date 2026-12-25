/** Below this share of items, no store is named cheapest. */
const ENOUGH = 0.7;

export interface CompareItem {
  key: string;
  /** Cost at each store, or null where there is no price. */
  costs: Record<string, number | null>;
  /** False when the packs differ in size and nobody said how much is needed. */
  alike?: boolean;
}

export interface Comparison {
  items: number;
  /** Items with a price for the same thing at every store compared. Only these are added up. */
  shared: number;
  /** Items left out because the packs differ and the amount is not known. */
  unlike: string[];
  /** Cheapest first. */
  stores: { storeId: string; cost: number; missing: string[] }[];
  /** Stores with no price for anything on the list. They cannot be compared, and would stop the others. */
  unpriced: string[];
  /** Empty when too few items are covered to say. More than one in a tie. */
  cheapest: string[];
}

export function compareStores(items: CompareItem[], storeIds: string[]): Comparison {
  const priced = (item: CompareItem, id: string) => (item.costs[id] ?? null) !== null;
  const unpriced = storeIds.filter((id) => !items.some((item) => priced(item, id)));
  const some = storeIds.filter((id) => !unpriced.includes(id));
  // One store on its own is no comparison.
  const compared = some.length > 1 ? some : storeIds;
  const everywhere = items.filter((item) => compared.every((id) => priced(item, id)));
  const shared = everywhere.filter((item) => item.alike !== false);
  const stores = storeIds
    .map((storeId) => ({
      storeId,
      cost: shared.reduce((sum, item) => sum + (item.costs[storeId] ?? 0), 0),
      missing: items.filter((item) => !priced(item, storeId)).map((item) => item.key),
    }))
    .sort((a, b) => Number(unpriced.includes(a.storeId)) - Number(unpriced.includes(b.storeId)) || a.cost - b.cost);
  const canSay = compared.length > 1 && shared.length > 0 && shared.length >= items.length * ENOUGH;
  return {
    items: items.length,
    shared: shared.length,
    unlike: everywhere.filter((item) => item.alike === false).map((item) => item.key),
    stores,
    unpriced,
    cheapest: canSay ? stores.filter((s) => s.cost === stores[0]!.cost).map((s) => s.storeId) : [],
  };
}
