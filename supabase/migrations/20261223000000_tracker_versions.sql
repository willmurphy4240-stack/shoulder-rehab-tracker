-- Every save adds a new version. The app can read and add its own versions but
-- can't change or delete one, so nothing it does can erase earlier data.
create table public.tracker_versions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rev integer not null check (rev > 0),
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, rev)
);

alter table public.tracker_versions enable row level security;

create policy "Read your own versions" on public.tracker_versions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add your own versions" on public.tracker_versions
  for insert to authenticated with check ((select auth.uid()) = user_id);

revoke all on public.tracker_versions from anon, authenticated;
grant select on public.tracker_versions to authenticated;
grant insert (rev, data) on public.tracker_versions to authenticated;

-- Keeps the newest 50 versions, plus the last one from every day before that.
create function public.prune_tracker_versions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.tracker_versions v
  where v.user_id = new.user_id
    and v.rev <= new.rev - 50
    and exists (
      select 1 from public.tracker_versions later
      where later.user_id = v.user_id
        and later.rev > v.rev
        and (later.created_at at time zone 'America/Chicago')::date = (v.created_at at time zone 'America/Chicago')::date
    );
  return null;
end $$;
revoke execute on function public.prune_tracker_versions() from public, anon, authenticated;

create trigger prune_tracker_versions after insert on public.tracker_versions
  for each row execute function public.prune_tracker_versions();
