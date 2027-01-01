-- Opt-in migration template. Each backup is a separate, private snapshot.
create table public.daymark_snapshots (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid(),
  created_at timestamptz not null default now(),
  planner jsonb not null check (
    jsonb_typeof(planner) = 'object'
    and planner ?& array['tasks', 'lists', 'show']
    and jsonb_typeof(planner->'tasks') = 'array'
    and jsonb_typeof(planner->'lists') = 'array'
    and jsonb_typeof(planner->'show') = 'boolean'
  )
);
create index daymark_snapshots_by_owner
  on public.daymark_snapshots (owner_id, created_at desc);
alter table public.daymark_snapshots enable row level security;
revoke all on public.daymark_snapshots from public, anon, authenticated;
grant select, delete on public.daymark_snapshots to authenticated;
grant insert (planner) on public.daymark_snapshots to authenticated;

create policy own_backups on public.daymark_snapshots
  for select to authenticated using (owner_id = (select auth.uid()));
create policy add_own_backup on public.daymark_snapshots
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy remove_own_backup on public.daymark_snapshots
  for delete to authenticated using (owner_id = (select auth.uid()));
