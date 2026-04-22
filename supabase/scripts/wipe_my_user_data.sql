-- =============================================================
-- WIPE DATA FOR A SINGLE USER
-- =============================================================
-- Deletes one user's rows from every app table and removes the
-- auth account. Safer than the full wipe. Set @uid below.
-- =============================================================

do $$
declare
  target_uid uuid := '00000000-0000-0000-0000-000000000000'; -- <-- replace with the user's auth uid
begin
  delete from public.medicine_logs        where user_id = target_uid;
  delete from public.medicine_reminders   where user_id = target_uid;
  delete from public.appointments         where user_id = target_uid;
  delete from public.vitals               where user_id = target_uid;
  delete from public.emergency_alerts     where user_id = target_uid;
  delete from public.emergency_contacts   where user_id = target_uid;
  delete from public.invite_codes         where elderly_user_id = target_uid;
  delete from public.family_links         where elderly_user_id = target_uid or family_user_id = target_uid;
  delete from public.settings             where user_id = target_uid;
  delete from public.profiles             where id = target_uid;
  delete from auth.users                  where id = target_uid;
end $$;
