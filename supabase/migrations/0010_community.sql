-- Comunidad: clasificación voluntaria del club, rutas compartidas y lugares recomendados.

-- Cada quien decide si sus kilómetros entran a la clasificación. Al salir del club se pierde.
alter table public.club_members add column ranking boolean not null default false;

create function public.set_ranking(joined boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.club_members m set ranking = set_ranking.joined where m.user_id = auth.uid();
end $$;

-- Null si no estás en un club. Las filas solo se entregan a quien también participa.
create function public.club_ranking(since timestamptz) returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object(
    'joined', me.ranking,
    'participants', (select count(*) from public.club_members x where x.club_id = me.club_id and x.ranking),
    'rows', case when me.ranking then (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.distance_m desc, t.name), '[]'::jsonb)
      from (
        select coalesce(nullif(p.display_name, ''), 'Sin nombre') as name, m.user_id = auth.uid() as me,
          coalesce(sum(r.distance_m), 0) as distance_m, count(r.id) as rides
        from public.club_members m
        left join public.profiles p on p.id = m.user_id
        left join public.rides r on r.user_id = m.user_id
          and r.started_at >= greatest(since, now() - interval '32 days') and r.started_at <= now()
        where m.club_id = me.club_id and m.ranking
        group by m.user_id, p.display_name
      ) t)
    else '[]'::jsonb end)
  from public.club_members me where me.user_id = auth.uid()
$$;

-- Denuncias: con 3 se oculta para todos; quien denuncia deja de verlo al momento.
create table public.content_flags (
  kind text not null check (kind in ('route', 'place')),
  target uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (kind, target, user_id)
);
alter table public.content_flags enable row level security;

create function public.flag_content(kind text, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  insert into public.content_flags values (flag_content.kind, flag_content.target, auth.uid()) on conflict do nothing;
end $$;

create function public.is_hidden(kind text, target uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select count(*) >= 3 or coalesce(bool_or(f.user_id = auth.uid()), false)
  from public.content_flags f where f.kind = is_hidden.kind and f.target = is_hidden.target
$$;

-- Rutas publicadas: una copia sin el principio ni el final (la app los recorta antes de enviar).
create table public.shared_routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  distance_m double precision not null check (distance_m >= 0),
  duration_s double precision not null check (duration_s >= 0),
  geometry jsonb not null check (jsonb_typeof(geometry) = 'array' and jsonb_array_length(geometry) between 2 and 600),
  created_at timestamptz not null default now(),
  unique (user_id, source_id)
);

create table public.shared_route_ratings (
  route_id uuid not null references public.shared_routes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  scenery int not null check (scenery between 1 and 5),
  road int not null check (road between 1 and 5),
  difficulty int not null check (difficulty between 1 and 5),
  primary key (route_id, user_id)
);
alter table public.shared_routes enable row level security;
alter table public.shared_route_ratings enable row level security;

create function public.publish_route(source uuid, name text, distance_m double precision,
  duration_s double precision, geometry jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  if (select count(*) from public.shared_routes r where r.user_id = auth.uid()) >= 50 then
    raise exception 'Límite de rutas publicadas';
  end if;
  insert into public.shared_routes (user_id, source_id, name, distance_m, duration_s, geometry)
  values (auth.uid(), publish_route.source, trim(publish_route.name), publish_route.distance_m,
    publish_route.duration_s, publish_route.geometry)
  on conflict (user_id, source_id) do update set name = excluded.name, distance_m = excluded.distance_m,
    duration_s = excluded.duration_s, geometry = excluded.geometry;
end $$;

create function public.shared_routes_list()
returns table (id uuid, name text, distance_m double precision, duration_s double precision, author text,
  mine boolean, ratings bigint, scenery numeric, road numeric, difficulty numeric, my_rating jsonb)
language sql security definer stable set search_path = '' as $$
  select r.id, r.name, r.distance_m, r.duration_s, coalesce(nullif(p.display_name, ''), 'Sin nombre'),
    r.user_id = auth.uid(), v.n, v.scenery, v.road, v.difficulty,
    (select jsonb_build_object('scenery', m.scenery, 'road', m.road, 'difficulty', m.difficulty)
     from public.shared_route_ratings m where m.route_id = r.id and m.user_id = auth.uid())
  from public.shared_routes r
  left join public.profiles p on p.id = r.user_id
  cross join lateral (
    select count(*) as n, round(avg(x.scenery), 1) as scenery, round(avg(x.road), 1) as road,
      round(avg(x.difficulty), 1) as difficulty
    from public.shared_route_ratings x where x.route_id = r.id) v
  where auth.uid() is not null and (r.user_id = auth.uid() or not public.is_hidden('route', r.id))
  order by r.created_at desc
  limit 100
$$;

create function public.shared_route_line(route uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select r.geometry from public.shared_routes r
  where r.id = route and auth.uid() is not null and (r.user_id = auth.uid() or not public.is_hidden('route', r.id))
$$;

create function public.rate_route(route uuid, scenery int, road int, difficulty int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.shared_routes r
      where r.id = rate_route.route and r.user_id <> auth.uid()) then
    raise exception 'No autorizado';
  end if;
  insert into public.shared_route_ratings
    values (rate_route.route, auth.uid(), rate_route.scenery, rate_route.road, rate_route.difficulty)
    on conflict (route_id, user_id) do update
      set scenery = excluded.scenery, road = excluded.road, difficulty = excluded.difficulty;
end $$;

create function public.delete_shared_route(route uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shared_routes r where r.id = delete_shared_route.route and r.user_id = auth.uid();
end $$;

-- Lugares recomendados.
create table public.places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('food', 'fuel', 'viewpoint', 'workshop', 'other')),
  name text not null check (char_length(name) between 1 and 80),
  note text not null default '' check (char_length(note) <= 200),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  created_at timestamptz not null default now()
);
create table public.place_likes (
  place_id uuid not null references public.places(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (place_id, user_id)
);
alter table public.places enable row level security;
alter table public.place_likes enable row level security;

create function public.add_place(kind text, name text, note text, lat double precision, lon double precision) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  if (select count(*) from public.places p
      where p.user_id = auth.uid() and p.created_at > now() - interval '24 hours') >= 10 then
    raise exception 'Límite diario de lugares';
  end if;
  insert into public.places (user_id, kind, name, note, lat, lon)
  values (auth.uid(), add_place.kind, trim(add_place.name), trim(coalesce(add_place.note, '')), add_place.lat, add_place.lon);
end $$;

-- Con ubicación, los más cercanos primero; sin ella, los más recomendados.
create function public.places_list(near_lat double precision, near_lon double precision)
returns table (id uuid, kind text, name text, note text, lat double precision, lon double precision,
  author text, mine boolean, likes bigint, liked boolean)
language sql security definer stable set search_path = '' as $$
  select s.id, s.kind, s.name, s.note, s.lat, s.lon, coalesce(nullif(p.display_name, ''), 'Sin nombre'),
    s.user_id = auth.uid(), v.n,
    exists (select 1 from public.place_likes m where m.place_id = s.id and m.user_id = auth.uid())
  from public.places s
  left join public.profiles p on p.id = s.user_id
  cross join lateral (select count(*) as n from public.place_likes x where x.place_id = s.id) v
  where auth.uid() is not null and (s.user_id = auth.uid() or not public.is_hidden('place', s.id))
  order by case when near_lat is not null and near_lon is not null
      then power(s.lat - near_lat, 2) + power((s.lon - near_lon) * cos(radians(near_lat)), 2) end,
    v.n desc, s.created_at desc
  limit 100
$$;

create function public.like_place(place uuid, liked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or exists (select 1 from public.places p
      where p.id = like_place.place and p.user_id = auth.uid()) then
    raise exception 'No autorizado';
  end if;
  if like_place.liked then
    insert into public.place_likes values (like_place.place, auth.uid()) on conflict do nothing;
  else
    delete from public.place_likes l where l.place_id = like_place.place and l.user_id = auth.uid();
  end if;
end $$;

create function public.delete_place(place uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.places p where p.id = delete_place.place and p.user_id = auth.uid();
end $$;

revoke all on function public.set_ranking(boolean), public.club_ranking(timestamptz),
  public.flag_content(text, uuid), public.is_hidden(text, uuid),
  public.publish_route(uuid, text, double precision, double precision, jsonb), public.shared_routes_list(),
  public.shared_route_line(uuid), public.rate_route(uuid, int, int, int), public.delete_shared_route(uuid),
  public.add_place(text, text, text, double precision, double precision),
  public.places_list(double precision, double precision), public.like_place(uuid, boolean),
  public.delete_place(uuid) from public, anon;
grant execute on function public.set_ranking(boolean), public.club_ranking(timestamptz),
  public.flag_content(text, uuid),
  public.publish_route(uuid, text, double precision, double precision, jsonb), public.shared_routes_list(),
  public.shared_route_line(uuid), public.rate_route(uuid, int, int, int), public.delete_shared_route(uuid),
  public.add_place(text, text, text, double precision, double precision),
  public.places_list(double precision, double precision), public.like_place(uuid, boolean),
  public.delete_place(uuid) to authenticated;
