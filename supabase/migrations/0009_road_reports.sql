-- Reportes de carretera de la comunidad. No muestran quién los creó y caducan solos.
create table public.road_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('pothole', 'accident', 'closure', 'obstacle', 'flood')),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  note text not null default '' check (char_length(note) <= 140),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index road_reports_area on public.road_reports (lat, lon);

create table public.road_report_votes (
  report_id uuid not null references public.road_reports(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  still boolean not null,
  primary key (report_id, user_id)
);

-- Sin permisos directos: todo pasa por las funciones de abajo.
alter table public.road_reports enable row level security;
alter table public.road_report_votes enable row level security;

create function public.add_report(kind text, lat double precision, lon double precision, note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  if (select count(*) from public.road_reports r
      where r.user_id = auth.uid() and r.created_at > now() - interval '24 hours') >= 15 then
    raise exception 'Límite diario de reportes';
  end if;
  insert into public.road_reports (user_id, kind, lat, lon, note, expires_at)
  values (auth.uid(), add_report.kind, add_report.lat, add_report.lon, trim(coalesce(add_report.note, '')),
    now() + case add_report.kind
      when 'accident' then interval '3 hours'
      when 'flood' then interval '12 hours'
      when 'obstacle' then interval '24 hours'
      when 'closure' then interval '48 hours'
      else interval '30 days' end)
  returning id into new_id;
  return new_id;
end $$;

-- Reportes vigentes dentro de un rectángulo. Se ocultan cuando 2 o más dicen que ya no está
-- y son más que quienes lo confirman.
create function public.reports_in(min_lat double precision, min_lon double precision,
  max_lat double precision, max_lon double precision)
returns table (id uuid, kind text, lat double precision, lon double precision, note text,
  age_s double precision, confirmations bigint, mine boolean, my_vote boolean)
language sql security definer stable set search_path = '' as $$
  select r.id, r.kind, r.lat, r.lon, r.note, extract(epoch from now() - r.created_at)::double precision,
    v.yes, r.user_id = auth.uid(),
    (select m.still from public.road_report_votes m where m.report_id = r.id and m.user_id = auth.uid())
  from public.road_reports r
  cross join lateral (
    select count(*) filter (where x.still) as yes, count(*) filter (where not x.still) as no
    from public.road_report_votes x where x.report_id = r.id) v
  where auth.uid() is not null and r.expires_at > now()
    and r.lat between min_lat and max_lat and r.lon between min_lon and max_lon
    and not (v.no >= 2 and v.no > v.yes)
  order by r.created_at desc
  limit 200
$$;

create function public.vote_report(report uuid, still boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or exists (select 1 from public.road_reports r
      where r.id = vote_report.report and r.user_id = auth.uid()) then
    raise exception 'No autorizado';
  end if;
  insert into public.road_report_votes values (vote_report.report, auth.uid(), vote_report.still)
    on conflict (report_id, user_id) do update set still = excluded.still;
end $$;

create function public.delete_report(report uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.road_reports r where r.id = delete_report.report and r.user_id = auth.uid();
end $$;

revoke all on function public.add_report(text, double precision, double precision, text),
  public.reports_in(double precision, double precision, double precision, double precision),
  public.vote_report(uuid, boolean), public.delete_report(uuid) from public, anon;
grant execute on function public.add_report(text, double precision, double precision, text),
  public.reports_in(double precision, double precision, double precision, double precision),
  public.vote_report(uuid, boolean), public.delete_report(uuid) to authenticated;
