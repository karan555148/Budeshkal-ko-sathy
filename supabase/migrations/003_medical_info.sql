-- =============================================================
-- 003_medical_info.sql
-- Dedicated table for elderly medical information.
-- Replaces the blood_type / sex / height_cm columns on profiles.
-- =============================================================

-- 1) medical_info table ────────────────────────────────────────
create table if not exists public.medical_info (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  blood_type text,
  sex text check (
    sex is null or sex in ('male', 'female', 'other', 'prefer_not_to_say')
  ),
  height_cm integer check (height_cm is null or (height_cm >= 50 and height_cm <= 260)),
  weight_kg integer check (weight_kg is null or (weight_kg >= 20 and weight_kg <= 400)),
  conditions text[] not null default '{}',
  allergies  text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists medical_info_user on public.medical_info (user_id);

drop trigger if exists medical_info_updated_at on public.medical_info;
create trigger medical_info_updated_at
  before update on public.medical_info
  for each row execute function public.set_updated_at();

-- 2) RLS ────────────────────────────────────────────────────────
alter table public.medical_info enable row level security;

-- Owner (elderly user) can read/write own row
drop policy if exists "medical_info_own_rw" on public.medical_info;
create policy "medical_info_own_rw"
  on public.medical_info for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Linked family members can read (but NOT edit)
drop policy if exists "medical_info_family_read" on public.medical_info;
create policy "medical_info_family_read"
  on public.medical_info for select
  using (public.is_family_of_elder(user_id));

-- 3) Drop old columns from profiles (safe if they don't exist) ─
alter table public.profiles
  drop column if exists blood_type,
  drop column if exists sex,
  drop column if exists height_cm;

-- medical_onboarding_completed_at is kept on profiles to remember
-- whether the user saved or explicitly skipped the setup step.
