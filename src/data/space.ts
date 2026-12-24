/**
 * Which list this phone shows: its own, or one of those in the person's
 * account. Each has its own database, so they never mix, and another one can be
 * opened without a signal.
 */
export interface Space {
  /** The shared household. */
  id: string;
  name: string;
}

const KEY = 'shopping-list:space';
const LISTS = 'shopping-list:lists';

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function asSpace(value: unknown): Space | null {
  const space = value as Partial<Space> | null;
  return typeof space?.id === 'string' && space.id ? { id: space.id, name: String(space.name ?? '') } : null;
}

export const currentSpace = (): Space | null => asSpace(read(KEY));

/** The lists of the account that are kept on this phone, also the one that is open. */
export function listsHere(): Space[] {
  const saved = read(LISTS);
  const lists = Array.isArray(saved) ? saved.flatMap((s) => asSpace(s) ?? []) : [];
  const open = currentSpace();
  return open && !lists.some((l) => l.id === open.id) ? [...lists, open] : lists;
}

/** After its database is gone. */
export function forgetList(id: string): void {
  localStorage.setItem(LISTS, JSON.stringify(listsHere().filter((l) => l.id !== id)));
  if (currentSpace()?.id === id) localStorage.removeItem(KEY);
}

/** Starts the page again when another tab opens or closes a shared list. */
export function followOtherTabs(opened: Space | null): void {
  window.addEventListener('storage', () => {
    if (currentSpace()?.id !== opened?.id) window.location.reload();
  });
}

/** Opens a list from the next start on. Null is the phone's own. */
export function setSpace(space: Space | null): void {
  const lists = listsHere();
  const known = space && lists.some((l) => l.id === space.id);
  localStorage.setItem(
    LISTS,
    JSON.stringify(space && !known ? [...lists, space] : lists.map((l) => (l.id === space?.id ? space : l))),
  );
  if (space) localStorage.setItem(KEY, JSON.stringify(space));
  else localStorage.removeItem(KEY);
}

export const databaseName = (space: Space | null): string => (space ? `shopping-list-${space.id}` : 'shopping-list');
