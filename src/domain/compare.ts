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
  /** Items with a price for the same thing at every store. Only these are added up. */
  shared: number;
  /** Items left out because the packs differ and the amount is not known. */
  unlike: string[];
  /** Cheapest first. */
  stores: { storeId: string; cost: number; missing: string[] }[];
  /** Empty when too few items are covered to say. More than one in a tie. */
  cheapest: string[];
}

export function compareStores(items: CompareItem[], storeIds: string[]): Comparison {
  const priced = (item: CompareItem, id: string) => (item.costs[id] ?? null) !== null;
  const everywhere = items.filter((item) => storeIds.every((id) => priced(item, id)));
  const shared = everywhere.filter((item) => item.alike !== false);
  const stores = storeIds
    .map((storeId) => ({
      storeId,
      cost: shared.reduce((sum, item) => sum + item.costs[storeId]!, 0),
      missing: items.filter((item) => !priced(item, storeId)).map((item) => item.key),
    }))
    .sort((a, b) => a.cost - b.cost);
  const canSay = storeIds.length > 1 && shared.length > 0 && shared.length >= items.length * ENOUGH;
  return {
    items: items.length,
    shared: shared.length,
    unlike: everywhere.filter((item) => item.alike === false).map((item) => item.key),
    stores,
    cheapest: canSay ? stores.filter((s) => s.cost === stores[0]!.cost).map((s) => s.storeId) : [],
  };
}
