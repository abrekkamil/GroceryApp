import { openOwn, openSpace, type Bring } from './household';
import { sendAll } from './live';
import type { Space } from './space';

/** The other database is read from the start, so nothing of the old one stays on the screen. */
export function startAgain(hash = '#/list'): void {
  window.location.hash = hash;
  window.location.reload();
}

export const changes = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`;

/** Opens another list, or the phone's own with null. False when the user would rather wait. */
export async function switchTo(list: Space | null, bring: Bring = 'nothing', hash?: string): Promise<boolean> {
  const left = await sendAll();
  const question = `${changes(left)} made here could not be sent yet. They stay on this phone and are sent when you open this list again. Change list now?`;
  if (left > 0 && !window.confirm(question)) return false;
  if (list) await openSpace(list, bring);
  else openOwn();
  startAgain(hash);
  return true;
}
