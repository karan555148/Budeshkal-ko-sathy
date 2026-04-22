-- Push notification device tokens (Expo) for remote family alerts.
-- Edge Function `send-family-push` reads tokens with the service role.

create table if not exists public.notification_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  expo_push_token text not null,
  device_name text,
  platform text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, expo_push_token)
);

create index if not exists notification_tokens_user_id_idx on public.notification_tokens (user_id);

drop trigger if exists notification_tokens_updated_at on public.notification_tokens;
create trigger notification_tokens_updated_at
  before update on public.notification_tokens
  for each row execute function public.set_updated_at();

alter table public.notification_tokens enable row level security;

create policy "notification_tokens_select_own"
  on public.notification_tokens for select
  using (auth.uid() = user_id);

create policy "notification_tokens_insert_own"
  on public.notification_tokens for insert
  with check (auth.uid() = user_id);

create policy "notification_tokens_update_own"
  on public.notification_tokens for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "notification_tokens_delete_own"
  on public.notification_tokens for delete
  using (auth.uid() = user_id);
