-- Sharing for the shopping list app.
--
-- Paste this whole file into the Supabase SQL editor and press Run. Running it
-- again after an update does no harm and deletes nothing.
--
-- The app's key is public, because anyone can read the code of a web page.
-- What keeps a list private is written here: every table has row level
-- security, and only people in a household can see or change its rows.

create schema if not exists private;
grant usage on schema private to authenticated;

-- Tables ----------------------------------------------------------------------

create table if not exists public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  created_at  timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id  uuid not null references public.households on delete cascade,
  user_id       uuid not null references auth.users on delete cascade,
  name          text not null check (char_length(name) between 1 and 40),
  role          text not null default 'member' check (role in ('owner', 'member')),
  joined_at     timestamptz not null default clock_timestamp(),
  primary key (household_id, user_id)
);
create index if not exists household_members_user on public.household_members (user_id);

-- Only a fingerprint of the code is kept, so it cannot be read back.
create table if not exists public.invites (
  code_hash     text primary key,
  household_id  uuid not null references public.households on delete cascade,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '7 days',
  used_at       timestamptz,
  used_by       uuid
);

-- One row for each thing saved on a phone: a recipe, a tick, a price. "kind" is
-- the phone's table and "data" the row as the phone keeps it. "updated_at" is
-- when somebody changed it, and decides which of two changes wins. "seq" is the
-- order in which changes arrived, and tells a phone what it has not seen yet.
create sequence if not exists public.entries_seq;
create table if not exists public.entries (
  household_id  uuid not null references public.households on delete cascade,
  kind          text not null check (char_length(kind) between 1 and 40),
  key           text not null check (char_length(key) between 1 and 400),
  updated_at    bigint not null,
  data          jsonb not null check (octet_length(data::text) < 200000),
  seq           bigint not null default 0,
  primary key (household_id, kind, key)
);
create index if not exists entries_changed on public.entries (household_id, seq);

create or replace function private.stamp_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    -- An older change arriving late never replaces a newer one.
    if new.updated_at <= old.updated_at then
      return null;
    end if;
    new.household_id := old.household_id;
    new.kind := old.kind;
    new.key := old.key;
  end if;
  -- One write at a time in a household. Otherwise number 6 could be visible
  -- before number 5, and a phone that has read up to 6 would never ask for 5.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.household_id::text, 0));
  new.seq := pg_catalog.nextval('public.entries_seq');
  return new;
end $$;

drop trigger if exists entries_stamp on public.entries;
create trigger entries_stamp before insert or update on public.entries
  for each row execute function private.stamp_entry();

-- Who may see what ------------------------------------------------------------

create or replace function private.is_member(household uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = household and m.user_id = (select auth.uid())
  )
$$;

create or replace function private.is_owner(household uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = household and m.user_id = (select auth.uid()) and m.role = 'owner'
  )
$$;

alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.invites           enable row level security;
alter table public.entries           enable row level security;

revoke all on public.households, public.household_members, public.invites, public.entries from anon, authenticated;
revoke all on sequence public.entries_seq from anon, authenticated;
grant select on public.households, public.household_members to authenticated;
grant select, insert, update on public.entries to authenticated;

drop policy if exists households_read on public.households;
create policy households_read on public.households for select to authenticated
  using (private.is_member(id));

drop policy if exists members_read on public.household_members;
create policy members_read on public.household_members for select to authenticated
  using (private.is_member(household_id));

drop policy if exists entries_read on public.entries;
create policy entries_read on public.entries for select to authenticated
  using (private.is_member(household_id));

drop policy if exists entries_add on public.entries;
create policy entries_add on public.entries for insert to authenticated
  with check (private.is_member(household_id));

drop policy if exists entries_change on public.entries;
create policy entries_change on public.entries for update to authenticated
  using (private.is_member(household_id)) with check (private.is_member(household_id));

-- Invites have no policy on purpose: only the functions below can use them.

-- What the app can ask for ----------------------------------------------------

create or replace function public.create_household(list_name text, my_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  household uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into public.households (name) values (trim(list_name)) returning id into household;
  insert into public.household_members (household_id, user_id, name, role)
    values (household, auth.uid(), trim(my_name), 'owner');
  return household;
end $$;

create or replace function private.code_hash(code text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex')
$$;

-- Returns a code such as K7QM-2XPA. It works once, for a week.
create or replace function public.create_invite(household uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  -- The bytes of a random id that are random in all of their last five bits.
  places constant int[] := array[0, 1, 2, 3, 4, 5, 7, 9];
  random_bytes bytea := uuid_send(gen_random_uuid());
  place int;
  code text := '';
begin
  if not private.is_owner(household) then raise exception 'not_owner'; end if;
  foreach place in array places loop
    code := code || substr(letters, (get_byte(random_bytes, place) & 31) + 1, 1);
  end loop;
  insert into public.invites (code_hash, household_id) values (private.code_hash(code), household);
  return substr(code, 1, 4) || '-' || substr(code, 5);
end $$;

create or replace function public.join_household(code text, my_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  invite public.invites;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into invite from public.invites where code_hash = private.code_hash(code) for update;
  -- The person who used it may open the link again.
  if invite.used_by = auth.uid() and exists (
    select 1 from public.household_members m where m.household_id = invite.household_id and m.user_id = auth.uid()
  ) then
    return invite.household_id;
  end if;
  if invite.code_hash is null or invite.used_at is not null or invite.expires_at < now() then
    raise exception 'invite_not_found';
  end if;
  insert into public.household_members (household_id, user_id, name)
    values (invite.household_id, auth.uid(), trim(my_name))
    on conflict (household_id, user_id) do nothing;
  update public.invites set used_at = now(), used_by = auth.uid() where code_hash = invite.code_hash;
  return invite.household_id;
end $$;

create or replace function public.remove_member(household uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner(household) then raise exception 'not_owner'; end if;
  if member = auth.uid() then raise exception 'not_allowed'; end if;
  delete from public.household_members where household_id = household and user_id = member;
  -- They may still have a code that nobody has used.
  delete from public.invites where household_id = household and used_at is null;
end $$;

create or replace function public.leave_household(household uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.household_members where household_id = household and user_id = auth.uid();
end $$;

-- However somebody goes, also when their account is deleted: the last person
-- takes the shared copy with them, and if the owner goes, whoever joined first
-- becomes the owner.
create or replace function private.after_leaving() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Two people leaving at the same moment take turns here.
  perform 1 from public.households where id = old.household_id for update;
  if not exists (select 1 from public.household_members where household_id = old.household_id) then
    delete from public.households where id = old.household_id;
  elsif not exists (select 1 from public.household_members where household_id = old.household_id and role = 'owner') then
    update public.household_members m set role = 'owner'
    where m.household_id = old.household_id and m.user_id = (
      select f.user_id from public.household_members f where f.household_id = old.household_id order by f.joined_at limit 1
    );
  end if;
  return null;
end $$;

drop trigger if exists members_after_leaving on public.household_members;
create trigger members_after_leaving after delete on public.household_members
  for each row execute function private.after_leaving();

revoke all on all functions in schema private from public, anon;
grant execute on function private.is_member(uuid), private.is_owner(uuid) to authenticated;
revoke all on function
  public.create_household(text, text), public.create_invite(uuid), public.join_household(text, text),
  public.remove_member(uuid, uuid), public.leave_household(uuid)
  from public, anon;
grant execute on function
  public.create_household(text, text), public.create_invite(uuid), public.join_household(text, text),
  public.remove_member(uuid, uuid), public.leave_household(uuid)
  to authenticated;

-- Tells the other phones at once -----------------------------------------------

do $$ begin
  alter publication supabase_realtime add table public.entries;
exception
  when duplicate_object then null; -- it was added before
end $$;

-- So the app sees the new tables straight away.
notify pgrst, 'reload schema';
