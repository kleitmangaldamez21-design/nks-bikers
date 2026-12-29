-- Punto de llegada de las salidas (meet_* sigue siendo el punto de salida).
alter table public.events
  add column dest_name text check (char_length(dest_name) between 1 and 200),
  add column dest_lat double precision check (dest_lat between -90 and 90),
  add column dest_lon double precision check (dest_lon between -180 and 180);

create or replace function public.get_event(event uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object(
    'id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'level', e.level,
    'meet_name', e.meet_name, 'meet_lat', e.meet_lat, 'meet_lon', e.meet_lon,
    'dest_name', e.dest_name, 'dest_lat', e.dest_lat, 'dest_lon', e.dest_lon,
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
