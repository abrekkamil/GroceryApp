import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import type { Entry, Remote, StampedEntry } from '../src/data/sync';

const schema = () => readFileSync('supabase/schema.sql', 'utf8');

/** What Supabase has before our own file is run: roles, users and who is asking. */
const SUPABASE = `
  create role anon; create role authenticated;
  create schema auth; grant usage on schema auth, public to anon, authenticated;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, password text);
  create function auth.uid() returns uuid language sql stable as
    $$ select (nullif(current_setting('request.jwt.claims', true), '')::json->>'sub')::uuid $$;
  -- Supabase gives everybody every right on new tables and functions, so our file has to take them away.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
  create publication supabase_realtime;
`;

type Row = Record<string, unknown>;

/** A real Postgres with the project's own tables and rules, run in memory. */
export class TestServer {
  readonly db: PGlite;
  constructor(db: PGlite) {
    this.db = db;
  }

  static async start(): Promise<TestServer> {
    const db = new PGlite();
    await db.exec(SUPABASE);
    // Twice, because the owner may paste it again after an update.
    await db.exec(schema());
    await db.exec(schema());
    return new TestServer(db);
  }

  async user(email: string, password = ''): Promise<string> {
    const { rows } = await this.db.query<{ id: string }>(
      'insert into auth.users (email, password) values ($1, $2) returning id',
      [email, password],
    );
    return rows[0]!.id;
  }

  /** Runs a query with only the rights that person has. Null is someone who is not signed in. */
  as<T = Row>(user: string | null, sql: string, values: unknown[] = []): Promise<T[]> {
    return this.db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [user ? JSON.stringify({ sub: user }) : '']);
      await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
      return (await tx.query<T>(sql, values)).rows;
    });
  }

  async call<T = string>(user: string | null, name: string, ...values: unknown[]): Promise<T> {
    const places = values.map((_, n) => `$${n + 1}`).join();
    return (await this.as<{ result: T }>(user, `select public.${name}(${places}) as result`, values))[0]!.result;
  }

  /** The same requests the app makes. */
  remote(user: string, household: string): Remote {
    return {
      pull: async (after) =>
        (
          await this.as<{ kind: string; key: string; updated_at: string; data: Row; seq: string }>(
            user,
            'select kind, key, updated_at, data, seq from public.entries where household_id = $1 and seq > $2 order by seq limit 50',
            [household, after],
          )
        ).map((r): StampedEntry => ({ ...r, updatedAt: Number(r.updated_at), seq: Number(r.seq) })),
      push: async (entries) => {
        await this.push(user, household, entries);
      },
    };
  }

  push(user: string | null, household: string, entries: Entry[]) {
    return this.as(
      user,
      `insert into public.entries (household_id, kind, key, updated_at, data)
       select $1, e->>'kind', e->>'key', (e->>'updatedAt')::bigint, e->'data' from jsonb_array_elements($2::jsonb) e
       on conflict (household_id, kind, key) do update
       set household_id = excluded.household_id, kind = excluded.kind, key = excluded.key,
           updated_at = excluded.updated_at, data = excluded.data`,
      [household, JSON.stringify(entries)],
    );
  }
}
