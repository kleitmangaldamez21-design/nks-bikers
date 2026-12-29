-- Calificaciones y fotos de las salidas. Solo para quienes confirmaron que van.
create function public.is_going(event uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.event_rsvps r
    where r.event_id = is_going.event and r.user_id = auth.uid() and r.going)
$$;

create function public.owns_event(event uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.events e where e.id = owns_event.event and e.owner_id = auth.uid())
$$;

create table public.event_ratings (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 300),
  primary key (event_id, user_id)
);
-- Sin políticas: solo se usa con las funciones de abajo.
alter table public.event_ratings enable row level security;

create function public.rate_event(event uuid, stars int, comment text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_going(rate_event.event) then raise exception 'Solo califica quien confirmó'; end if;
  if not exists (select 1 from public.events e where e.id = rate_event.event and e.starts_at <= now()) then
    raise exception 'La salida aún no empieza';
  end if;
  insert into public.event_ratings values (rate_event.event, auth.uid(), rate_event.stars, trim(rate_event.comment))
    on conflict (event_id, user_id) do update set stars = excluded.stars, comment = excluded.comment;
end $$;

create function public.get_ratings(event uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object(
    'count', count(r.stars),
    'average', round(avg(r.stars), 1),
    'mine', (select jsonb_build_object('stars', m.stars, 'comment', m.comment)
             from public.event_ratings m where m.event_id = get_ratings.event and m.user_id = auth.uid()),
    'all', coalesce(jsonb_agg(jsonb_build_object('name', p.display_name, 'stars', r.stars, 'comment', r.comment)
             order by p.display_name) filter (where r.user_id is not null), '[]'::jsonb))
  from public.event_ratings r join public.profiles p on p.id = r.user_id
  where r.event_id = get_ratings.event and public.is_going(get_ratings.event)
$$;

-- El historial conserva las salidas de los últimos 180 días.
create or replace function public.my_events() returns table (
  id uuid, title text, starts_at timestamptz, level text, meet_name text,
  is_owner boolean, my_going boolean, going_count bigint)
language sql security definer stable set search_path = '' as $$
  select e.id, e.title, e.starts_at, e.level, e.meet_name, e.owner_id = auth.uid(), mine.going,
    (select count(*) from public.event_rsvps r where r.event_id = e.id and r.going)
  from public.events e
  join public.event_rsvps mine on mine.event_id = e.id and mine.user_id = auth.uid()
  where e.starts_at > now() - interval '180 days'
  order by e.starts_at
$$;

-- Fotos: depósito privado. Nombre de archivo: <salida>/<usuario>_<foto>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-photos', 'event-photos', false, 2097152, array['image/jpeg']);

create function public.my_photo_count(event uuid) returns bigint
language sql security definer stable set search_path = '' as $$
  select count(*) from storage.objects o
  where o.bucket_id = 'event-photos' and o.name like my_photo_count.event::text || '/' || auth.uid()::text || '\_%'
$$;

-- true si puede: 'ver', 'subir' o 'borrar' esa foto.
create function public.can_photo(path text, action text) returns boolean
language plpgsql security definer stable set search_path = '' as $$
declare event uuid; mine boolean;
begin
  if auth.uid() is null or path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}_[0-9a-f-]{36}\.jpg$' then return false; end if;
  event := split_part(path, '/', 1)::uuid;
  mine := split_part(split_part(path, '/', 2), '_', 1) = auth.uid()::text;
  if action = 'subir' then
    return mine and public.is_going(event) and public.my_photo_count(event) < 10;
  elsif action = 'borrar' then
    return mine or public.owns_event(event);
  end if;
  return mine or public.is_going(event) or public.owns_event(event);
end $$;

create policy event_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'event-photos' and public.can_photo(name, 'ver'));
create policy event_photos_add on storage.objects for insert to authenticated
  with check (bucket_id = 'event-photos' and public.can_photo(name, 'subir'));
create policy event_photos_remove on storage.objects for delete to authenticated
  using (bucket_id = 'event-photos' and public.can_photo(name, 'borrar'));

-- Archivos que hay que borrar antes de eliminar la cuenta.
create function public.my_photo_paths() returns setof text
language sql security definer stable set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'event-photos' and (
    split_part(split_part(o.name, '/', 2), '_', 1) = auth.uid()::text
    or split_part(o.name, '/', 1) in (select e.id::text from public.events e where e.owner_id = auth.uid()))
$$;

revoke all on function public.is_going(uuid), public.owns_event(uuid), public.rate_event(uuid, int, text),
  public.get_ratings(uuid), public.my_photo_count(uuid), public.can_photo(text, text), public.my_photo_paths()
  from public, anon;
grant execute on function public.is_going(uuid), public.owns_event(uuid), public.rate_event(uuid, int, text),
  public.get_ratings(uuid), public.my_photo_count(uuid), public.can_photo(text, text), public.my_photo_paths()
  to authenticated;
