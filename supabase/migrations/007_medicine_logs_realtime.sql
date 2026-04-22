-- Enable realtime INSERTs on medicine_logs so linked family apps can react to missed doses.
alter table public.medicine_logs replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'medicine_logs'
    ) then
      execute 'alter publication supabase_realtime add table public.medicine_logs';
    end if;
  end if;
end
$$;
