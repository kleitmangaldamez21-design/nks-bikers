-- Muro del club: publicaciones, reacciones y comentarios. Todo queda dentro del club.

alter table public.content_flags drop constraint content_flags_kind_check;
alter table public.content_flags add constraint content_flags_kind_check
  check (kind in ('route', 'place', 'post', 'comment'));

create function public.my_club_id() returns uuid
language sql security definer stable set search_path = '' as $$
  select m.club_id from public.club_members m where m.user_id = auth.uid()
$$;

create function public.owns_my_club() returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.clubs c where c.id = public.my_club_id() and c.owner_id = auth.uid())
$$;

create table public.club_posts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 1000),
  photo text,
  created_at timestamptz not null default clock_timestamp(),
  check (body <> '' or photo is not null)
);
create index club_posts_recent on public.club_posts (club_id, created_at desc);

create table public.reactions (
  club_id uuid not null references public.clubs(id) on delete cascade,
  kind text not null check (kind in ('post', 'route', 'place')),
  target uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null check (reaction in ('love', 'like', 'fun', 'again')),
  primary key (club_id, kind, target, user_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  kind text not null check (kind in ('post', 'route', 'place')),
  target uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default clock_timestamp()
);
create index comments_target on public.comments (club_id, kind, target, created_at);

-- Sin permisos directos: todo pasa por las funciones de abajo.
alter table public.club_posts enable row level security;
alter table public.reactions enable row level security;
alter table public.comments enable row level security;

-- true si ese contenido aparece en el muro de mi club.
create function public.in_feed(kind text, target uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select case in_feed.kind
    when 'post' then exists (select 1 from public.club_posts p
      where p.id = in_feed.target and p.club_id = public.my_club_id()
        and (p.user_id = auth.uid() or not public.is_hidden('post', p.id)))
    when 'route' then exists (select 1 from public.shared_routes r
      join public.club_members m on m.user_id = r.user_id and m.club_id = public.my_club_id()
      where r.id = in_feed.target and (r.user_id = auth.uid() or not public.is_hidden('route', r.id)))
    when 'place' then exists (select 1 from public.places s
      join public.club_members m on m.user_id = s.user_id and m.club_id = public.my_club_id()
      where s.id = in_feed.target and (s.user_id = auth.uid() or not public.is_hidden('place', s.id)))
    else false end
$$;

create function public.add_post(body text, photo text) returns void
language plpgsql security definer set search_path = '' as $$
declare club uuid := public.my_club_id();
begin
  if club is null then raise exception 'No perteneces a un club'; end if;
  if (select count(*) from public.club_posts p
      where p.user_id = auth.uid() and p.created_at > now() - interval '24 hours') >= 20 then
    raise exception 'Límite diario de publicaciones';
  end if;
  if add_post.photo is not null
      and add_post.photo !~ ('^' || club || '/' || auth.uid() || '_[0-9a-f-]{36}\.jpg$') then
    raise exception 'Foto no válida';
  end if;
  insert into public.club_posts (club_id, user_id, body, photo)
  values (club, auth.uid(), trim(coalesce(add_post.body, '')), add_post.photo);
end $$;

-- Borra quien publicó o quien creó el club. Devuelve la foto para borrar el archivo.
create function public.delete_post(post uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare file text;
begin
  delete from public.club_posts p where p.id = delete_post.post and p.club_id = public.my_club_id()
    and (p.user_id = auth.uid() or public.owns_my_club())
  returning p.photo into file;
  if found then
    delete from public.reactions r where r.kind = 'post' and r.target = delete_post.post;
    delete from public.comments c where c.kind = 'post' and c.target = delete_post.post;
  end if;
  return file;
end $$;

-- Una reacción por persona; null la quita.
create function public.react(kind text, target uuid, reaction text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.in_feed(react.kind, react.target) then raise exception 'No autorizado'; end if;
  if react.reaction is null then
    delete from public.reactions r where r.club_id = public.my_club_id()
      and r.kind = react.kind and r.target = react.target and r.user_id = auth.uid();
  else
    insert into public.reactions values (public.my_club_id(), react.kind, react.target, auth.uid(), react.reaction)
      on conflict on constraint reactions_pkey do update set reaction = excluded.reaction;
  end if;
end $$;

create function public.add_comment(kind text, target uuid, body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.in_feed(add_comment.kind, add_comment.target) then raise exception 'No autorizado'; end if;
  if (select count(*) from public.comments c
      where c.user_id = auth.uid() and c.created_at > now() - interval '24 hours') >= 100 then
    raise exception 'Límite diario de comentarios';
  end if;
  insert into public.comments (club_id, kind, target, user_id, body)
  values (public.my_club_id(), add_comment.kind, add_comment.target, auth.uid(), trim(add_comment.body));
end $$;

create function public.comments_of(kind text, target uuid)
returns table (id uuid, author text, body text, created_at timestamptz, mine boolean, can_delete boolean)
language sql security definer stable set search_path = '' as $$
  select c.id, coalesce(nullif(p.display_name, ''), 'Sin nombre'), c.body, c.created_at,
    c.user_id = auth.uid(), c.user_id = auth.uid() or public.owns_my_club()
  from public.comments c left join public.profiles p on p.id = c.user_id
  where public.in_feed(comments_of.kind, comments_of.target) and c.club_id = public.my_club_id()
    and c.kind = comments_of.kind and c.target = comments_of.target
    and (c.user_id = auth.uid() or not public.is_hidden('comment', c.id))
  order by c.created_at
  limit 200
$$;

create function public.delete_comment(comment uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.comments c where c.id = delete_comment.comment
    and (c.user_id = auth.uid() or (c.club_id = public.my_club_id() and public.owns_my_club()));
end $$;

-- Publicaciones del club, más las rutas y lugares que compartan sus miembros. Lo más reciente primero.
create function public.club_feed(before timestamptz) returns jsonb
language sql security definer stable set search_path = '' as $$
  with me as (select public.my_club_id() as club),
  items as (
    select 'post' as kind, p.id, p.user_id, p.created_at, p.body, p.photo,
      null::text as title, null::double precision as distance_m, null::text as place_kind,
      null::double precision as lat, null::double precision as lon
    from public.club_posts p, me where p.club_id = me.club
    union all
    select 'route', r.id, r.user_id, r.created_at, '', null, r.name, r.distance_m, null, null, null
    from public.shared_routes r, me
    where r.user_id in (select m.user_id from public.club_members m where m.club_id = me.club)
    union all
    select 'place', s.id, s.user_id, s.created_at, s.note, null, s.name, null, s.kind, s.lat, s.lon
    from public.places s, me
    where s.user_id in (select m.user_id from public.club_members m where m.club_id = me.club)
  ),
  page as (
    select i.* from items i
    where (before is null or i.created_at < before)
      and (i.user_id = auth.uid() or not public.is_hidden(i.kind, i.id))
    order by i.created_at desc
    limit 20
  )
  select case when me.club is null then null else (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from (
      select g.kind, g.id, coalesce(nullif(p.display_name, ''), 'Sin nombre') as author,
        g.user_id = auth.uid() as mine,
        g.kind = 'post' and (g.user_id = auth.uid() or public.owns_my_club()) as can_delete,
        g.created_at, g.body, g.photo, g.title, g.distance_m, g.place_kind, g.lat, g.lon,
        (select coalesce(jsonb_object_agg(x.reaction, x.n), '{}'::jsonb) from (
          select r.reaction, count(*) as n from public.reactions r
          where r.club_id = me.club and r.kind = g.kind and r.target = g.id group by r.reaction) x) as reactions,
        (select r.reaction from public.reactions r where r.club_id = me.club and r.kind = g.kind
          and r.target = g.id and r.user_id = auth.uid()) as my_reaction,
        (select count(*) from public.comments c where c.club_id = me.club and c.kind = g.kind and c.target = g.id
          and (c.user_id = auth.uid() or not public.is_hidden('comment', c.id))) as comments
      from page g left join public.profiles p on p.id = g.user_id
    ) t) end
  from me
$$;

-- Fotos del muro: depósito privado. Nombre de archivo: <club>/<usuario>_<foto>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-photos', 'post-photos', false, 2097152, array['image/jpeg']);

create function public.can_post_photo(path text, action text) returns boolean
language plpgsql security definer stable set search_path = '' as $$
declare mine boolean; here boolean;
begin
  if auth.uid() is null or path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}_[0-9a-f-]{36}\.jpg$' then return false; end if;
  mine := split_part(split_part(path, '/', 2), '_', 1) = auth.uid()::text;
  here := coalesce(split_part(path, '/', 1) = public.my_club_id()::text, false);
  if action = 'subir' then
    return mine and here and (select count(*) from storage.objects o
      where o.bucket_id = 'post-photos' and o.name like '%/' || auth.uid()::text || '\_%') < 200;
  elsif action = 'borrar' then
    return mine or (here and public.owns_my_club());
  end if;
  return mine or here;
end $$;

create policy post_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'post-photos' and public.can_post_photo(name, 'ver'));
create policy post_photos_add on storage.objects for insert to authenticated
  with check (bucket_id = 'post-photos' and public.can_post_photo(name, 'subir'));
create policy post_photos_remove on storage.objects for delete to authenticated
  using (bucket_id = 'post-photos' and public.can_post_photo(name, 'borrar'));

-- Archivos que hay que borrar antes de eliminar la cuenta.
create function public.my_post_photo_paths() returns setof text
language sql security definer stable set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'post-photos' and split_part(split_part(o.name, '/', 2), '_', 1) = auth.uid()::text
$$;

revoke all on function public.my_club_id(), public.owns_my_club(), public.in_feed(text, uuid),
  public.add_post(text, text), public.delete_post(uuid), public.react(text, uuid, text),
  public.add_comment(text, uuid, text), public.comments_of(text, uuid), public.delete_comment(uuid),
  public.club_feed(timestamptz), public.can_post_photo(text, text), public.my_post_photo_paths()
  from public, anon;
grant execute on function public.my_club_id(), public.owns_my_club(),
  public.add_post(text, text), public.delete_post(uuid), public.react(text, uuid, text),
  public.add_comment(text, uuid, text), public.comments_of(text, uuid), public.delete_comment(uuid),
  public.club_feed(timestamptz), public.can_post_photo(text, text), public.my_post_photo_paths()
  to authenticated;
