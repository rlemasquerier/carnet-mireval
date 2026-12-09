-- À exécuter une fois dans Supabase : SQL Editor → New query → coller → Run.
-- Une ligne par séance faite. Pas de ligne = pas faite.

create table if not exists public.session_status (
  session_id text primary key,
  done_at timestamptz not null default now()
);

alter table public.session_status enable row level security;

-- Le site utilise la clé publique (anon) : lecture, cochage et décochage autorisés.
-- Rien d'autre n'est stocké dans le projet Supabase.
drop policy if exists "lecture publique" on public.session_status;
drop policy if exists "cocher" on public.session_status;
drop policy if exists "recocher" on public.session_status;
drop policy if exists "decocher" on public.session_status;

create policy "lecture publique" on public.session_status for select to anon, authenticated using (true);
create policy "cocher" on public.session_status for insert to anon
  with check (session_id ~ '^[A-Za-z0-9_-]{1,40}$');
create policy "recocher" on public.session_status for update to anon
  using (true) with check (session_id ~ '^[A-Za-z0-9_-]{1,40}$');
create policy "decocher" on public.session_status for delete to anon using (true);

grant select, insert, update, delete on public.session_status to anon;
