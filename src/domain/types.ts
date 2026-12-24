/** Every ingredient is stored in exactly one of these. */
export type BaseUnit = 'g' | 'ml' | 'piece';

/** Units a recipe line can use. The second row has no fixed size, so it is only
 *  converted when the ingredient says what one of them weighs. */
export type Unit =
  | BaseUnit
  | 'kg' | 'etto' | 'oz' | 'lb' | 'cl' | 'dl' | 'l' | 'pint' | 'tsp' | 'tbsp'
  | 'tin' | 'pack' | 'clove' | 'bulb' | 'head' | 'slice' | 'stick' | 'bunch' | 'sprig' | 'leaf'
  | 'cup' | 'glass' | 'handful';

export type AisleId =
  | 'fruit-veg' | 'meat-fish' | 'dairy-eggs' | 'bakery' | 'pasta-rice' | 'tins-jars'
  | 'baking' | 'snacks' | 'oils-spices' | 'frozen' | 'drinks' | 'household' | 'other';

export interface Ingredient {
  id: string;
  en: string;
  it: string;
  /** Other names in either language. */
  names: string[];
  aisle: AisleId;
  base: BaseUnit;
  cupboard: boolean;
  /** What one of the things people count weighs, in grams: an onion, a clove of garlic. */
  count?: { unit: Unit; g: number };
  /** Grams in one millilitre, for spoons and jugs. */
  gPerMl?: number;
  /** Size of a tin, pack, bunch and so on, in the base unit. */
  per?: Partial<Record<Unit, number>>;
  /** Never put on the list, such as water. */
  ignore?: boolean;
  /** The plain thing it is a kind of: "apple" for Gala apples. */
  kindOf?: string;
  /** What to call it next to the other kinds: "Gala". */
  short?: string;
}

export interface ParsedLine {
  /** The text this was read from. */
  text: string;
  /** Null when the recipe gives no quantity, such as "Sale q.b." */
  amount: number | null;
  unit: Unit | null;
  /** The ingredient as written, without the amount. */
  name: string;
  /** Null when the name is not in the ingredient list. */
  ingredientId: string | null;
  /** A similar ingredient to offer. It is never used without the user's say-so. */
  suggestionId: string | null;
}

interface Synced {
  updatedAt: number;
  /** Kept as a marker so a deletion can reach other phones in Stage 2. */
  deletedAt: number | null;
}

export interface Recipe extends Synced {
  id: string;
  name: string;
  servings: number;
  /** Exactly what the user typed or pasted. */
  ingredientsText: string;
  /** The built-in dish it started as. */
  ideaId?: string;
}

export interface RecipeItem extends ParsedLine {
  id: string;
  recipeId: string;
  position: number;
}

export type Slot = 'lunch' | 'dinner';

export interface Meal extends Synced {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** Missing on meals planned before the app had lunches. Those count as dinner. */
  slot?: Slot;
  recipeId: string;
  servings: number;
  /** Set when the meal has been cooked. It then leaves the list. */
  cookedAt?: number | null;
  /** What cooking took from home, so it can be undone exactly. */
  used?: { key: string; amount: number }[];
}

export interface ManualItem extends ParsedLine, Synced {
  id: string;
  /** The Monday of the week, YYYY-MM-DD */
  week: string;
}

/**
 * "off" is a recipe's ingredient left out this week. "none" clears an earlier
 * tap. It is kept as a row so it can reach other phones.
 */
export type StatusState = 'to-buy' | 'bought' | 'at-home' | 'off' | 'none';

export interface ListStatus {
  week: string;
  key: string;
  state: StatusState;
  /** How much the list asked for when it was ticked, in the line's unit. */
  amount: number | null;
  updatedAt: number;
}

export interface CustomIngredient extends Synced {
  id: string;
  en: string;
  it: string;
  aisle: AisleId;
  base: BaseUnit;
  cupboard: boolean;
}

export interface CustomName extends Synced {
  id: string;
  name: string;
  ingredientId: string;
}

export type Country = 'UK' | 'IT';
