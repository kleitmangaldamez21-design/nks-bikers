-- Pasaporte de Rutas, Fase 2: Guatemala, Honduras y Nicaragua, y ranking voluntario por país.

insert into public.tour_checkpoints (route_id, seq, lat, lon) values
  ('gt-antigua', 0, 14.64072, -90.51327),
  ('gt-antigua', 1, 14.56111, -90.73444),
  ('gt-pacaya', 0, 14.4774, -90.63489),
  ('gt-pacaya', 1, 14.41466, -90.63613),
  ('gt-atitlan', 0, 14.66111, -90.81944),
  ('gt-atitlan', 1, 14.77222, -91.18333),
  ('gt-atitlan', 2, 14.74185, -91.15676),
  ('gt-zunil', 0, 14.83472, -91.51806),
  ('gt-zunil', 1, 14.78463, -91.48345),
  ('gt-chichi', 0, 14.76181, -90.99247),
  ('gt-chichi', 1, 14.94333, -91.11116),
  ('gt-chichi', 2, 15.03085, -91.14871),
  ('gt-semuc', 0, 15.47083, -90.37083),
  ('gt-semuc', 1, 15.575, -89.979),
  ('gt-tikal', 0, 16.92258, -89.89941),
  ('gt-tikal', 1, 17.225, -89.6133),
  ('gt-quirigua', 0, 15.72778, -88.59444),
  ('gt-quirigua', 1, 15.2696, -89.0406),
  ('gt-monterrico', 0, 14.3009, -90.78581),
  ('gt-monterrico', 1, 13.9274, -90.82166),
  ('gt-monterrico', 2, 13.8942, -90.48),
  ('gt-champerico', 0, 14.53611, -91.67778),
  ('gt-champerico', 1, 14.29337, -91.91214),
  ('hn-copan', 0, 14.76667, -88.77917),
  ('hn-copan', 1, 14.8403, -89.1551),
  ('hn-gracias', 0, 14.76667, -88.77917),
  ('hn-gracias', 1, 14.59028, -88.58194),
  ('hn-valle-angeles', 0, 14.0818, -87.20681),
  ('hn-valle-angeles', 1, 14.1583, -87.04),
  ('hn-san-juancito', 0, 14.1583, -87.04),
  ('hn-san-juancito', 1, 14.22, -87.068),
  ('hn-ojojona', 0, 14.0818, -87.20681),
  ('hn-ojojona', 1, 13.93389, -87.29583),
  ('hn-comayagua', 0, 14.0818, -87.20681),
  ('hn-comayagua', 1, 14.45139, -87.6375),
  ('hn-cedeno', 0, 13.30028, -87.19083),
  ('hn-cedeno', 1, 13.1727, -87.4317),
  ('hn-tela', 0, 15.75971, -86.78221),
  ('hn-tela', 1, 15.77425, -87.46731),
  ('hn-trujillo', 0, 15.75971, -86.78221),
  ('hn-trujillo', 1, 15.91667, -85.95417),
  ('hn-omoa', 0, 15.50417, -88.025),
  ('hn-omoa', 1, 15.774, -88.037),
  ('ni-masaya', 0, 12.13282, -86.2504),
  ('ni-masaya', 1, 11.97444, -86.09417),
  ('ni-mombacho', 0, 11.92988, -85.95602),
  ('ni-mombacho', 1, 11.75696, -86.05286),
  ('ni-pueblos-blancos', 0, 11.97444, -86.09417),
  ('ni-pueblos-blancos', 1, 11.91197, -86.07383),
  ('ni-pueblos-blancos', 2, 11.90624, -86.07343),
  ('ni-pueblos-blancos', 3, 11.90518, -86.09446),
  ('ni-granada', 0, 11.97444, -86.09417),
  ('ni-granada', 1, 11.92988, -85.95602),
  ('ni-matagalpa', 0, 12.92559, -85.91747),
  ('ni-matagalpa', 1, 13.09103, -86.00234),
  ('ni-somoto', 0, 13.09185, -86.35384),
  ('ni-somoto', 1, 13.36502, -86.39846),
  ('ni-somoto', 2, 13.48082, -86.58208),
  ('ni-sjds', 0, 11.43716, -85.82632),
  ('ni-sjds', 1, 11.25292, -85.87049),
  ('ni-penitas', 0, 12.43787, -86.87804),
  ('ni-penitas', 1, 12.3622, -87.0208),
  ('ni-corinto', 0, 12.62937, -87.13105),
  ('ni-corinto', 1, 12.4825, -87.17304),
  ('ni-boquita', 0, 11.85812, -86.23922),
  ('ni-boquita', 1, 11.648, -86.353),
  ('ni-boquita', 2, 11.682, -86.384)
on conflict (route_id, seq) do update set lat = excluded.lat, lon = excluded.lon;

-- Las fotos de evidencia ahora admiten las rutas de los cuatro países.
drop policy "tour_photos_insert" on storage.objects;
create policy "tour_photos_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'tour-photos' and name ~ ('^' || auth.uid()::text || '/(sv|gt|hn|ni)-[a-z-]+\.jpg$'));

-- Ranking: estar en la tabla es haber aceptado participar.
create table public.tour_ranking_members (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.tour_ranking_members enable row level security;

create function public.set_tour_ranking(joined boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  if set_tour_ranking.joined then
    insert into public.tour_ranking_members values (auth.uid()) on conflict do nothing;
  else
    delete from public.tour_ranking_members m where m.user_id = auth.uid();
  end if;
end $$;

-- Solo nombre y cantidad de sellos verificados. Las filas se entregan a quien también participa.
create function public.tour_ranking(country text) returns jsonb
language sql security definer stable set search_path = '' as $$
  with scores as (
    select m.user_id, coalesce(nullif(p.display_name, ''), 'Sin nombre') as name, count(s.route_id) as routes
    from public.tour_ranking_members m
    left join public.profiles p on p.id = m.user_id
    join public.tour_stamps s on s.user_id = m.user_id and s.verified
      and split_part(s.route_id, '-', 1) = lower(tour_ranking.country)
    group by m.user_id, p.display_name
  ), me as (
    select exists (select 1 from public.tour_ranking_members x where x.user_id = auth.uid()) as joined
  )
  select jsonb_build_object(
    'joined', me.joined,
    'participants', (select count(*) from scores),
    'rows', case when me.joined then (
      select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'me', t.user_id = auth.uid(), 'routes', t.routes)
        order by t.routes desc, t.name), '[]'::jsonb)
      from (select * from scores order by routes desc, name limit 50) t)
    else '[]'::jsonb end)
  from me where auth.uid() is not null
$$;

revoke all on function public.set_tour_ranking(boolean), public.tour_ranking(text) from public, anon;
grant execute on function public.set_tour_ranking(boolean), public.tour_ranking(text) to authenticated;
