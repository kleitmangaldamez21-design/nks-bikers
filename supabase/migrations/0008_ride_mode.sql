-- Modo rodada: seguimiento del grupo durante una salida, con consentimiento.
-- Solo quien confirmó "Voy" y activa el modo comparte su posición, solo con quienes
-- participan en esa misma salida y solo mientras dure.

alter table public.events
  add column leader_id uuid references auth.users(id) on delete set null,
  add column sweeper_id uuid references auth.users(id) on delete set null,
  add column regroup_name text check (char_length(regroup_name) <= 200),
  add column regroup_lat double precision check (regroup_lat between -90 and 90),
  add column regroup_lon double precision check (regroup_lon between -180 and 180),
  add column regroup_at timestamptz;

create table public.event_live (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'ok' check (status in ('ok', 'fuel', 'mechanic', 'help', 'arrived', 'left', 'removed')),
  lat double precision check (lat between -90 and 90),
  lon double precision check (lon between -180 and 180),
  speed_kmh double precision check (speed_kmh >= 0),
  battery smallint check (battery between 0 and 100),
  joined_at timestamptz not null default now(),
  seen_at timestamptz,   -- última posición recibida
  moved_at timestamptz,  -- última vez que iba en movimiento
  status_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

-- Sin permisos directos: todo pasa por las funciones de abajo.
alter table public.event_live enable row level security;

-- El modo rodada se puede activar desde 3 h antes hasta 18 h después de la hora de salida.
create function public.ride_open(event uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.events e where e.id = ride_open.event
    and now() between e.starts_at - interval '3 hours' and e.starts_at + interval '18 hours')
$$;

create function public.join_ride(event uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_going(join_ride.event) then raise exception 'Primero confirma que vas'; end if;
  if not public.ride_open(join_ride.event) then raise exception 'Fuera de horario'; end if;
  insert into public.event_live as l (event_id, user_id) values (join_ride.event, auth.uid())
    on conflict (event_id, user_id) do update set status = 'ok', status_at = now(), joined_at = now()
    where l.status in ('arrived', 'left');
  if exists (select 1 from public.event_live l where l.event_id = join_ride.event
      and l.user_id = auth.uid() and l.status = 'removed') then
    raise exception 'El organizador te retiró de esta rodada';
  end if;
end $$;

create function public.ride_ping(event uuid, lat double precision, lon double precision,
  speed_kmh double precision, battery integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.event_live l set lat = ride_ping.lat, lon = ride_ping.lon,
    speed_kmh = greatest(0, ride_ping.speed_kmh), battery = ride_ping.battery, seen_at = now(),
    moved_at = case when ride_ping.speed_kmh >= 5 or l.moved_at is null then now() else l.moved_at end
  where l.event_id = ride_ping.event and l.user_id = auth.uid()
    and l.status in ('ok', 'fuel', 'mechanic', 'help')
    and public.is_going(ride_ping.event) and public.ride_open(ride_ping.event);
end $$;

-- Check-in. Al llegar o retirarse se borra la posición.
create function public.ride_checkin(event uuid, new_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if new_status not in ('ok', 'fuel', 'mechanic', 'help', 'arrived', 'left') then raise exception 'Estado no válido'; end if;
  update public.event_live l set status = new_status, status_at = now(),
    lat = case when new_status in ('arrived', 'left') then null else l.lat end,
    lon = case when new_status in ('arrived', 'left') then null else l.lon end,
    speed_kmh = case when new_status in ('arrived', 'left') then null else l.speed_kmh end,
    battery = case when new_status in ('arrived', 'left') then null else l.battery end
  where l.event_id = ride_checkin.event and l.user_id = auth.uid() and l.status <> 'removed';
end $$;

-- Estado del grupo. Solo lo ve quien participa (y no se ha retirado).
create function public.ride_state(event uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object(
    'title', e.title, 'starts_at', e.starts_at, 'is_owner', e.owner_id = auth.uid(),
    'leader_id', e.leader_id, 'sweeper_id', e.sweeper_id,
    'dest_name', e.dest_name, 'dest_lat', e.dest_lat, 'dest_lon', e.dest_lon, 'route', e.route,
    'regroup', case when e.regroup_lat is null then null else jsonb_build_object(
      'name', e.regroup_name, 'lat', e.regroup_lat, 'lon', e.regroup_lon,
      'age_s', extract(epoch from now() - e.regroup_at)) end,
    'riders', (
      select jsonb_agg(jsonb_build_object(
        'user_id', r.user_id, 'name', p.display_name, 'bike', p.bike,
        'status', l.status, 'lat', l.lat, 'lon', l.lon, 'speed_kmh', l.speed_kmh, 'battery', l.battery,
        'age_s', extract(epoch from now() - l.seen_at),
        'still_s', extract(epoch from l.seen_at - l.moved_at))
        order by p.display_name)
      from public.event_rsvps r
      join public.profiles p on p.id = r.user_id
      left join public.event_live l on l.event_id = r.event_id and l.user_id = r.user_id
      where r.event_id = e.id and r.going and l.status is distinct from 'removed'))
  from public.events e
  join public.event_live mine on mine.event_id = e.id and mine.user_id = auth.uid()
    and mine.status not in ('left', 'removed')
  where e.id = ride_state.event and public.is_going(e.id) and public.ride_open(e.id)
$$;

create function public.set_ride_roles(event uuid, leader uuid, sweeper uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.owns_event(set_ride_roles.event) then raise exception 'No autorizado'; end if;
  if exists (select 1 from unnest(array[leader, sweeper]) u where u is not null and not exists (
      select 1 from public.event_rsvps r where r.event_id = set_ride_roles.event and r.user_id = u and r.going)) then
    raise exception 'Debe ser alguien confirmado';
  end if;
  update public.events set leader_id = leader, sweeper_id = sweeper where id = set_ride_roles.event;
end $$;

-- Punto de reagrupamiento: lo marca quien organiza o quien va de líder. Con null se quita.
create function public.set_regroup(event uuid, name text, lat double precision, lon double precision) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.events e set regroup_name = set_regroup.name, regroup_lat = set_regroup.lat,
    regroup_lon = set_regroup.lon, regroup_at = case when set_regroup.lat is null then null else now() end
  where e.id = set_regroup.event and (e.owner_id = auth.uid() or e.leader_id = auth.uid());
  if not found then raise exception 'No autorizado'; end if;
end $$;

-- El organizador puede sacar a alguien que no conoce; no podrá volver a entrar.
create function public.remove_from_ride(event uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.owns_event(remove_from_ride.event) or member = auth.uid() then raise exception 'No autorizado'; end if;
  insert into public.event_live (event_id, user_id, status) values (remove_from_ride.event, member, 'removed')
    on conflict (event_id, user_id) do update set status = 'removed', status_at = now(),
      lat = null, lon = null, speed_kmh = null, battery = null;
  update public.events set leader_id = nullif(leader_id, member), sweeper_id = nullif(sweeper_id, member)
    where id = remove_from_ride.event;
end $$;

revoke all on function public.ride_open(uuid), public.join_ride(uuid),
  public.ride_ping(uuid, double precision, double precision, double precision, integer),
  public.ride_checkin(uuid, text), public.ride_state(uuid), public.set_ride_roles(uuid, uuid, uuid),
  public.set_regroup(uuid, text, double precision, double precision), public.remove_from_ride(uuid, uuid)
  from public, anon;
grant execute on function public.join_ride(uuid),
  public.ride_ping(uuid, double precision, double precision, double precision, integer),
  public.ride_checkin(uuid, text), public.ride_state(uuid), public.set_ride_roles(uuid, uuid, uuid),
  public.set_regroup(uuid, text, double precision, double precision), public.remove_from_ride(uuid, uuid)
  to authenticated;
