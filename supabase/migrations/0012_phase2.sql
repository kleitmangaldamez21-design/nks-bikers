-- Fase 2: varias motos, historial y documentos; viajes, gastos y pagos; rutas favoritas.

create table public.bikes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  brand text not null default '' check (char_length(brand) <= 40),
  model text not null check (char_length(model) between 1 and 60),
  year integer check (year between 1900 and 2100),
  cc integer check (cc between 1 and 3000),
  km_per_l numeric(5,1) check (km_per_l > 0 and km_per_l <= 150),
  odometer_km integer not null default 0 check (odometer_km between 0 and 2000000),
  odometer_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index bikes_user_idx on public.bikes (user_id);
alter table public.bikes enable row level security;
create policy own_bikes on public.bikes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.bikes to authenticated;

create function public.owns_bike(bike uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.bikes b where b.id = owns_bike.bike and b.user_id = auth.uid())
$$;

-- La moto que ya tenía cada quien en su garaje pasa a la nueva tabla.
insert into public.bikes (user_id, model, odometer_km, odometer_at)
select p.id, left(coalesce(nullif(trim(p.bike), ''), 'Mi moto'), 60), p.odometer_km, p.odometer_at
from public.profiles p
where trim(p.bike) <> '' or p.odometer_km > 0
  or exists (select 1 from public.services s where s.user_id = p.id);

alter table public.services add column bike_id uuid references public.bikes(id) on delete cascade;
update public.services s set bike_id = b.id from public.bikes b where b.user_id = s.user_id;
drop policy own_services on public.services;
create policy own_services on public.services for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.owns_bike(bike_id));

create table public.bike_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bike_id uuid not null references public.bikes(id) on delete cascade,
  kind text not null check (char_length(kind) between 1 and 60),
  done_on date not null,
  km integer not null check (km between 0 and 2000000),
  cost numeric(10,2) not null default 0 check (cost >= 0),
  notes text not null default '' check (char_length(notes) <= 300),
  created_at timestamptz not null default now()
);
create table public.bike_docs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bike_id uuid not null references public.bikes(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  expires_on date not null
);
create index bike_logs_idx on public.bike_logs (bike_id, done_on desc);
create index bike_docs_idx on public.bike_docs (user_id, expires_on);
alter table public.bike_logs enable row level security;
alter table public.bike_docs enable row level security;
create policy own_logs on public.bike_logs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.owns_bike(bike_id));
create policy own_docs on public.bike_docs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.owns_bike(bike_id));
grant select, insert, update, delete on public.bike_logs, public.bike_docs to authenticated;

-- Los recorridos grabados se suman a una moto solo cuando la persona lo confirma.
alter table public.rides add column bike_id uuid references public.bikes(id) on delete set null;

create function public.pending_meters(bike uuid) returns double precision
language sql security definer stable set search_path = '' as $$
  select coalesce(sum(r.distance_m), 0) from public.bikes b
  join public.rides r on r.user_id = b.user_id and r.bike_id is null and r.started_at > b.odometer_at
  where b.id = pending_meters.bike and b.user_id = auth.uid()
$$;

create function public.add_ride_km(bike uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare total double precision; since timestamptz; result integer;
begin
  select b.odometer_at into since from public.bikes b where b.id = add_ride_km.bike and b.user_id = auth.uid() for update;
  if since is null then raise exception 'No autorizado'; end if;
  with taken as (
    update public.rides r set bike_id = add_ride_km.bike
    where r.user_id = auth.uid() and r.bike_id is null and r.started_at > since
    returning r.distance_m)
  select coalesce(sum(distance_m), 0) into total from taken;
  update public.bikes b set odometer_km = least(2000000, b.odometer_km + round(total / 1000)::int), odometer_at = now()
    where b.id = add_ride_km.bike returning b.odometer_km into result;
  return result;
end $$;

-- Rutas favoritas (los permisos de la tabla ya limitan cada ruta a su dueño).
alter table public.routes add column favorite boolean not null default false;

-- Extremos de cada recorrido propio, para reconocer las rutas frecuentes sin descargar todo el trazado.
create function public.my_ride_ends() returns table (
  id uuid, started_at timestamptz, distance_m double precision, start_point jsonb, end_point jsonb)
language sql security definer stable set search_path = '' as $$
  select r.id, r.started_at, r.distance_m, r.track->0, r.track->-1 from public.rides r
  where r.user_id = auth.uid() and jsonb_typeof(r.track) = 'array' and jsonb_array_length(r.track) > 1
  order by r.started_at desc limit 300
$$;

-- Viajes. Si se ligan a una salida, participan quienes confirmaron "Voy".
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid references public.events(id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on and ends_on - starts_on <= 90),
  budget numeric(10,2) not null default 0 check (budget >= 0),
  distance_km integer not null default 0 check (distance_km between 0 and 100000),
  created_at timestamptz not null default now()
);
create table public.trip_stages (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  day date not null,
  title text not null check (char_length(title) between 1 and 80),
  lodging text not null default '' check (char_length(lodging) <= 120),
  notes text not null default '' check (char_length(notes) <= 300)
);
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trip_id uuid references public.trips(id) on delete set null,
  category text not null check (category in ('fuel', 'food', 'lodging', 'toll', 'other')),
  amount numeric(10,2) not null check (amount > 0 and amount <= 1000000),
  spent_on date not null,
  note text not null default '' check (char_length(note) <= 200),
  liters numeric(6,2) check (liters > 0 and liters <= 200),
  shared boolean not null default false,
  receipt_path text,
  created_at timestamptz not null default now()
);
create table public.trip_payments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  amount numeric(10,2) not null check (amount > 0 and amount <= 1000000),
  created_at timestamptz not null default now()
);
create index expenses_trip_idx on public.expenses (trip_id);
create index expenses_user_idx on public.expenses (user_id, spent_on desc);
create index trip_stages_idx on public.trip_stages (trip_id, day);
-- Sin permisos directos: todo pasa por las funciones.
alter table public.trips enable row level security;
alter table public.trip_stages enable row level security;
alter table public.expenses enable row level security;
alter table public.trip_payments enable row level security;

create function public.in_trip(trip uuid, who uuid default auth.uid()) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.trips t where t.id = in_trip.trip and (t.owner_id = in_trip.who
    or exists (select 1 from public.event_rsvps r where r.event_id = t.event_id and r.user_id = in_trip.who and r.going)))
$$;

create function public.save_trip(trip uuid, name text, starts_on date, ends_on date,
  budget numeric, distance_km integer, event uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  if save_trip.event is not null and not public.owns_event(save_trip.event) then raise exception 'Solo tus salidas'; end if;
  if save_trip.trip is null then
    if (select count(*) from public.trips t where t.owner_id = auth.uid()) >= 200 then raise exception 'Demasiados viajes'; end if;
    insert into public.trips (owner_id, event_id, name, starts_on, ends_on, budget, distance_km)
    values (auth.uid(), save_trip.event, trim(save_trip.name), save_trip.starts_on, save_trip.ends_on,
      save_trip.budget, save_trip.distance_km) returning id into result;
  else
    update public.trips t set event_id = save_trip.event, name = trim(save_trip.name), starts_on = save_trip.starts_on,
      ends_on = save_trip.ends_on, budget = save_trip.budget, distance_km = save_trip.distance_km
    where t.id = save_trip.trip and t.owner_id = auth.uid() returning id into result;
    if result is null then raise exception 'No autorizado'; end if;
  end if;
  return result;
end $$;

create function public.delete_trip(trip uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.trips t where t.id = delete_trip.trip and t.owner_id = auth.uid()
$$;

-- Cada quien ve los gastos compartidos del viaje y los propios.
create function public.my_trips() returns table (
  id uuid, name text, starts_on date, ends_on date, budget numeric, distance_km integer, is_owner boolean, spent numeric)
language sql security definer stable set search_path = '' as $$
  select t.id, t.name, t.starts_on, t.ends_on, t.budget, t.distance_km, t.owner_id = auth.uid(),
    coalesce((select sum(x.amount) from public.expenses x
      where x.trip_id = t.id and (x.shared or x.user_id = auth.uid())), 0)
  from public.trips t where public.in_trip(t.id)
  order by t.starts_on desc limit 100
$$;

create function public.trip_detail(trip uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'name', t.name, 'starts_on', t.starts_on, 'ends_on', t.ends_on, 'budget', t.budget,
    'distance_km', t.distance_km, 'event_id', t.event_id, 'is_owner', t.owner_id = auth.uid(),
    'members', (select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name) order by p.display_name)
      from public.profiles p where public.in_trip(t.id, p.id)
        and (p.id = t.owner_id or p.id in (select r.user_id from public.event_rsvps r where r.event_id = t.event_id))),
    'expenses', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'user_id', x.user_id, 'category', x.category,
        'amount', x.amount, 'spent_on', x.spent_on, 'note', x.note, 'liters', x.liters, 'shared', x.shared,
        'receipt_path', x.receipt_path) order by x.spent_on, x.created_at)
      from public.expenses x where x.trip_id = t.id and (x.shared or x.user_id = auth.uid())), '[]'::jsonb),
    'stages', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'day', s.day, 'title', s.title,
        'lodging', s.lodging, 'notes', s.notes) order by s.day, s.title)
      from public.trip_stages s where s.trip_id = t.id), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', y.id, 'from_user', y.from_user,
        'to_user', y.to_user, 'amount', y.amount) order by y.created_at)
      from public.trip_payments y where y.trip_id = t.id), '[]'::jsonb))
  from public.trips t where t.id = trip_detail.trip and public.in_trip(t.id)
$$;

create function public.add_stage(trip uuid, day date, title text, lodging text, notes text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.trips t where t.id = add_stage.trip and t.owner_id = auth.uid()) then
    raise exception 'No autorizado';
  end if;
  if (select count(*) from public.trip_stages s where s.trip_id = add_stage.trip) >= 100 then raise exception 'Demasiadas etapas'; end if;
  insert into public.trip_stages (trip_id, day, title, lodging, notes)
  values (add_stage.trip, add_stage.day, trim(add_stage.title), trim(add_stage.lodging), trim(add_stage.notes));
end $$;

create function public.delete_stage(stage uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.trip_stages s using public.trips t
  where s.id = delete_stage.stage and t.id = s.trip_id and t.owner_id = auth.uid()
$$;

create function public.add_expense(trip uuid, category text, amount numeric, spent_on date, note text,
  liters numeric, shared boolean, receipt_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  if add_expense.trip is not null and not public.in_trip(add_expense.trip) then raise exception 'No participas en ese viaje'; end if;
  if add_expense.receipt_path is not null and split_part(add_expense.receipt_path, '/', 1) <> auth.uid()::text then
    raise exception 'Comprobante no válido';
  end if;
  if (select count(*) from public.expenses x where x.user_id = auth.uid()
      and x.created_at > now() - interval '1 day') >= 100 then raise exception 'Demasiados gastos hoy'; end if;
  insert into public.expenses (user_id, trip_id, category, amount, spent_on, note, liters, shared, receipt_path)
  values (auth.uid(), add_expense.trip, add_expense.category, add_expense.amount, add_expense.spent_on,
    trim(add_expense.note), add_expense.liters, add_expense.trip is not null and add_expense.shared, add_expense.receipt_path);
end $$;

-- Devuelve la ruta del comprobante para borrar el archivo.
create function public.delete_expense(expense uuid) returns text
language sql security definer set search_path = '' as $$
  delete from public.expenses x where x.id = delete_expense.expense and x.user_id = auth.uid() returning x.receipt_path
$$;

create function public.my_expenses() returns table (
  id uuid, trip_id uuid, trip_name text, category text, amount numeric, spent_on date, note text,
  liters numeric, receipt_path text)
language sql security definer stable set search_path = '' as $$
  select x.id, x.trip_id, t.name, x.category, x.amount, x.spent_on, x.note, x.liters, x.receipt_path
  from public.expenses x left join public.trips t on t.id = x.trip_id
  where x.user_id = auth.uid() order by x.spent_on desc, x.created_at desc limit 500
$$;

-- Un pago lo anota quien paga o quien recibe.
create function public.add_payment(trip uuid, from_user uuid, to_user uuid, amount numeric) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or auth.uid() not in (add_payment.from_user, add_payment.to_user)
      or add_payment.from_user = add_payment.to_user
      or not public.in_trip(add_payment.trip, add_payment.from_user)
      or not public.in_trip(add_payment.trip, add_payment.to_user) then
    raise exception 'No autorizado';
  end if;
  insert into public.trip_payments (trip_id, from_user, to_user, amount)
  values (add_payment.trip, add_payment.from_user, add_payment.to_user, add_payment.amount);
end $$;

create function public.delete_payment(payment uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.trip_payments y where y.id = delete_payment.payment and auth.uid() in (y.from_user, y.to_user)
$$;

-- Comprobantes: depósito privado. Nombre: <usuario>/<foto>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 2097152, array['image/jpeg']);

create function public.receipt_count() returns bigint
language sql security definer stable set search_path = '' as $$
  select count(*) from storage.objects o where o.bucket_id = 'receipts' and o.name like auth.uid()::text || '/%'
$$;

create function public.can_see_receipt(path text) returns boolean
language sql security definer stable set search_path = '' as $$
  select split_part(path, '/', 1) = auth.uid()::text or exists (select 1 from public.expenses x
    where x.receipt_path = path and x.shared and public.in_trip(x.trip_id))
$$;

create policy receipts_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.can_see_receipt(name));
create policy receipts_add on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and name ~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.jpg$')
    and public.receipt_count() < 500);
create policy receipts_remove on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and split_part(name, '/', 1) = auth.uid()::text);

create function public.my_receipt_paths() returns setof text
language sql security definer stable set search_path = '' as $$
  select o.name from storage.objects o where o.bucket_id = 'receipts' and split_part(o.name, '/', 1) = auth.uid()::text
$$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('owns_bike', 'pending_meters', 'add_ride_km', 'in_trip', 'save_trip', 'delete_trip', 'my_trips',
      'trip_detail', 'add_stage', 'delete_stage', 'add_expense', 'delete_expense', 'my_expenses', 'add_payment',
      'delete_payment', 'my_ride_ends', 'receipt_count', 'can_see_receipt', 'my_receipt_paths')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
-- Solo la usan las demás funciones.
revoke all on function public.in_trip(uuid, uuid) from authenticated;
