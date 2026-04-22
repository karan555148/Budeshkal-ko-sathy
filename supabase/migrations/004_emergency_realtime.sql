-- ─────────────────────────────────────────────────────────────
-- 004_emergency_realtime.sql
--
-- Enable Postgres logical replication for public.emergency_alerts so
-- family members subscribed via the Supabase realtime channel receive
-- INSERT events the instant an elderly user triggers an SOS.
--
-- Safe to re-run: uses pg_publication / pg_publication_tables guards.
-- RLS (001_initial_schema → emergency_alerts_own_or_family_read) still
-- applies to realtime payloads, so a family user only receives alerts
-- for elderly users they are actively linked to via family_links.
-- ─────────────────────────────────────────────────────────────

-- REPLICA IDENTITY FULL gives realtime consumers the complete new-row
-- payload (not just primary keys) for INSERT/UPDATE events.
alter table public.emergency_alerts replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname    = 'supabase_realtime'
        and schemaname = 'public'
        and tablename  = 'emergency_alerts'
    ) then
      execute 'alter publication supabase_realtime add table public.emergency_alerts';
    end if;
  end if;
end
$$;
