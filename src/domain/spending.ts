import type { Country } from './types';
import { addDays, addWeeks, weekStart } from './week';

interface Spent {
  date: string;
  pence: number;
  country: Country;
}

export interface Spending {
  week: number;
  lastWeek: number;
  month: number;
  lastMonth: number;
  /** The last eight weeks, oldest first. */
  weeks: { start: string; pence: number }[];
}

const WEEKS = 8;

/** Totals in one currency. Weeks start on Monday, as in the week plan. */
export function spending(receipts: Spent[], country: Country, today: string): Spending {
  const mine = receipts.filter((r) => r.country === country);
  const sum = (pick: (date: string) => boolean) => mine.filter((r) => pick(r.date)).reduce((n, r) => n + r.pence, 0);

  const thisWeek = weekStart(today);
  const month = today.slice(0, 7);
  const before = addDays(`${month}-01`, -1).slice(0, 7);
  const weeks = Array.from({ length: WEEKS }, (_, n) => {
    const start = addWeeks(thisWeek, n - WEEKS + 1);
    return { start, pence: sum((date) => weekStart(date) === start) };
  });
  return {
    week: weeks.at(-1)!.pence,
    lastWeek: weeks.at(-2)!.pence,
    month: sum((date) => date.startsWith(month)),
    lastMonth: sum((date) => date.startsWith(before)),
    weeks,
  };
}
