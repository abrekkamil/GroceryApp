import type { ReceiptRow } from '../domain/receipt';
import type { Review } from '../domain/review';

export interface Draft {
  name: string;
  servings: number;
  text: string;
}

/** Typing survives a phone call or a tap on another tab. */
const draftKey = (id: string | null) => `shopping-list:draft:${id ?? 'new'}`;

export function readDraft(id: string | null): Draft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey(id)) ?? 'null') as Partial<Draft> | null;
    if (!draft || typeof draft.name !== 'string' || typeof draft.text !== 'string') return null;
    return { name: draft.name, text: draft.text, servings: Number(draft.servings) || 4 };
  } catch {
    return null;
  }
}

export const saveDraft = (id: string | null, draft: Draft): void =>
  localStorage.setItem(draftKey(id), JSON.stringify(draft));

export const clearDraft = (id: string | null): void => localStorage.removeItem(draftKey(id));

/** Opens the editor with a name filled in, unless a recipe is already half written. */
export function writeRecipe(name: string): void {
  const draft = readDraft(null);
  if (!draft?.text.trim()) saveDraft(null, { servings: 4, text: '', ...draft, name: name.trim() });
  window.location.hash = '#/recipes/new';
}

/** A receipt being checked. Phones may close the app while the camera is open. */
export interface ReceiptDraft {
  /** The text of the photo, never the photo itself. */
  rows: ReceiptRow[];
  review: Review;
}

const RECEIPT_KEY = 'shopping-list:receipt';

export function readReceiptDraft(): ReceiptDraft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(RECEIPT_KEY) ?? 'null') as Partial<ReceiptDraft> | null;
    return Array.isArray(draft?.rows) && Array.isArray(draft.review?.items) ? (draft as ReceiptDraft) : null;
  } catch {
    return null;
  }
}

export const saveReceiptDraft = ({ rows, review }: ReceiptDraft): void =>
  localStorage.setItem(
    RECEIPT_KEY,
    JSON.stringify({ rows: rows.map(({ text, again }) => ({ text, again })), review }),
  );

export const clearReceiptDraft = (): void => localStorage.removeItem(RECEIPT_KEY);
