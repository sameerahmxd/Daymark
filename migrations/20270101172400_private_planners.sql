create table public.daymark_planners (
  owner_id text primary key references auth."user"(id) on delete cascade,
  revision uuid not null,
  planner jsonb not null check (
    jsonb_typeof(planner) = 'object'
    and planner ?& array['version','tasks','lists','show']
    and planner->'version' = '3'::jsonb
    and jsonb_typeof(planner->'tasks') = 'array'
    and jsonb_typeof(planner->'lists') = 'array'
    and jsonb_typeof(planner->'show') = 'boolean'
    and octet_length(planner::text) <= 16777216
  )
);
alter table public.daymark_planners enable row level security;
revoke all on public.daymark_planners from public, anon, authenticated;
grant select, insert, update (planner, revision) on public.daymark_planners to authenticated;
create policy private_planner on public.daymark_planners
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
