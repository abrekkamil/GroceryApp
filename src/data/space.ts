/**
 * Which copy of the data this phone shows: its own, or a list shared with
 * others. Each has its own database, so joining a shared list never mixes with
 * or replaces what was on the phone before.
 */
export interface Space {
  /** The shared household. */
  id: string;
  name: string;
}

const KEY = 'shopping-list:space';

export function currentSpace(): Space | null {
  try {
    const space = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Space> | null;
    return typeof space?.id === 'string' && space.id ? { id: space.id, name: String(space.name ?? '') } : null;
  } catch {
    return null;
  }
}

/** Starts the page again when another tab opens or closes a shared list. */
export function followOtherTabs(opened: Space | null): void {
  window.addEventListener('storage', () => {
    if (currentSpace()?.id !== opened?.id) window.location.reload();
  });
}

export function setSpace(space: Space | null): void {
  if (space) localStorage.setItem(KEY, JSON.stringify(space));
  else localStorage.removeItem(KEY);
}

export const databaseName = (space: Space | null): string => (space ? `shopping-list-${space.id}` : 'shopping-list');
