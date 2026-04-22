-- =============================================================
-- WIPE ALL APP DATA (Budeshkal ko Sathy)
-- =============================================================
-- Run in Supabase SQL Editor. This DELETES everything in the
-- app's public tables and every auth user. NOT REVERSIBLE.
-- Intended for dev / staging resets only.
-- =============================================================

begin;

-- 1) Public tables — order matters only if FKs don't cascade.
--    All our tables cascade from profiles, but TRUNCATE ... CASCADE
--    covers any edge cases and is idempotent.
truncate table
  public.medicine_logs,
  public.medicine_reminders,
  public.appointments,
  public.vitals,
  public.emergency_alerts,
  public.emergency_contacts,
  public.invite_codes,
  public.family_links,
  public.settings,
  public.profiles
restart identity cascade;

-- 2) Auth users — must be deleted via admin schema.
--    Deleting from auth.users cascades into public.profiles via FK,
--    but we already truncated profiles above.
delete from auth.users;

commit;

-- Sanity check (should all return 0):
select 'profiles' as table_name, count(*) from public.profiles
union all select 'settings',             count(*) from public.settings
union all select 'medicine_reminders',   count(*) from public.medicine_reminders
union all select 'medicine_logs',        count(*) from public.medicine_logs
union all select 'appointments',         count(*) from public.appointments
union all select 'vitals',               count(*) from public.vitals
union all select 'emergency_contacts',   count(*) from public.emergency_contacts
union all select 'emergency_alerts',     count(*) from public.emergency_alerts
union all select 'invite_codes',         count(*) from public.invite_codes
union all select 'family_links',         count(*) from public.family_links
union all select 'auth.users',           count(*) from auth.users;
