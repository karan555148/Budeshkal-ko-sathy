-- Map auto-synced SOS contacts to linked profiles (family ↔ elder exchange).

alter table public.emergency_contacts
  add column if not exists linked_user_id uuid references public.profiles (id) on delete cascade;

create unique index if not exists emergency_contacts_user_linked_uid_key
  on public.emergency_contacts (user_id, linked_user_id)
  where linked_user_id is not null;

comment on column public.emergency_contacts.linked_user_id is
  'Set when this row is synced from public.contacts / family link; one SOS row per linked account.';
