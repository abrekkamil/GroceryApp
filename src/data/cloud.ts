import type { SupabaseClient } from '@supabase/supabase-js';
import type { Remote } from './sync';

/**
 * The only file that talks to Supabase. The address and the publishable key come
 * from the build's settings, not from the code. That key is not a secret: what
 * protects a list is `supabase/schema.sql`. A secret key must never come here.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

/** False in a copy of the app that was built without a server. */
export const canShare = Boolean(url && key);

let client: Promise<SupabaseClient> | undefined;

/** Loaded only by people who share, so nobody else waits for it. */
const cloud = () =>
  (client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url!, key!, { auth: { storageKey: 'shopping-list:session', flowType: 'pkce' } }),
  ));

/** Throws Supabase's own error, which `explain` can put into words. */
function ok<T extends { data: unknown; error: unknown }>(answer: T): Extract<T, { error: null }>['data'] {
  if (answer.error) throw answer.error;
  return answer.data;
}

export interface Me {
  id: string;
  email: string;
}

export async function me(): Promise<Me | null> {
  const { session } = ok(await (await cloud()).auth.getSession());
  return session ? { id: session.user.id, email: session.user.email ?? '' } : null;
}

/** Returns false when an email has to be confirmed first. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const options = { emailRedirectTo: window.location.origin + window.location.pathname };
  const { session } = ok(await (await cloud()).auth.signUp({ email, password, options }));
  return session !== null;
}

export async function signIn(email: string, password: string): Promise<void> {
  ok(await (await cloud()).auth.signInWithPassword({ email, password }));
}

export async function signOut(): Promise<void> {
  // On this phone only. It works without a signal too.
  await (await cloud()).auth.signOut({ scope: 'local' });
}

export interface Member {
  id: string;
  name: string;
  role: 'owner' | 'member';
}

export interface Household {
  id: string;
  name: string;
  members: Member[];
}

/** The lists this person is in, usually one. */
export async function households(): Promise<Household[]> {
  const db = await cloud();
  const [lists, members] = await Promise.all([
    db.from('households').select('id,name').order('created_at'),
    db.from('household_members').select('household_id,user_id,name,role').order('joined_at'),
  ]);
  const people = ok(members) ?? [];
  return (ok(lists) ?? []).map(({ id, name }) => ({
    id,
    name,
    members: people.filter((m) => m.household_id === id).map((m) => ({ id: m.user_id, name: m.name, role: m.role })),
  }));
}

async function ask<T>(name: string, values: Record<string, string>): Promise<T> {
  return ok(await (await cloud()).rpc(name, values)) as T;
}

export const createHousehold = (name: string, myName: string) =>
  ask<string>('create_household', { list_name: name, my_name: myName });
export const createInvite = (household: string) => ask<string>('create_invite', { household });
export const joinHousehold = (code: string, myName: string) => ask<string>('join_household', { code, my_name: myName });
export const removeMember = (household: string, member: string) => ask<null>('remove_member', { household, member });
export const leaveHousehold = (household: string) => ask<null>('leave_household', { household });

const PER_PULL = 500;

export function remoteFor(household: string): Remote {
  return {
    async pull(after) {
      const rows = ok(
        await (await cloud())
          .from('entries')
          .select('kind,key,updated_at,data,seq')
          .eq('household_id', household)
          .gt('seq', after)
          .order('seq')
          .limit(PER_PULL)
          // Syncing tries again by itself, and says so meanwhile.
          .retry(false),
      );
      return (rows ?? []).map((r) => ({ kind: r.kind, key: r.key, updatedAt: r.updated_at, data: r.data, seq: r.seq }));
    },
    async push(entries) {
      const rows = entries.map(({ kind, key, updatedAt, data }) => ({
        household_id: household, kind, key, updated_at: updatedAt, data,
      }));
      ok(await (await cloud()).from('entries').upsert(rows, { onConflict: 'household_id,kind,key' }));
    },
  };
}

/** Calls back whenever somebody changes the list, and when the connection is there again. */
export async function watch(household: string, changed: () => void): Promise<void> {
  (await cloud())
    .channel(`entries:${household}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'entries', filter: `household_id=eq.${household}` },
      changed,
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') changed();
    });
}

const WORDS: Record<string, string> = {
  invalid_credentials: 'The email or the password is not right.',
  user_already_exists: 'There is already an account with this email. Sign in instead.',
  email_exists: 'There is already an account with this email. Sign in instead.',
  weak_password: 'Choose a stronger password, with at least 8 characters.',
  email_not_confirmed: 'Open the email you were sent and confirm your address first.',
  email_address_invalid: 'Check the email address.',
  email_address_not_authorized: 'The confirmation email could not be sent. Whoever runs this app has to change its email settings.',
  over_email_send_rate_limit: 'The confirmation email could not be sent. Whoever runs this app has to change its email settings.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes.',
  signup_disabled: 'New accounts are turned off at the moment.',
  invite_not_found: 'This code does not work. It may have been used, or be over a week old. Ask for a new one.',
  not_owner: 'Only the owner of the list can do this.',
  not_signed_in: 'Sign in again.',
  PGRST202: 'Sharing is not set up on the server yet.',
  PGRST205: 'Sharing is not set up on the server yet.',
};

type Failure = { code?: string; message?: string; name?: string; status?: number };

export const isOffline = (error: unknown): boolean =>
  !navigator.onLine ||
  /failed to fetch|load failed|networkerror|fetch failed/i.test((error as Failure)?.message ?? '') ||
  (error as Failure)?.name === 'AuthRetryableFetchError';

/** A sentence for the person using the app. */
export function explain(error: unknown): string {
  const { code = '', message = '' } = (error ?? {}) as Failure;
  if (WORDS[code] ?? WORDS[message]) return (WORDS[code] ?? WORDS[message])!;
  if (isOffline(error)) return 'There is no signal. Try again when you are online.';
  return 'Something went wrong. Try again in a moment.';
}
