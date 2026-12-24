import { liveQuery } from 'dexie';
import { useSyncExternalStore } from 'react';
import { explain, households, isOffline, me, remoteFor, watch, type Household } from './cloud';
import { openedSpace as space } from './db';
import { currentSpace, followOtherTabs, setSpace } from './space';
import { syncOnce, waiting } from './sync';

export interface Sharing {
  state: 'starting' | 'up-to-date' | 'no-signal' | 'signed-out' | 'removed' | 'error';
  /** Changes made here that the others have not been sent. */
  waiting: number;
  message: string;
  /** The list that is open. */
  household: Household | null;
  /** All of the person's lists. Null until the server has said. */
  lists: Household[] | null;
}

let now: Sharing = { state: 'starting', waiting: 0, message: '', household: null, lists: null };
const listeners = new Set<() => void>();
const set = (change: Partial<Sharing>) => {
  now = { ...now, ...change };
  listeners.forEach((l) => l());
};

/** How sharing is going. Apart from `lists`, it only means something while a shared list is open. */
export const useSharing = (): Sharing =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => now,
  );

/** For the rare case that the live connection drops without a word. */
const EVERY = 30_000;
/** Who is in the list changes seldom, so it is asked for less often. */
const PEOPLE_EVERY = 60_000;

let running: Promise<void> | null = null;
let again = false;
let stopped = false;
let watching = false;
let peopleAt = 0;

/** Shares changes now. While it runs, another call only makes it run once more. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = share().finally(() => (running = null));
  return running;
}

/** Sends what it can, but does not wait long for a bad signal. Returns how many changes are still only here. */
export async function sendAll(): Promise<number> {
  if (!space) return 0;
  await Promise.race([syncNow(), new Promise((done) => setTimeout(done, 8000))]);
  return waiting();
}

/** Before the shared list is taken off this phone. */
export async function stopSharing(): Promise<void> {
  stopped = true;
  await Promise.race([running, new Promise((done) => setTimeout(done, 3000))]);
}

async function share(): Promise<void> {
  if (!space || stopped || now.state === 'removed') return;
  if (!navigator.onLine) {
    set({ state: 'no-signal' });
    return;
  }
  try {
    do {
      again = false;
      if (!(await me())) {
        set({ state: 'signed-out' });
        return;
      }
      if (!now.household || Date.now() - peopleAt > PEOPLE_EVERY) await loadPeople();
      if ((now as Sharing).state === 'removed') return;
      await syncOnce(remoteFor(space.id));
      set({ state: 'up-to-date', message: '' });
      if (!watching) {
        watching = true;
        await watch(space.id, () => void syncNow());
      }
    } while (again && !stopped);
  } catch (error) {
    // Refused by the access rules: perhaps no longer in the list.
    if ((error as { code?: string }).code === '42501') await loadPeople().catch(() => undefined);
    if ((now as Sharing).state !== 'removed') {
      set(isOffline(error) ? { state: 'no-signal', message: '' } : { state: 'error', message: explain(error) });
    }
    // Something changed, or the signal came back, while this was failing.
    if (again) setTimeout(() => void syncNow(), 1000);
  }
}

/** Asks for the person's lists and who is in them, and so whether they are still in this one. */
export async function loadPeople(): Promise<Household[]> {
  const lists = await households();
  set({ lists });
  if (!space) return lists;
  const { id } = space;
  const household = lists.find((h) => h.id === id) ?? null;
  peopleAt = Date.now();
  const saved = currentSpace();
  if (household && saved?.id === id && saved.name !== household.name) setSpace({ id, name: household.name });
  set(household ? { household } : { household: null, state: 'removed' });
  return lists;
}

/** Keeps a shared list up to date for as long as the app is open. */
export function startSharing(): void {
  followOtherTabs(space);
  if (!space) return;
  // Watches the phone's own storage, so no screen has to say that it changed something.
  liveQuery(() => waiting()).subscribe({
    next: (count) => {
      set({ waiting: count });
      if (count > 0) setTimeout(() => void syncNow(), 200);
    },
    error: () => undefined,
  });
  const ifVisible = () => document.visibilityState === 'visible' && void syncNow();
  window.addEventListener('online', ifVisible);
  window.addEventListener('focus', ifVisible);
  window.addEventListener('offline', () => set({ state: 'no-signal' }));
  document.addEventListener('visibilitychange', ifVisible);
  setInterval(ifVisible, EVERY);
  void syncNow();
}
