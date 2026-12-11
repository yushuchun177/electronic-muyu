create table if not exists public.muyu_stats (
  id smallint primary key check (id = 1),
  total_merit bigint not null default 0 check (total_merit >= 0),
  updated_at timestamptz not null default pg_catalog.now()
);

insert into public.muyu_stats (id, total_merit)
values (1, 0)
on conflict (id) do nothing;

create table if not exists public.muyu_daily_merit (
  day date primary key,
  total_merit bigint not null default 0 check (total_merit >= 0)
);

alter table public.muyu_stats enable row level security;
alter table public.muyu_daily_merit enable row level security;

drop policy if exists "Public can read mu yu stats" on public.muyu_stats;
create policy "Public can read mu yu stats"
  on public.muyu_stats for select
  to anon, authenticated
  using (true);

drop policy if exists "Public can read daily mu yu merit" on public.muyu_daily_merit;
create policy "Public can read daily mu yu merit"
  on public.muyu_daily_merit for select
  to anon, authenticated
  using (true);

grant select on public.muyu_stats, public.muyu_daily_merit to anon, authenticated;

create or replace function public.record_muyu_knock()
returns table (total_merit bigint, today_merit bigint)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  shanghai_today date := (pg_catalog.now() at time zone 'Asia/Shanghai')::date;
begin
  insert into public.muyu_stats as stats (id, total_merit, updated_at)
  values (1, 1, pg_catalog.now())
  on conflict (id) do update
    set total_merit = stats.total_merit + 1,
        updated_at = pg_catalog.now();

  insert into public.muyu_daily_merit as daily (day, total_merit)
  values (shanghai_today, 1)
  on conflict (day) do update
    set total_merit = daily.total_merit + 1;

  return query
    select stats.total_merit, daily.total_merit
    from public.muyu_stats as stats
    join public.muyu_daily_merit as daily on daily.day = shanghai_today
    where stats.id = 1;
end;
$function$;

revoke all on function public.record_muyu_knock() from public;
grant execute on function public.record_muyu_knock() to anon, authenticated;

do $publication$
begin
  if not exists (
    select 1
    from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'muyu_stats'
  ) then
    alter publication supabase_realtime add table public.muyu_stats;
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'muyu_daily_merit'
  ) then
    alter publication supabase_realtime add table public.muyu_daily_merit;
  end if;
end;
$publication$;
