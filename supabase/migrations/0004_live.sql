-- Ubicación en vivo. Solo se ve entre miembros del mismo club y mientras cada quien la comparta.
create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  owner_id uuid not null references auth.users(id) on delete cascade
);

create table public.club_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade
);

create table public.live_locations (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  speed_kmh double precision not null check (speed_kmh >= 0),
  track jsonb not null check (jsonb_typeof(track) = 'array' and jsonb_array_length(track) <= 600),
  updated_at timestamptz not null default now()
);

-- Los clubes solo se consultan y cambian con las funciones de abajo.
alter table public.clubs enable row level security;
alter table public.club_members enable row level security;
alter table public.live_locations enable row level security;
create policy own_location on public.live_locations for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.live_locations to authenticated;

-- La hora la pone el servidor.
create function public.touch_live() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger live_touch before insert or update on public.live_locations
  for each row execute function public.touch_live();

create function public.create_club(club_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  insert into public.clubs (name, owner_id) values (trim(club_name), auth.uid()) returning id into new_id;
  insert into public.club_members values (auth.uid(), new_id);
end $$;

create function public.join_club(club_code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare found_id uuid;
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  select id into found_id from public.clubs where code = upper(trim(club_code));
  if found_id is null then return false; end if;
  insert into public.club_members values (auth.uid(), found_id);
  return true;
end $$;

-- Si sale quien creó el club, el club se cierra.
create function public.leave_club() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.live_locations where user_id = auth.uid();
  delete from public.clubs where owner_id = auth.uid();
  delete from public.club_members where user_id = auth.uid();
end $$;

-- Solo quien creó el club puede expulsar; el código cambia para que no vuelva a entrar.
create function public.remove_member(member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare my_club uuid;
begin
  select id into my_club from public.clubs where owner_id = auth.uid();
  if my_club is null or member = auth.uid() then raise exception 'No autorizado'; end if;
  delete from public.club_members where user_id = member and club_id = my_club;
  if found then
    update public.clubs set code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)) where id = my_club;
  end if;
end $$;

create function public.my_club() returns table (name text, code text, is_owner boolean)
language sql security definer stable set search_path = '' as $$
  select c.name, c.code, c.owner_id = auth.uid()
  from public.clubs c join public.club_members m on m.club_id = c.id
  where m.user_id = auth.uid()
$$;

create function public.club_riders() returns table (
  user_id uuid, display_name text, bike text,
  lat double precision, lon double precision, speed_kmh double precision, track jsonb, updated_at timestamptz)
language sql security definer stable set search_path = '' as $$
  select m.user_id, p.display_name, p.bike, l.lat, l.lon, l.speed_kmh, l.track, l.updated_at
  from public.club_members me
  join public.club_members m on m.club_id = me.club_id and m.user_id <> me.user_id
  join public.profiles p on p.id = m.user_id
  left join public.live_locations l on l.user_id = m.user_id and l.updated_at > now() - interval '12 hours'
  where me.user_id = auth.uid()
  order by l.updated_at desc nulls last, p.display_name
$$;

revoke all on function public.create_club(text), public.join_club(text), public.leave_club(),
  public.remove_member(uuid), public.my_club(), public.club_riders() from public, anon;
grant execute on function public.create_club(text), public.join_club(text), public.leave_club(),
  public.remove_member(uuid), public.my_club(), public.club_riders() to authenticated;
