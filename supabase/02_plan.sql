-- Plan d'entraînement : objectif, semaines, séances.
-- À exécuter une fois dans Supabase : SQL Editor → New query → coller → Run.
-- Lecture publique (clé publishable), écriture réservée aux comptes listés dans public.admins.

create table if not exists public.plan_goal (
  id int primary key default 1 check (id = 1),
  name text not null default '',
  date date,
  distance_km numeric,
  elevation_m int,
  target_time text,
  updated_at timestamptz not null default now()
);

create table if not exists public.weeks (
  id uuid primary key default gen_random_uuid(),
  start date not null
);

create table if not exists public.sessions (
  id text primary key,
  week_id uuid not null references public.weeks (id) on delete cascade,
  position int not null default 0,
  title text not null default '',
  is_key boolean not null default false,
  duration text,
  elevation text,
  description text,
  blocks jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists sessions_week_idx on public.sessions (week_id, position);

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

alter table public.plan_goal enable row level security;
alter table public.weeks enable row level security;
alter table public.sessions enable row level security;
alter table public.admins enable row level security;

do $$
declare t text;
begin
  foreach t in array array['plan_goal', 'weeks', 'sessions'] loop
    execute format('drop policy if exists "lecture" on public.%I', t);
    execute format('drop policy if exists "admin" on public.%I', t);
    execute format('create policy "lecture" on public.%I for select to anon, authenticated using (true)', t);
    execute format('create policy "admin" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

drop policy if exists "moi" on public.admins;
create policy "moi" on public.admins for select to authenticated using (user_id = auth.uid());

grant select on public.plan_goal, public.weeks, public.sessions to anon, authenticated;
grant insert, update, delete on public.plan_goal, public.weeks, public.sessions to authenticated;
grant select on public.admins to authenticated;

-- Enregistre tout le plan d'un coup (une transaction), depuis l'admin.
-- Les séances et semaines absentes du plan envoyé sont supprimées.
create or replace function public.save_plan(payload jsonb) returns void
language plpgsql security invoker set search_path = public as $$
declare
  w jsonb;
  s jsonb;
  wid uuid;
  pos int;
begin
  if not public.is_admin() then
    raise exception 'Réservé aux admins' using errcode = '42501';
  end if;

  insert into plan_goal (id, name, date, distance_km, elevation_m, target_time, updated_at)
  values (
    1,
    coalesce(payload -> 'goal' ->> 'name', ''),
    nullif(payload -> 'goal' ->> 'date', '')::date,
    nullif(payload -> 'goal' ->> 'distanceKm', '')::numeric,
    nullif(payload -> 'goal' ->> 'elevationM', '')::int,
    payload -> 'goal' ->> 'targetTime',
    now()
  )
  on conflict (id) do update set
    name = excluded.name, date = excluded.date, distance_km = excluded.distance_km,
    elevation_m = excluded.elevation_m, target_time = excluded.target_time, updated_at = now();

  delete from sessions where id not in (
    select x ->> 'id'
    from jsonb_array_elements(payload -> 'weeks') wk, jsonb_array_elements(wk -> 'sessions') x
    where x ->> 'id' is not null
  );
  delete from weeks where id not in (
    select (wk ->> 'id')::uuid from jsonb_array_elements(payload -> 'weeks') wk where wk ->> 'id' is not null
  );

  for w in select value from jsonb_array_elements(payload -> 'weeks') loop
    wid := coalesce(nullif(w ->> 'id', '')::uuid, gen_random_uuid());
    insert into weeks (id, start) values (wid, (w ->> 'start')::date)
    on conflict (id) do update set start = excluded.start;

    pos := 0;
    for s in select value from jsonb_array_elements(w -> 'sessions') loop
      insert into sessions (id, week_id, position, title, is_key, duration, elevation, description, blocks, updated_at)
      values (
        s ->> 'id', wid, pos, coalesce(s ->> 'title', ''), coalesce((s ->> 'key')::boolean, false),
        s ->> 'duration', nullif(s ->> 'elevation', ''), s ->> 'description', coalesce(s -> 'blocks', '[]'::jsonb), now()
      )
      on conflict (id) do update set
        week_id = excluded.week_id, position = excluded.position, title = excluded.title, is_key = excluded.is_key,
        duration = excluded.duration, elevation = excluded.elevation, description = excluded.description,
        blocks = excluded.blocks, updated_at = now();
      pos := pos + 1;
    end loop;
  end loop;
end $$;

revoke all on function public.save_plan(jsonb) from public, anon;
grant execute on function public.save_plan(jsonb) to authenticated;

-- Pour te donner les droits d'admin, après avoir créé ton compte
-- (Authentication → Users → Add user → Create new user, « Auto Confirm User » coché) :
--   insert into public.admins (user_id) select id from auth.users where email = 'ton@email';
