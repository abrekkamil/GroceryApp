import { CONNECTORS, rawWords, stem } from './match';

export interface Searchable {
  /** The thing's own names. A match here comes first. */
  names: string[];
  /** What it is made of. */
  ingredients: string[];
}

const read = new Map<string, string[]>();

/** Each word as written and in its single form. Remembered, as every key press needs them all. */
function both(text: string): string[] {
  let words = read.get(text);
  if (!words) {
    words = [...new Set(rawWords(text).flatMap((w) => [w, stem(w)]))];
    read.set(text, words);
  }
  return words;
}

/** How well one typed word fits: 2 for the whole word, 1 for its beginning. */
function fit(typed: string, words: string[]): number {
  const whole = stem(typed);
  if (words.includes(whole)) return 2;
  return words.some((w) => w.startsWith(typed) || w.startsWith(whole)) ? 1 : 0;
}

/**
 * Finds what the user means while they type, in either language. Every word has
 * to be found. Names beat ingredients, and whole words beat beginnings. Equally
 * good results keep their order.
 */
export function search<T>(query: string, list: T[], describe: (item: T) => Searchable): T[] {
  const all = rawWords(query);
  const main = all.filter((w) => !CONNECTORS.has(w));
  // "le" may be the start of "leek", so joining words count when there is nothing else.
  const typed = main.length > 0 ? main : all;
  if (typed.length === 0) return list;

  const scored = list.flatMap((item) => {
    const { names, ingredients } = describe(item);
    const inIngredients = ingredients.flatMap(both);
    let best = 0;
    for (const name of names) {
      const words = both(name);
      const fits = typed.map((t) => {
        const byName = fit(t, words);
        return byName > 0 ? byName * 10 : fit(t, inIngredients);
      });
      if (fits.includes(0)) continue;
      const shareOfName = Math.min(1, typed.length / rawWords(name).filter((w) => !CONNECTORS.has(w)).length);
      const named = fits.some((f) => f >= 10);
      best = Math.max(best, fits.reduce((a, b) => a + b, 0) + (named ? shareOfName : 0));
    }
    return best > 0 ? [{ item, best }] : [];
  });
  return scored.sort((a, b) => b.best - a.best).map((s) => s.item);
}
