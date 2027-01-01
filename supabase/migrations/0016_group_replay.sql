-- Repetición de la rodada: posiciones solo de quien lo autoriza, borradas a los 30 días.

create table public.ride_consent (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create table public.ride_track (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  lat double precision not null,
  lon double precision not null,
  at timestamptz not null default now()
);
create index ride_track_idx on public.ride_track (event_id, user_id, at);
create index ride_track_age on public.ride_track (at);
-- Sin permisos directos: todo pasa por las funciones.
alter table public.ride_consent enable row level security;
alter table public.ride_track enable row level security;

create function public.purge_ride_tracks() returns void
language sql security definer set search_path = '' as $$
  delete from public.ride_track t where t.at < now() - interval '30 days'
$$;

create function public.save_ride_point() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'removed' then
    delete from public.ride_track t where t.event_id = new.event_id and t.user_id = new.user_id;
    delete from public.ride_consent c where c.event_id = new.event_id and c.user_id = new.user_id;
  elsif new.lat is not null and new.seen_at is distinct from old.seen_at
    and exists (select 1 from public.ride_consent c where c.event_id = new.event_id and c.user_id = new.user_id)
    -- como máximo un punto cada 10 segundos
    and not exists (select 1 from public.ride_track t where t.event_id = new.event_id and t.user_id = new.user_id
      and t.at > new.seen_at - interval '10 seconds') then
    insert into public.ride_track (event_id, user_id, lat, lon, at)
    values (new.event_id, new.user_id, new.lat, new.lon, new.seen_at);
  end if;
  return new;
end $$;
create trigger ride_point after update of seen_at, status on public.event_live
  for each row execute function public.save_ride_point();

-- Al retirar la autorización se borra lo guardado.
create function public.set_track_consent(event uuid, allowed boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  perform public.purge_ride_tracks();
  if set_track_consent.allowed then
    if not public.is_going(set_track_consent.event) or exists (select 1 from public.event_live l
        where l.event_id = set_track_consent.event and l.user_id = auth.uid() and l.status = 'removed') then
      raise exception 'No autorizado';
    end if;
    insert into public.ride_consent (event_id, user_id) values (set_track_consent.event, auth.uid()) on conflict do nothing;
  else
    delete from public.ride_consent c where c.event_id = set_track_consent.event and c.user_id = auth.uid();
    delete from public.ride_track t where t.event_id = set_track_consent.event and t.user_id = auth.uid();
  end if;
end $$;

-- Null si no participas en la salida.
create function public.track_status(event uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object(
    'consent', exists (select 1 from public.ride_consent c where c.event_id = e.id and c.user_id = auth.uid()),
    'has_track', exists (select 1 from public.ride_track t where t.event_id = e.id and t.at > now() - interval '30 days'))
  from public.events e
  where e.id = track_status.event and public.is_going(e.id)
    and not exists (select 1 from public.event_live l where l.event_id = e.id and l.user_id = auth.uid() and l.status = 'removed')
$$;

create function public.group_track(event uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object('title', e.title, 'leader_id', e.leader_id, 'route', e.route,
    'riders', coalesce((select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'name', p.display_name, 'points', x.points)
        order by p.display_name)
      from (select t.user_id, jsonb_agg(jsonb_build_array(t.lat, t.lon, floor(extract(epoch from t.at) * 1000)) order by t.at) as points
            from public.ride_track t where t.event_id = e.id and t.at > now() - interval '30 days' group by t.user_id) x
      join public.profiles p on p.id = x.user_id), '[]'::jsonb))
  from public.events e
  where e.id = group_track.event and public.is_going(e.id)
    and not exists (select 1 from public.event_live l where l.event_id = e.id and l.user_id = auth.uid() and l.status = 'removed')
$$;

revoke all on function public.purge_ride_tracks(), public.save_ride_point(), public.set_track_consent(uuid, boolean),
  public.track_status(uuid), public.group_track(uuid) from public, anon, authenticated;
grant execute on function public.set_track_consent(uuid, boolean), public.track_status(uuid), public.group_track(uuid) to authenticated;

-- Borrado diario automático. Si la extensión no está disponible, se borra al usar la función.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('borrar-recorridos-de-grupo', '17 9 * * *', 'select public.purge_ride_tracks()');
exception when others then
  raise notice 'No se pudo programar el borrado diario: %', sqlerrm;
end $$;
