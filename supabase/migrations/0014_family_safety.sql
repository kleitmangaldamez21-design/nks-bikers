-- Enlace temporal para la familia y registro de incidentes.

create table public.family_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash bytea not null unique,          -- el código del enlace no se guarda
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz,
  arrived boolean not null default false,
  sos_at timestamptz,
  lat double precision check (lat between -90 and 90),
  lon double precision check (lon between -180 and 180),
  speed_kmh real,
  battery smallint check (battery between 0 and 100),
  updated_at timestamptz
);
create index family_links_user on public.family_links (user_id);

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid references public.events(id) on delete set null,
  kind text not null check (kind in ('caida', 'choque', 'falla', 'otro')),
  note text not null default '' check (char_length(note) <= 300),
  lat double precision check (lat between -90 and 90),
  lon double precision check (lon between -180 and 180),
  at timestamptz not null default now()
);
create index incidents_user on public.incidents (user_id, at desc);
create index incidents_event on public.incidents (event_id, at);
-- Sin permisos directos: todo pasa por las funciones.
alter table public.family_links enable row level security;
alter table public.incidents enable row level security;

-- Crea un enlace nuevo y anula los anteriores. El código solo se devuelve aquí.
create function public.start_family_link(hours int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  until timestamptz;
begin
  if auth.uid() is null or hours is null or hours < 1 or hours > 24 then raise exception 'No autorizado'; end if;
  until := now() + make_interval(hours => hours);
  delete from public.family_links f where f.user_id = auth.uid();
  insert into public.family_links (user_id, token_hash, expires_at)
  values (auth.uid(), sha256(convert_to(code, 'utf8')), until);
  return jsonb_build_object('token', code, 'expires_at', until);
end $$;

-- false: ya no hay un enlace vigente y la app debe dejar de enviar.
create function public.family_ping(lat double precision, lon double precision, speed_kmh real, battery int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.family_links f set lat = family_ping.lat, lon = family_ping.lon,
    speed_kmh = family_ping.speed_kmh, battery = family_ping.battery, updated_at = now()
  where f.user_id = auth.uid() and f.ended_at is null and f.expires_at > now();
  return found;
end $$;

create function public.family_sos(active boolean) returns void
language sql security definer set search_path = '' as $$
  update public.family_links f set sos_at = case when family_sos.active then now() end
  where f.user_id = auth.uid() and f.ended_at is null and f.expires_at > now()
$$;

-- Terminar borra la posición. Con arrived la familia ve que llegó.
create function public.end_family_link(arrived boolean) returns void
language sql security definer set search_path = '' as $$
  update public.family_links f set ended_at = now(), arrived = coalesce(end_family_link.arrived, false),
    sos_at = null, lat = null, lon = null, speed_kmh = null, battery = null
  where f.user_id = auth.uid() and f.ended_at is null and f.expires_at > now()
$$;

-- Única función pública: quien tiene el enlace ve a esa persona mientras esté vigente.
create function public.family_view(token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.family_links;
begin
  if token is null or char_length(token) <> 64 then return null; end if;
  select * into r from public.family_links f where f.token_hash = sha256(convert_to(token, 'utf8'));
  if not found then return null; end if;
  if r.expires_at <= now() then
    delete from public.family_links f where f.id = r.id;
    return null;
  end if;
  return jsonb_build_object(
    'name', (select p.display_name from public.profiles p where p.id = r.user_id),
    'status', case when r.ended_at is null then 'active' when r.arrived then 'arrived' else 'ended' end,
    'sos', r.sos_at is not null, 'lat', r.lat, 'lon', r.lon, 'speed_kmh', r.speed_kmh, 'battery', r.battery,
    'age_s', extract(epoch from now() - r.updated_at), 'ended_at', r.ended_at, 'expires_at', r.expires_at);
end $$;

create function public.add_incident(kind text, note text, event uuid, lat double precision, lon double precision) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or (add_incident.event is not null and not public.is_going(add_incident.event)) then
    raise exception 'No autorizado';
  end if;
  if (select count(*) from public.incidents i where i.user_id = auth.uid()) >= 200 then raise exception 'Demasiados registros'; end if;
  insert into public.incidents (user_id, event_id, kind, note, lat, lon)
  values (auth.uid(), add_incident.event, add_incident.kind, trim(coalesce(add_incident.note, '')), add_incident.lat, add_incident.lon);
end $$;

create function public.my_incidents() returns setof public.incidents
language sql security definer stable set search_path = '' as $$
  select * from public.incidents i where i.user_id = auth.uid() order by i.at desc limit 50
$$;

create function public.delete_incident(incident uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.incidents i where i.id = delete_incident.incident and i.user_id = auth.uid()
$$;

-- Incidentes vinculados a una rodada, para quien la dirige.
create function public.event_incidents(event uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', p.display_name, 'kind', i.kind, 'note', i.note, 'at', i.at) order by i.at), '[]'::jsonb)
  from public.incidents i join public.profiles p on p.id = i.user_id
  where i.event_id = event_incidents.event and public.manages_ride(event_incidents.event)
$$;

revoke all on function public.start_family_link(int), public.family_ping(double precision, double precision, real, int),
  public.family_sos(boolean), public.end_family_link(boolean), public.family_view(text),
  public.add_incident(text, text, uuid, double precision, double precision), public.my_incidents(),
  public.delete_incident(uuid), public.event_incidents(uuid) from public, anon, authenticated;
grant execute on function public.start_family_link(int), public.family_ping(double precision, double precision, real, int),
  public.family_sos(boolean), public.end_family_link(boolean), public.family_view(text),
  public.add_incident(text, text, uuid, double precision, double precision), public.my_incidents(),
  public.delete_incident(uuid), public.event_incidents(uuid) to authenticated;
grant execute on function public.family_view(text) to anon;
