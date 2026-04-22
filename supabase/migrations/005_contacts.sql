-- ─────────────────────────────────────────────────────────────
-- 005_contacts.sql — bidirectional linked-account contacts
--
-- After family_links is created (invite redemption), each user gets a
-- row in public.contacts for the other party. Inserts are performed via
-- ensure_bidirectional_linked_contacts (SECURITY DEFINER) so both rows
-- can be written in one call while RLS keeps normal client access to
-- owner-only rows.
-- ─────────────────────────────────────────────────────────────

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.profiles (id) on delete cascade,
  linked_user_id uuid not null references public.profiles (id) on delete cascade,
  full_name text not null,
  phone text not null default '',
  email text not null default '',
  relationship text not null default '',
  role text not null check (role in ('elderly', 'family')),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_user_id, linked_user_id)
);

create index if not exists contacts_owner on public.contacts (owner_user_id, created_at desc);
create index if not exists contacts_linked on public.contacts (linked_user_id);

drop trigger if exists contacts_updated_at on public.contacts;
create trigger contacts_updated_at
  before update on public.contacts
  for each row execute function public.set_updated_at();

alter table public.contacts enable row level security;

create policy "contacts_select_own"
  on public.contacts for select
  using (auth.uid() = owner_user_id);

create policy "contacts_insert_own"
  on public.contacts for insert
  with check (auth.uid() = owner_user_id);

create policy "contacts_update_own"
  on public.contacts for update
  using (auth.uid() = owner_user_id);

create policy "contacts_delete_own"
  on public.contacts for delete
  using (auth.uid() = owner_user_id);

-- Idempotent bidirectional upsert (called right after successful link).
create or replace function public.ensure_bidirectional_linked_contacts(
  p_elderly_user_id uuid,
  p_family_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rel text;
  v_elder public.profiles%rowtype;
  v_family public.profiles%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if auth.uid() <> p_elderly_user_id and auth.uid() <> p_family_user_id then
    raise exception 'not authorized';
  end if;

  select relationship into v_rel
  from public.family_links
  where elderly_user_id = p_elderly_user_id
    and family_user_id = p_family_user_id
    and status = 'active'
  limit 1;

  if v_rel is null then
    raise exception 'no active link between users';
  end if;

  select * into v_elder from public.profiles where id = p_elderly_user_id;
  if not found then
    raise exception 'elder profile not found';
  end if;
  select * into v_family from public.profiles where id = p_family_user_id;
  if not found then
    raise exception 'family profile not found';
  end if;

  -- Elderly account: contact card for the family member (relationship from invite).
  insert into public.contacts (
    owner_user_id, linked_user_id, full_name, phone, email, relationship, role, is_primary
  )
  values (
    p_elderly_user_id,
    p_family_user_id,
    coalesce(v_family.full_name, ''),
    coalesce(v_family.phone, ''),
    coalesce(v_family.email, ''),
    coalesce(nullif(trim(v_rel), ''), 'Family'),
    'family',
    false
  )
  on conflict (owner_user_id, linked_user_id) do update set
    full_name = excluded.full_name,
    phone = excluded.phone,
    email = excluded.email,
    relationship = excluded.relationship,
    role = excluded.role,
    updated_at = now();

  -- Family account: contact card for the elderly user.
  insert into public.contacts (
    owner_user_id, linked_user_id, full_name, phone, email, relationship, role, is_primary
  )
  values (
    p_family_user_id,
    p_elderly_user_id,
    coalesce(v_elder.full_name, ''),
    coalesce(v_elder.phone, ''),
    coalesce(v_elder.email, ''),
    'Elderly',
    'elderly',
    false
  )
  on conflict (owner_user_id, linked_user_id) do update set
    full_name = excluded.full_name,
    phone = excluded.phone,
    email = excluded.email,
    relationship = excluded.relationship,
    role = excluded.role,
    updated_at = now();
end;
$$;

grant execute on function public.ensure_bidirectional_linked_contacts(uuid, uuid) to authenticated;
