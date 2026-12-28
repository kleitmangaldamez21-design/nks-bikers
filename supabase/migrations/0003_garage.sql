-- Mi garaje: odómetro y mantenimientos.
alter table public.profiles
  add column odometer_km integer not null default 0 check (odometer_km between 0 and 2000000),
  add column odometer_at timestamptz not null default now();

create table public.services (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (char_length(kind) between 1 and 60),
  done_km integer not null check (done_km between 0 and 2000000),
  every_km integer not null check (every_km between 1 and 200000),
  created_at timestamptz not null default now()
);

create index services_user_idx on public.services (user_id);
alter table public.services enable row level security;
create policy own_services on public.services for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.services to authenticated;
