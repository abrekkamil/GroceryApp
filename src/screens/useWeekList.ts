import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { loadPrices } from '../data/prices';
import { activeStores, loadIngredients, loadWeek, type Settings } from '../data/store';
import { buildWeekList } from '../domain/rows';

/** The week's list with prices at the chosen store. Undefined until it is loaded. */
export function useWeekList(week: string, settings: Settings) {
  const { current, all } = activeStores(settings);
  const data = useLiveQuery(async () => ({ week, ...(await loadWeek(week)) }), [week]);
  const prices = useLiveQuery(() => loadPrices());
  const ingredients = useLiveQuery(loadIngredients);
  const storeKey = all.join();

  return useMemo(() => {
    if (!data || data.week !== week || !prices || !ingredients) return undefined;
    const storeIds = storeKey.split(',');
    return {
      ...buildWeekList({ ...data, prices, storeId: current, storeIds }),
      prices,
      ingredients,
      storeId: current,
      storeIds,
    };
  }, [data, prices, ingredients, week, current, storeKey]);
}

export type ShownList = NonNullable<ReturnType<typeof useWeekList>>;
