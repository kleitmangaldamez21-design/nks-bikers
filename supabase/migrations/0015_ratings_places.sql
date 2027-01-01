-- Calificación completa de rutas (seguridad, servicios, experiencia general) y más tipos de lugar.
-- No borra datos: las calificaciones anteriores quedan sin estos tres puntos.

alter table public.shared_route_ratings
  add column safety int check (safety between 1 and 5),
  add column services int check (services between 1 and 5),
  add column overall int check (overall between 1 and 5);

-- Completa una calificación ya hecha con rate_route. Null deja el punto sin calificar.
create function public.rate_route_more(route uuid, safety int, services int, overall int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.shared_route_ratings m
  set safety = rate_route_more.safety, services = rate_route_more.services, overall = rate_route_more.overall
  where m.route_id = rate_route_more.route and m.user_id = auth.uid();
  if not found then raise exception 'Califica primero la ruta'; end if;
end $$;

create function public.shared_routes_scores()
returns table (route_id uuid, safety numeric, services numeric, overall numeric, my_extra jsonb)
language sql security definer stable set search_path = '' as $$
  select r.id, round(avg(x.safety), 1), round(avg(x.services), 1), round(avg(x.overall), 1),
    (select jsonb_build_object('safety', m.safety, 'services', m.services, 'overall', m.overall)
     from public.shared_route_ratings m where m.route_id = r.id and m.user_id = auth.uid())
  from public.shared_routes r
  left join public.shared_route_ratings x on x.route_id = r.id
  where auth.uid() is not null and (r.user_id = auth.uid() or not public.is_hidden('route', r.id))
  group by r.id
$$;

revoke all on function public.rate_route_more(uuid, int, int, int), public.shared_routes_scores() from public, anon;
grant execute on function public.rate_route_more(uuid, int, int, int), public.shared_routes_scores() to authenticated;

-- Hospedaje, turismo y descanso. Solo amplía la lista permitida.
alter table public.places drop constraint places_kind_check;
alter table public.places add constraint places_kind_check
  check (kind in ('food', 'fuel', 'viewpoint', 'workshop', 'other', 'lodging', 'tourism', 'rest'));
