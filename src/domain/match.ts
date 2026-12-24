import type { Ingredient } from './types';

const words = (s: string) => s.trim().split(/\s+/);

/** Joining words that say nothing about which ingredient it is. */
export const CONNECTORS = new Set(
  words(`of the a an di d del dell dello della dei degli delle al all allo alla ai agli alle
         il lo la le gli i l un uno una`),
);

/** Brings plurals and spellings of one word to a single form. */
export function stem(word: string): string {
  if (word.length <= 3 || !word.endsWith('s') || /(ss|us|is)$/.test(word)) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.endsWith('aves')) return `${word.slice(0, -3)}f`;
  if (/(oes|shes|ches|xes)$/.test(word)) return word.slice(0, -2);
  return word.slice(0, -1);
}

/** Lower-case words without accents or punctuation. */
export const rawWords = (text: string): string[] =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

export const tokens = (text: string): string[] =>
  rawWords(text)
    .filter((w) => !CONNECTORS.has(w))
    .map(stem);

/** Two names with the same key are the same name. */
export const nameKey = (text: string): string => tokens(text).join(' ');

/** Sizes and preparation. These can be left over without changing what to buy.
 *  Anything else left over means the ingredient is not recognised. */
const DESCRIPTORS = new Set(
  words(`
    large small medium big little fresh freshly ripe chopped finely roughly coarsely thinly thickly
    sliced diced cubed grated crushed minced peeled trimmed halved quartered beaten melted softened
    soft cold warm hot boiling room temperature cooked uncooked raw boneless skinless skin on off
    free range organic unsalted salted good quality heaped level rounded scant generous about approx
    approximately around plus more extra for serving to serve garnish greasing dusting frying
    drizzling torn washed drained rinsed deseeded seeded pitted stoned whole unwaxed lean fat some
    no optional juice zest juiced zested each thumb sized piece floury waxy shredded toasted picked separated lightly very
    ready made thick thin cut into cubes chunks strips rings wedges fillets half
    frozen if needed your favourite needed
    fresco fresca freschi fresche grande grandi piccolo piccola piccoli piccole medio media medi
    medie maturo matura maturi mature tritato tritata tritati tritate finemente grossolanamente
    grattugiato grattugiata grattugiati affettato affettata affettati affettate tagliato tagliata
    tagliati tagliate cubetti dadini pezzetti pezzi listarelle rondelle sbucciato sbucciata
    sbucciati sbucciate pelato pelata lavato lavata lavati sgocciolato sgocciolata sgocciolati
    scolato scolati fuso ammorbidito morbido freddo fredda caldo calda tiepido tiepida bollente
    ambiente temperatura intero intera interi intere biologico biologica biologici bio non salato
    trattato trattati trattata circa colmo colmi raso rasi abbondante abbondanti per in
    succo scorza buccia spremuto fine grosso extra buono buona qualita facoltativo
    guarnire servire friggere ungere teglia disossato snocciolate snocciolati denocciolate cotto
    crudo surgelato surgelati surgelata tipo da spremere condire
  `).flatMap(tokens),
);

/** Fine for something that is sold in a tin anyway, but tinned cherry tomatoes are not fresh ones. */
const TINNED = new Set(['tinned', 'canned', 'scatola']);

export const isOnlyDescription = (text: string): boolean =>
  tokens(text).every((t) => DESCRIPTORS.has(t));

export const withoutDescription = (text: string): string =>
  tokens(text)
    .filter((t) => !DESCRIPTORS.has(t))
    .join(' ');

export interface Match {
  ingredient: Ingredient | null;
  suggestion: Ingredient | null;
}

export interface Matcher {
  match(text: string): Match;
}

export function buildMatcher(
  ingredients: Ingredient[],
  extraNames: { name: string; ingredientId: string }[] = [],
): Matcher {
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const byName = new Map<string, Ingredient>();
  let longest = 1;

  const add = (name: string, ingredient: Ingredient) => {
    const key = nameKey(name);
    if (!key) return;
    byName.set(key, ingredient);
    longest = Math.max(longest, key.split(' ').length);
  };
  for (const i of ingredients) [i.en, i.it, ...i.names].forEach((n) => add(n, i));
  // The user's own names go last, so they win.
  for (const extra of extraNames) {
    const ingredient = byId.get(extra.ingredientId);
    if (ingredient) add(extra.name, ingredient);
  }

  function longestPhrase(list: string[]): { ingredient: Ingredient; leftover: string[] } | null {
    for (let size = Math.min(longest, list.length); size > 0; size--) {
      for (let start = 0; start + size <= list.length; start++) {
        const ingredient = byName.get(list.slice(start, start + size).join(' '));
        if (ingredient) {
          const leftover = [...list.slice(0, start), ...list.slice(start + size)];
          const soldInTins = ingredient.aisle === 'tins-jars';
          return {
            ingredient,
            leftover: leftover.filter((t) => !DESCRIPTORS.has(t) && !(soldInTins && TINNED.has(t))),
          };
        }
      }
    }
    return null;
  }

  return {
    match(text) {
      const all = tokens(text);
      const exact = byName.get(all.join(' '));
      if (exact) return { ingredient: exact, suggestion: null };

      const found = longestPhrase(all);
      if (found && found.leftover.length === 0) {
        return { ingredient: found.ingredient, suggestion: null };
      }
      // Try again with sizes and preparation taken out of the middle.
      const plain = byName.get(all.filter((t) => !DESCRIPTORS.has(t)).join(' '));
      if (plain) return { ingredient: plain, suggestion: null };

      return { ingredient: null, suggestion: found?.ingredient ?? null };
    },
  };
}
