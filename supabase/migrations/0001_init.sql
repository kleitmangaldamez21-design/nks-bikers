-- Nk's Bikers: esquema del MVP. Cada usuario solo ve y modifica sus propios datos (RLS).
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  bike text not null default '' check (char_length(bike) <= 80),
  updated_at timestamptz not null default now()
);

create table public.checklists (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 100),
  updated_at timestamptz not null default now()
);

create table public.routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  distance_m double precision not null check (distance_m >= 0),
  duration_s double precision not null check (duration_s >= 0),
  geometry jsonb not null,
  created_at timestamptz not null default now()
);

create table public.rides (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz not null check (ended_at >= started_at),
  distance_m double precision not null check (distance_m >= 0),
  moving_s double precision not null check (moving_s >= 0),
  max_speed_kmh double precision not null check (max_speed_kmh >= 0),
  track jsonb not null,
  created_at timestamptz not null default now()
);

create index routes_user_idx on public.routes (user_id, created_at desc);
create index rides_user_idx on public.rides (user_id, started_at desc);

alter table public.profiles enable row level security;
alter table public.checklists enable row level security;
alter table public.routes enable row level security;
alter table public.rides enable row level security;

create policy own_profile on public.profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy own_checklist on public.checklists for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_routes on public.routes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_rides on public.rides for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.profiles, public.checklists, public.routes, public.rides to authenticated;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'display_name', ''), 60));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
