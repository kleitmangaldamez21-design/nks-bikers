-- Pasaporte de Rutas: sellos con evidencia (recorrido GPS + foto en el punto final).

create table public.tour_checkpoints (
  route_id text not null, seq int not null, lat double precision not null, lon double precision not null,
  primary key (route_id, seq)
);
-- Sin políticas: solo lo leen las funciones de abajo.
alter table public.tour_checkpoints enable row level security;

insert into public.tour_checkpoints (route_id, seq, lat, lon) values
  ('sv-cerro-verde', 0, 13.9089, -89.4958),
  ('sv-cerro-verde', 1, 13.8322, -89.6336),
  ('sv-boqueron', 0, 13.6769, -89.2797),
  ('sv-boqueron', 1, 13.7342, -89.2944),
  ('sv-conchagua', 0, 13.3369, -87.8439),
  ('sv-conchagua', 1, 13.3078, -87.8647),
  ('sv-alegria', 0, 13.4833, -88.4667),
  ('sv-alegria', 1, 13.505, -88.488),
  ('sv-surf-city', 0, 13.4883, -89.3222),
  ('sv-surf-city', 1, 13.4945, -89.383),
  ('sv-surf-city', 2, 13.4975, -89.4395),
  ('sv-cobanos', 0, 13.7189, -89.7242),
  ('sv-cobanos', 1, 13.525, -89.806),
  ('sv-jiquilisco', 0, 13.35, -88.45),
  ('sv-jiquilisco', 1, 13.3167, -88.5833),
  ('sv-jiquilisco', 2, 13.2833, -88.55),
  ('sv-barra-santiago', 0, 13.5928, -89.8275),
  ('sv-barra-santiago', 1, 13.6906, -89.9992),
  ('sv-el-cuco', 0, 13.4833, -88.1833),
  ('sv-el-cuco', 1, 13.18, -88.12),
  ('sv-joya-ceren', 0, 13.6769, -89.2797),
  ('sv-joya-ceren', 1, 13.8005, -89.389),
  ('sv-joya-ceren', 2, 13.8276, -89.3569),
  ('sv-tazumal', 0, 13.9942, -89.5597),
  ('sv-tazumal', 1, 13.9885, -89.6715),
  ('sv-tazumal', 2, 13.9795, -89.6741),
  ('sv-flores', 0, 13.7189, -89.7242),
  ('sv-flores', 1, 13.7775, -89.7367),
  ('sv-flores', 2, 13.8414, -89.7456),
  ('sv-flores', 3, 13.86, -89.8011),
  ('sv-flores', 4, 13.8703, -89.8486),
  ('sv-flores', 5, 13.9214, -89.845),
  ('sv-suchitoto', 0, 13.739, -89.057),
  ('sv-suchitoto', 1, 13.9381, -89.0278),
  ('sv-pital', 0, 14.3167, -89.1667),
  ('sv-pital', 1, 14.3333, -89.1833),
  ('sv-pital', 2, 14.35, -89.12),
  ('sv-perquin', 0, 13.695, -88.1056),
  ('sv-perquin', 1, 13.95, -88.1667);

create table public.tour_stamps (
  user_id uuid not null references auth.users(id) on delete cascade,
  route_id text not null,
  verified boolean not null,
  -- El sello se conserva aunque después se borre el recorrido.
  ride_id uuid references public.rides(id) on delete set null,
  ridden_at timestamptz not null,
  distance_m double precision,
  photo_path text,
  primary key (user_id, route_id)
);
alter table public.tour_stamps enable row level security;

create function public.my_tour_stamps() returns setof public.tour_stamps
language sql security definer stable set search_path = '' as $$
  select * from public.tour_stamps s where s.user_id = auth.uid()
$$;

-- Exige que el recorrido sea propio, que pase a menos de 1 km de cada punto de la ruta
-- y que la foto exista. El 90 % del trazado lo comprueba la app antes de llamar.
create function public.stamp_tour(route text, ride uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.rides; photo text := auth.uid()::text || '/' || stamp_tour.route || '.jpg';
begin
  select * into r from public.rides x where x.id = stamp_tour.ride and x.user_id = auth.uid();
  if not found then raise exception 'Recorrido no encontrado'; end if;
  if not exists (select 1 from public.tour_checkpoints c where c.route_id = stamp_tour.route) then
    raise exception 'Ruta desconocida';
  end if;
  if exists (
    select 1 from public.tour_checkpoints c where c.route_id = stamp_tour.route and not exists (
      select 1 from jsonb_array_elements(r.track) p
      where sqrt(power(((p->>0)::float8 - c.lat) * 111320, 2)
               + power(((p->>1)::float8 - c.lon) * 111320 * cos(radians(c.lat)), 2)) <= 1000)
  ) then raise exception 'El recorrido no pasa por todos los puntos de la ruta'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'tour-photos' and o.name = photo) then
    raise exception 'Falta la foto del punto final';
  end if;
  insert into public.tour_stamps values (auth.uid(), stamp_tour.route, true, r.id, r.started_at, r.distance_m, photo)
    on conflict (user_id, route_id) do update set
      verified = true, ride_id = excluded.ride_id, ridden_at = excluded.ridden_at,
      distance_m = excluded.distance_m, photo_path = excluded.photo_path
    -- Se conserva la primera vez que se completó.
    where not public.tour_stamps.verified;
end $$;

-- "Visitada sin verificar": no cuenta para niveles. Repetir la llamada la quita.
create function public.toggle_tour_visit(route text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sin sesión'; end if;
  if not exists (select 1 from public.tour_checkpoints c where c.route_id = toggle_tour_visit.route) then
    raise exception 'Ruta desconocida';
  end if;
  delete from public.tour_stamps s where s.user_id = auth.uid() and s.route_id = toggle_tour_visit.route and not s.verified;
  if not found then
    insert into public.tour_stamps (user_id, route_id, verified, ridden_at)
      values (auth.uid(), toggle_tour_visit.route, false, now())
      on conflict (user_id, route_id) do nothing;
  end if;
end $$;

-- Fotos de evidencia: depósito privado, cada quien ve y borra solo las suyas.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tour-photos', 'tour-photos', false, 2097152, array['image/jpeg']);

create policy "tour_photos_select" on storage.objects for select to authenticated
  using (bucket_id = 'tour-photos' and split_part(name, '/', 1) = auth.uid()::text);
create policy "tour_photos_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'tour-photos' and name ~ ('^' || auth.uid()::text || '/sv-[a-z-]+\.jpg$'));
create policy "tour_photos_update" on storage.objects for update to authenticated
  using (bucket_id = 'tour-photos' and split_part(name, '/', 1) = auth.uid()::text);
create policy "tour_photos_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'tour-photos' and split_part(name, '/', 1) = auth.uid()::text);

revoke all on function public.my_tour_stamps(), public.stamp_tour(text, uuid), public.toggle_tour_visit(text) from public, anon;
grant execute on function public.my_tour_stamps(), public.stamp_tour(text, uuid), public.toggle_tour_visit(text) to authenticated;
