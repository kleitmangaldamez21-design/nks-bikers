-- Control de la rodada: quién inició, cierre, mensajes al grupo, "voy a ayudar" e informe de participación.

alter table public.events
  add column started_at timestamptz,
  add column started_by uuid references auth.users(id) on delete set null,
  add column closed_at timestamptz;

alter table public.event_live add column helping uuid references auth.users(id) on delete set null;

-- Bitácora de estados (sin posiciones).
create table public.ride_log (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null,
  at timestamptz not null default now()
);
create table public.ride_messages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now()
);
create index ride_log_idx on public.ride_log (event_id, at);
create index ride_messages_idx on public.ride_messages (event_id, created_at desc);
-- Sin permisos directos: todo pasa por las funciones.
alter table public.ride_log enable row level security;
alter table public.ride_messages enable row level security;

create function public.log_ride_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.status = old.status and new.joined_at = old.joined_at then return new; end if;
  insert into public.ride_log (event_id, user_id, status) values (new.event_id, new.user_id, new.status);
  if new.status <> 'removed' then
    update public.events e set started_at = now(), started_by = new.user_id
    where e.id = new.event_id and e.started_at is null;
  end if;
  -- Quien ya está bien, llegó o se fue deja de esperar ayuda.
  if new.status in ('ok', 'arrived', 'left', 'removed') then
    update public.event_live l set helping = null where l.event_id = new.event_id and l.helping = new.user_id;
  end if;
  return new;
end $$;
create trigger ride_status_log after insert or update of status, joined_at on public.event_live
  for each row execute function public.log_ride_status();

-- Una rodada cerrada deja de recibir ubicaciones.
create or replace function public.ride_open(event uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.events e where e.id = ride_open.event and e.closed_at is null
    and now() between e.starts_at - interval '3 hours' and e.starts_at + interval '18 hours')
$$;

-- Dirigen la rodada quien la organiza y quien va de líder.
create function public.manages_ride(event uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.events e where e.id = manages_ride.event
    and (e.owner_id = auth.uid() or (e.leader_id = auth.uid() and public.is_going(e.id))))
$$;

create function public.ride_extra(event uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object(
    'can_manage', public.manages_ride(e.id),
    'started_at', e.started_at, 'closed_at', e.closed_at,
    'started_by', (select p.display_name from public.profiles p where p.id = e.started_by),
    'helpers', coalesce((select jsonb_agg(jsonb_build_object('helper', l.user_id, 'target', l.helping))
      from public.event_live l where l.event_id = e.id and l.helping is not null
        and l.status not in ('left', 'removed')), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(m order by m.created_at desc) from (
        select x.id, x.body, x.created_at, x.user_id, p.display_name as name
        from public.ride_messages x join public.profiles p on p.id = x.user_id
        where x.event_id = e.id order by x.created_at desc limit 5) m), '[]'::jsonb))
  from public.events e
  where e.id = ride_extra.event and public.is_going(e.id)
    and not exists (select 1 from public.event_live l where l.event_id = e.id and l.user_id = auth.uid() and l.status = 'removed')
$$;

create function public.send_ride_message(event uuid, body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.manages_ride(send_ride_message.event) or not public.ride_open(send_ride_message.event) then
    raise exception 'No autorizado';
  end if;
  if (select count(*) from public.ride_messages m where m.event_id = send_ride_message.event) >= 100 then
    raise exception 'Demasiados mensajes';
  end if;
  insert into public.ride_messages (event_id, user_id, body)
  values (send_ride_message.event, auth.uid(), trim(send_ride_message.body));
end $$;

-- Con null se deja de ayudar.
create function public.offer_help(event uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if offer_help.target is not null and (offer_help.target = auth.uid() or not exists (
      select 1 from public.event_live l where l.event_id = offer_help.event and l.user_id = offer_help.target
        and l.status in ('fuel', 'mechanic', 'help'))) then
    raise exception 'Esa persona no está pidiendo ayuda';
  end if;
  update public.event_live l set helping = offer_help.target
  where l.event_id = offer_help.event and l.user_id = auth.uid() and l.status not in ('left', 'removed')
    and public.is_going(offer_help.event) and public.ride_open(offer_help.event);
  if not found then raise exception 'Activa el modo rodada primero'; end if;
end $$;

-- Cerrar borra las posiciones del grupo. Se puede reabrir si fue un error.
create function public.close_ride(event uuid, closed boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.manages_ride(close_ride.event) then raise exception 'No autorizado'; end if;
  update public.events set closed_at = case when close_ride.closed then now() end where id = close_ride.event;
  if close_ride.closed then
    update public.event_live l set lat = null, lon = null, speed_kmh = null, battery = null, helping = null
    where l.event_id = close_ride.event;
  end if;
end $$;

create function public.ride_report(event uuid) returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object(
    'title', e.title, 'starts_at', e.starts_at, 'started_at', e.started_at, 'closed_at', e.closed_at,
    'started_by', (select p.display_name from public.profiles p where p.id = e.started_by),
    'riders', coalesce((select jsonb_agg(jsonb_build_object('name', p.display_name,
        'status', l.status, 'joined_at', (select min(g.at) from public.ride_log g where g.event_id = e.id and g.user_id = r.user_id),
        'finished_at', case when l.status in ('arrived', 'left') then l.status_at end) order by p.display_name)
      from public.event_rsvps r join public.profiles p on p.id = r.user_id
      left join public.event_live l on l.event_id = e.id and l.user_id = r.user_id
      where r.event_id = e.id and r.going), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('name', p.display_name, 'status', g.status, 'at', g.at) order by g.at, g.id)
      from public.ride_log g join public.profiles p on p.id = g.user_id where g.event_id = e.id), '[]'::jsonb))
  from public.events e where e.id = ride_report.event and public.manages_ride(e.id)
$$;

revoke all on function public.log_ride_status(), public.manages_ride(uuid), public.ride_extra(uuid),
  public.send_ride_message(uuid, text), public.offer_help(uuid, uuid), public.close_ride(uuid, boolean),
  public.ride_report(uuid) from public, anon, authenticated;
grant execute on function public.ride_extra(uuid), public.send_ride_message(uuid, text),
  public.offer_help(uuid, uuid), public.close_ride(uuid, boolean), public.ride_report(uuid) to authenticated;
