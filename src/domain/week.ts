import type { Meal, Slot } from './types';

/** Dates are plain YYYY-MM-DD text, so clock changes cannot move a meal. */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const asUtc = (date: string) => new Date(`${date}T00:00:00Z`);
const pad = (n: number) => String(n).padStart(2, '0');

export const localDate = (now: Date = new Date()): string =>
  `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export function addDays(date: string, days: number): string {
  const d = asUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const addWeeks = (date: string, weeks: number): string => addDays(date, weeks * 7);

/** The Monday of the week a date falls in. */
export const weekStart = (date: string): string => addDays(date, -((asUtc(date).getUTCDay() + 6) % 7));

export const daysOfWeek = (monday: string): string[] =>
  Array.from({ length: 7 }, (_, n) => addDays(monday, n));

export const dayName = (date: string): string => DAYS[asUtc(date).getUTCDay()]!;

export const shortDate = (date: string): string => {
  const d = asUtc(date);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

export function byDayAndSlot(meals: Meal[], date: string): Record<Slot, Meal[]> {
  const day = meals.filter((m) => m.date === date);
  return { lunch: day.filter((m) => m.slot === 'lunch'), dinner: day.filter((m) => m.slot !== 'lunch') };
}

export function weekLabel(monday: string): string {
  const sunday = addDays(monday, 6);
  const sameMonth = monday.slice(0, 7) === sunday.slice(0, 7);
  return `${sameMonth ? asUtc(monday).getUTCDate() : shortDate(monday)} to ${shortDate(sunday)}`;
}
