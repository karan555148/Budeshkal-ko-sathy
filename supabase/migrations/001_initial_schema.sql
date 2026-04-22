-- Budeshkal ko Sathy — initial schema for Supabase (PostgreSQL)
-- Run in Supabase SQL Editor or via supabase db push

-- Extensions
create extension if not exists "pgcrypto";

-- ─── Profiles (1:1 with auth.users) ─────────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text,
  email text not null default '',
  role text not null check (role in ('elderly', 'family')),
  dob text,
  district text,
  language text,
  photo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_phone_unique on public.profiles (phone)
  where phone is not null and phone <> '';

-- ─── Family links ───────────────────────────────────────────────
create table if not exists public.family_links (
  id uuid primary key default gen_random_uuid(),
  elderly_user_id uuid not null references public.profiles (id) on delete cascade,
  family_user_id uuid not null references public.profiles (id) on delete cascade,
  relationship text not null default 'Other',
  status text not null default 'active' check (status in ('active', 'pending', 'revoked')),
  linked_at timestamptz not null default now(),
  unique (elderly_user_id, family_user_id)
);

create index if not exists family_links_elder on public.family_links (elderly_user_id);
create index if not exists family_links_family on public.family_links (family_user_id);

-- ─── Invite codes ─────────────────────────────────────────────────
create table if not exists public.invite_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  elderly_user_id uuid not null references public.profiles (id) on delete cascade,
  relationship text not null default 'Other',
  is_used boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  used_by_family_user_id uuid references public.profiles (id) on delete set null
);

create index if not exists invite_codes_elder on public.invite_codes (elderly_user_id);

-- ─── Medicine reminders & logs ───────────────────────────────────
create table if not exists public.medicine_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  medicine_name text not null,
  dosage text not null default '',
  frequency text not null default '',
  instructions text,
  start_date date,
  end_date date,
  reminder_times jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists medicine_reminders_user on public.medicine_reminders (user_id);

create table if not exists public.medicine_logs (
  id uuid primary key default gen_random_uuid(),
  reminder_id uuid not null references public.medicine_reminders (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null check (status in ('taken', 'missed', 'snoozed', 'upcoming')),
  logged_at timestamptz not null default now()
);

create index if not exists medicine_logs_user on public.medicine_logs (user_id);
create index if not exists medicine_logs_reminder on public.medicine_logs (reminder_id);

-- ─── Appointments ───────────────────────────────────────────────
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  doctor_name text not null,
  appointment_date date not null,
  appointment_time text not null default '',
  reminder_offsets int[] not null default array[2, 3, 6]::int[],
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists appointments_user_date on public.appointments (user_id, appointment_date);

-- ─── Vitals ─────────────────────────────────────────────────────
create table if not exists public.vitals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  heart_rate text,
  oxygen_level text,
  temperature text,
  blood_pressure text,
  recorded_at timestamptz not null default now(),
  notes text
);

create index if not exists vitals_user_recorded on public.vitals (user_id, recorded_at desc);

-- ─── Emergency ───────────────────────────────────────────────────
create table if not exists public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  relationship text not null default '',
  phone text not null,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists emergency_contacts_user on public.emergency_contacts (user_id);

create table if not exists public.emergency_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  alert_type text not null default 'sos',
  latitude double precision,
  longitude double precision,
  message text,
  created_at timestamptz not null default now()
);

create index if not exists emergency_alerts_user on public.emergency_alerts (user_id, created_at desc);

-- ─── Settings ───────────────────────────────────────────────────
create table if not exists public.settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  language text not null default 'ne',
  voice_alerts boolean not null default false,
  simplified_mode boolean not null default false,
  reminder_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

-- ─── RPC: resolve email by phone (for login before session exists) ─
create or replace function public.find_profile_email_by_phone(p_phone text)
returns text
language sql
security definer
set search_path = public
as $$
  select email from public.profiles
  where phone is not null
    and trim(lower(phone)) = trim(lower(p_phone))
  limit 1;
$$;

grant execute on function public.find_profile_email_by_phone(text) to anon, authenticated;

-- Atomic invite redemption (bypasses RLS; validates caller = family account)
create or replace function public.redeem_invite_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invite_codes%rowtype;
  v_link_id uuid;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select * into v_inv from public.invite_codes
  where code = trim(upper(p_code))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  if v_inv.is_used then
    return jsonb_build_object('ok', false, 'error', 'used');
  end if;

  if v_inv.expires_at < now() then
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;

  if exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role <> 'family'
  ) then
    return jsonb_build_object('ok', false, 'error', 'not_family_role');
  end if;

  if exists (
    select 1 from public.family_links fl
    where fl.elderly_user_id = v_inv.elderly_user_id
      and fl.family_user_id = auth.uid()
      and fl.status = 'active'
  ) then
    return jsonb_build_object('ok', false, 'error', 'already_linked');
  end if;

  insert into public.family_links (elderly_user_id, family_user_id, relationship, status)
  values (v_inv.elderly_user_id, auth.uid(), v_inv.relationship, 'active')
  returning id into v_link_id;

  update public.invite_codes
  set is_used = true, used_by_family_user_id = auth.uid()
  where id = v_inv.id;

  return jsonb_build_object(
    'ok', true,
    'link_id', v_link_id,
    'elderly_user_id', v_inv.elderly_user_id
  );
end;
$$;

grant execute on function public.redeem_invite_code(text) to authenticated;

-- ─── updated_at trigger ─────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists settings_updated_at on public.settings;
create trigger settings_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

-- ─── Row Level Security ─────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.family_links enable row level security;
alter table public.invite_codes enable row level security;
alter table public.medicine_reminders enable row level security;
alter table public.medicine_logs enable row level security;
alter table public.appointments enable row level security;
alter table public.vitals enable row level security;
alter table public.emergency_contacts enable row level security;
alter table public.emergency_alerts enable row level security;
alter table public.settings enable row level security;

-- Helper: family can access elder data
create or replace function public.is_family_of_elder(p_elder uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.family_links fl
    where fl.status = 'active'
      and fl.elderly_user_id = p_elder
      and fl.family_user_id = auth.uid()
  );
$$;

-- profiles
create policy "profiles_select_own_or_family"
  on public.profiles for select
  using (
    auth.uid() = id
    or public.is_family_of_elder(id)
  );

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id);

-- family_links
create policy "family_links_select_participants"
  on public.family_links for select
  using (
    auth.uid() = elderly_user_id
    or auth.uid() = family_user_id
  );

create policy "family_links_insert_elder_or_family"
  on public.family_links for insert
  with check (
    auth.uid() = elderly_user_id
    or auth.uid() = family_user_id
  );

create policy "family_links_update_participants"
  on public.family_links for update
  using (
    auth.uid() = elderly_user_id
    or auth.uid() = family_user_id
  );

create policy "family_links_delete_elder"
  on public.family_links for delete
  using (auth.uid() = elderly_user_id);

create policy "family_links_delete_self"
  on public.family_links for delete
  using (auth.uid() = family_user_id);

-- invite_codes (redemption uses public.redeem_invite_code RPC)
create policy "invite_codes_select_authenticated"
  on public.invite_codes for select
  to authenticated
  using (true);

create policy "invite_codes_insert_elder"
  on public.invite_codes for insert
  with check (auth.uid() = elderly_user_id);

create policy "invite_codes_update_elder"
  on public.invite_codes for update
  using (auth.uid() = elderly_user_id);

-- medicine_reminders
create policy "medicine_reminders_own_or_family_read"
  on public.medicine_reminders for select
  using (
    auth.uid() = user_id
    or public.is_family_of_elder(user_id)
  );

create policy "medicine_reminders_own_write"
  on public.medicine_reminders for insert
  with check (auth.uid() = user_id);

create policy "medicine_reminders_own_update"
  on public.medicine_reminders for update
  using (auth.uid() = user_id);

create policy "medicine_reminders_own_delete"
  on public.medicine_reminders for delete
  using (auth.uid() = user_id);

-- medicine_logs
create policy "medicine_logs_own_or_family_read"
  on public.medicine_logs for select
  using (
    auth.uid() = user_id
    or public.is_family_of_elder(user_id)
  );

create policy "medicine_logs_own_write"
  on public.medicine_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- appointments
create policy "appointments_own_or_family_read"
  on public.appointments for select
  using (
    auth.uid() = user_id
    or public.is_family_of_elder(user_id)
  );

create policy "appointments_own_write"
  on public.appointments for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- vitals
create policy "vitals_own_or_family_read"
  on public.vitals for select
  using (
    auth.uid() = user_id
    or public.is_family_of_elder(user_id)
  );

create policy "vitals_own_write"
  on public.vitals for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- emergency_contacts
create policy "emergency_contacts_own_or_family_read"
  on public.emergency_contacts for select
  using (
    auth.uid() = user_id
    or public.is_family_of_elder(user_id)
  );

create policy "emergency_contacts_own_write"
  on public.emergency_contacts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- emergency_alerts
create policy "emergency_alerts_own_or_family_read"
  on public.emergency_alerts for select
  using (
    auth.uid() = user_id
    or public.is_family_of_elder(user_id)
  );

create policy "emergency_alerts_own_insert"
  on public.emergency_alerts for insert
  with check (auth.uid() = user_id);

-- settings
create policy "settings_own"
  on public.settings for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
