import { beforeAll, describe, expect, it } from 'vitest';
import { TestServer } from './server';

let server: TestServer;
let count = 0;
const person = () => server.user(`person${++count}@example.com`);
const entry = (key: string, updatedAt = 1, data: Record<string, unknown> = { key }) => ({ kind: 'recipes', key, updatedAt, data });
const read = (user: string | null, household: string) =>
  server.as<{ key: string; data: Record<string, unknown> }>(user, 'select key, data from public.entries where household_id = $1 order by seq', [household]);
const refused = /permission denied|row-level security|not_/;

beforeAll(async () => {
  server = await TestServer.start();
});

/** Two people sharing a list, and a stranger with an account of their own. */
async function setUp() {
  const [owner, member, stranger] = [await person(), await person(), await person()];
  const household = await server.call(owner, 'create_household', 'Home', 'Ana');
  const code = await server.call(owner, 'create_invite', household);
  await server.call(member, 'join_household', code, 'Ben');
  await server.push(owner, household, [entry('soup')]);
  return { owner, member, stranger, household, code };
}

describe('who can see a shared list', () => {
  it('is everyone in it', async () => {
    const { owner, member, household } = await setUp();
    expect(await read(member, household)).toHaveLength(1);
    await server.push(member, household, [entry('stew')]);
    expect((await read(owner, household)).map((r) => r.key)).toEqual(['soup', 'stew']);
  });

  it('is not a third account, which can neither read nor change it', async () => {
    const { stranger, household, owner } = await setUp();
    expect(await read(stranger, household)).toEqual([]);
    expect(await server.as(stranger, 'select * from public.entries where household_id = $1', [household])).toEqual([]);
    expect(await server.as(stranger, 'select * from public.households where id = $1', [household])).toEqual([]);
    expect(await server.as(stranger, 'select * from public.household_members where household_id = $1', [household])).toEqual([]);
    await expect(server.push(stranger, household, [entry('spam')])).rejects.toThrow(refused);
    await expect(server.push(stranger, household, [entry('soup', 99)])).rejects.toThrow(refused);
    await server.as(stranger, `update public.entries set data = '{}', updated_at = 99 where household_id = $1`, [household]);
    expect((await read(owner, household))[0]!.data).toEqual({ key: 'soup' });
  });

  it('is nobody who is not signed in', async () => {
    const { household, code } = await setUp();
    await expect(read(null, household)).rejects.toThrow(refused);
    await expect(server.push(null, household, [entry('spam')])).rejects.toThrow(refused);
    await expect(server.call(null, 'create_household', 'X', 'Y')).rejects.toThrow(refused);
    await expect(server.call(null, 'join_household', code, 'Y')).rejects.toThrow(refused);
  });

  it('cannot be widened by writing to the tables directly', async () => {
    const { stranger, member, household } = await setUp();
    const join = `insert into public.household_members (household_id, user_id, name, role) values ($1, $2, 'X', 'owner')`;
    await expect(server.as(stranger, join, [household, stranger])).rejects.toThrow(refused);
    await expect(
      server.as(member, `update public.household_members set role = 'owner' where user_id = $1`, [member]),
    ).rejects.toThrow(refused);
    await expect(server.as(member, 'select * from public.invites')).rejects.toThrow(refused);
    await expect(server.as(member, 'delete from public.entries')).rejects.toThrow(refused);
    await expect(server.as(member, 'delete from public.households')).rejects.toThrow(refused);
  });

  it('ends at once for someone who is removed, also with a code they had not used', async () => {
    const { owner, member, household } = await setUp();
    const spare = await server.call(owner, 'create_invite', household);
    await server.call(owner, 'remove_member', household, member);
    expect(await read(member, household)).toEqual([]);
    await expect(server.push(member, household, [entry('late')])).rejects.toThrow(refused);
    await expect(server.call(member, 'join_household', spare, 'Ben')).rejects.toThrow('invite_not_found');
  });

  it('does not let an entry be moved to another list', async () => {
    const { owner, household } = await setUp();
    const other = await server.call(owner, 'create_household', 'Other', 'Ana');
    await server.as(owner, 'update public.entries set household_id = $2, updated_at = 5 where household_id = $1', [household, other]);
    expect(await read(owner, other)).toEqual([]);
    expect(await read(owner, household)).toHaveLength(1);
  });
});

describe('invitations', () => {
  it('are easy to type: any case, with or without the dash', async () => {
    const { owner, household } = await setUp();
    const code = await server.call(owner, 'create_invite', household);
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
    expect(await server.call(await person(), 'join_household', ` ${code.toLowerCase().replace('-', ' ')} `, 'Cy')).toBe(household);
  });

  it('work once', async () => {
    const { stranger, member, household, code } = await setUp();
    await expect(server.call(stranger, 'join_household', code, 'Cy')).rejects.toThrow('invite_not_found');
    // Tapping the link again is harmless for the person who used it.
    expect(await server.call(member, 'join_household', code, 'Ben')).toBe(household);
  });

  it('stop after a week, and wrong ones never work', async () => {
    const { owner, stranger, household } = await setUp();
    const code = await server.call(owner, 'create_invite', household);
    await server.db.exec(`update public.invites set expires_at = now() - interval '1 minute' where used_at is null`);
    await expect(server.call(stranger, 'join_household', code, 'Cy')).rejects.toThrow('invite_not_found');
    await expect(server.call(stranger, 'join_household', 'ABCD-EFGH', 'Cy')).rejects.toThrow('invite_not_found');
    await expect(server.call(stranger, 'join_household', '', 'Cy')).rejects.toThrow('invite_not_found');
  });

  it('are not kept as readable codes', async () => {
    const { code } = await setUp();
    const { rows } = await server.db.query('select * from public.invites');
    expect(JSON.stringify(rows)).not.toContain(code.replace('-', ''));
  });

  it('and removing people are for the owner only', async () => {
    const { owner, member, stranger, household } = await setUp();
    await expect(server.call(member, 'create_invite', household)).rejects.toThrow('not_owner');
    await expect(server.call(stranger, 'create_invite', household)).rejects.toThrow('not_owner');
    await expect(server.call(member, 'remove_member', household, owner)).rejects.toThrow('not_owner');
    await expect(server.call(owner, 'remove_member', household, owner)).rejects.toThrow('not_allowed');
  });
});

describe('leaving', () => {
  const members = (user: string, household: string) =>
    server.as<{ name: string; role: string }>(user, 'select name, role from public.household_members where household_id = $1', [household]);

  it('hands the list to someone else when the owner goes', async () => {
    const { owner, member, household } = await setUp();
    await server.call(owner, 'leave_household', household);
    expect(await members(member, household)).toEqual([{ name: 'Ben', role: 'owner' }]);
    expect(await read(member, household)).toHaveLength(1);
    expect(await read(owner, household)).toEqual([]);
  });

  it('hands it over too when the owner deletes their account', async () => {
    const { owner, member, household } = await setUp();
    await server.db.query('delete from auth.users where id = $1', [owner]);
    expect(await members(member, household)).toEqual([{ name: 'Ben', role: 'owner' }]);
    await server.db.query('delete from auth.users where id = $1', [member]);
    expect((await server.db.query('select 1 from public.households where id = $1', [household])).rows).toEqual([]);
  });

  it('deletes everything when nobody is left', async () => {
    const { owner, member, household } = await setUp();
    await server.call(member, 'leave_household', household);
    await server.call(owner, 'leave_household', household);
    const { rows } = await server.db.query('select 1 from public.entries where household_id = $1', [household]);
    expect(rows).toEqual([]);
  });
});

describe('two changes to the same thing', () => {
  it('keep the later one, whichever arrives first', async () => {
    const { owner, member, household } = await setUp();
    await server.push(owner, household, [entry('soup', 20, { v: 'later' })]);
    await server.push(member, household, [entry('soup', 10, { v: 'earlier' }), entry('new', 10)]);
    const rows = await read(member, household);
    expect(rows.find((r) => r.key === 'soup')!.data).toEqual({ v: 'later' });
    expect(rows.map((r) => r.key)).toContain('new');
  });

  it('give every accepted change a new number, so no phone misses it', async () => {
    const { owner, household } = await setUp();
    const remote = server.remote(owner, household);
    const last = (await remote.pull(0)).at(-1)!.seq;
    await server.push(owner, household, [entry('soup', 30, { v: 2 })]);
    expect(await remote.pull(last)).toMatchObject([{ key: 'soup', data: { v: 2 }, updatedAt: 30 }]);
  });
});

describe('one person with several lists', () => {
  it('can share each of them with other people', async () => {
    const { owner, member, household } = await setUp();
    const party = await server.call(owner, 'create_household', 'Party', 'Ana');
    await server.push(owner, party, [entry('punch')]);
    const names = (user: string) =>
      server.as<{ name: string }>(user, 'select name from public.households order by created_at').then((rows) => rows.map((r) => r.name));
    expect(await names(owner)).toEqual(['Home', 'Party']);

    // Being in one of somebody's lists says nothing about the others.
    expect(await names(member)).toEqual(['Home']);
    expect(await read(member, party)).toEqual([]);
    await expect(server.push(member, party, [entry('spam')])).rejects.toThrow(refused);
    expect((await read(owner, household)).map((r) => r.key)).toEqual(['soup']);
    expect((await read(owner, party)).map((r) => r.key)).toEqual(['punch']);
  });

  it('can leave one and stay in the other', async () => {
    const { owner, household } = await setUp();
    const party = await server.call(owner, 'create_household', 'Party', 'Ana');
    await server.call(owner, 'leave_household', party);
    const left = await server.as<{ id: string }>(owner, 'select id from public.households');
    expect(left.map((h) => h.id)).toEqual([household]);
  });
});
