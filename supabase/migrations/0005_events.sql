-- Salidas: cualquiera con sesión que tenga el enlace (id aleatorio) puede verla y confirmar.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  meet_name text not null check (char_length(meet_name) between 1 and 200),
  meet_lat double precision not null check (meet_lat between -90 and 90),
  meet_lon double precision not null check (meet_lon between -180 and 180),
  starts_at timestamptz not null,
  level text not null check (level in ('Principiante', 'Intermedio', 'Avanzado')),
  notes text not null default '' check (char_length(notes) <= 500),
  route jsonb check (route is null or (jsonb_typeof(route) = 'array' and jsonb_array_length(route) <= 1500)),
  distance_m double precision,
  duration_s double precision,
  created_at timestamptz not null default now()
);

create table public.event_rsvps (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  going boolean not null,
  primary key (event_id, user_id)
);

alter table public.events enable row level security;
alter table public.event_rsvps enable row level security;
create policy own_events on public.events for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
grant select, insert, update, delete on public.events to authenticated;
-- Las confirmaciones solo se consultan y cambian con las funciones de abajo.

create function public.join_own_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.event_rsvps values (new.id, new.owner_id, true);
  return new;
end $$;
create trigger event_owner_goes after insert on public.events
  for each row execute function public.join_own_event();

create function public.get_event(event uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object(
    'id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'level', e.level,
    'meet_name', e.meet_name, 'meet_lat', e.meet_lat, 'meet_lon', e.meet_lon,
    'notes', e.notes, 'route', e.route, 'distance_m', e.distance_m, 'duration_s', e.duration_s,
    'is_owner', e.owner_id = auth.uid(),
    'owner_name', (select p.display_name from public.profiles p where p.id = e.owner_id),
    'my_going', (select r.going from public.event_rsvps r where r.event_id = e.id and r.user_id = auth.uid()),
    'riders', coalesce((
      select jsonb_agg(p.display_name order by p.display_name)
      from public.event_rsvps r join public.profiles p on p.id = r.user_id
      where r.event_id = e.id and r.going), '[]'::jsonb))
  from public.events e
  where e.id = get_event.event and auth.uid() is not null
$$;

create function public.rsvp(event uuid, is_going boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  insert into public.event_rsvps values (rsvp.event, auth.uid(), is_going)
    on conflict (event_id, user_id) do update set going = excluded.going;
end $$;

-- Próximas salidas que organizo o respondí.
create function public.my_events() returns table (
  id uuid, title text, starts_at timestamptz, level text, meet_name text,
  is_owner boolean, my_going boolean, going_count bigint)
language sql security definer stable set search_path = '' as $$
  select e.id, e.title, e.starts_at, e.level, e.meet_name, e.owner_id = auth.uid(), mine.going,
    (select count(*) from public.event_rsvps r where r.event_id = e.id and r.going)
  from public.events e
  join public.event_rsvps mine on mine.event_id = e.id and mine.user_id = auth.uid()
  where e.starts_at > now() - interval '12 hours'
  order by e.starts_at
$$;

revoke all on function public.join_own_event(), public.get_event(uuid), public.rsvp(uuid, boolean), public.my_events()
  from public, anon;
grant execute on function public.get_event(uuid), public.rsvp(uuid, boolean), public.my_events() to authenticated;
