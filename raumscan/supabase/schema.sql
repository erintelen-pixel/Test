-- RaumScan: Cloud-Sync der Projekte (Supabase / Postgres)
-- Im Supabase-Dashboard unter "SQL Editor" ausführen.

create table if not exists public.raumscan_projects (
  owner uuid not null references auth.users (id) on delete cascade default auth.uid(),
  id text not null,
  name text not null default '',
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (owner, id)
);

alter table public.raumscan_projects enable row level security;

-- Jede Person sieht und bearbeitet nur ihre eigenen Projekte.
drop policy if exists "eigene Projekte lesen" on public.raumscan_projects;
create policy "eigene Projekte lesen" on public.raumscan_projects
  for select using (owner = auth.uid());

drop policy if exists "eigene Projekte anlegen" on public.raumscan_projects;
create policy "eigene Projekte anlegen" on public.raumscan_projects
  for insert with check (owner = auth.uid());

drop policy if exists "eigene Projekte ändern" on public.raumscan_projects;
create policy "eigene Projekte ändern" on public.raumscan_projects
  for update using (owner = auth.uid()) with check (owner = auth.uid());

drop policy if exists "eigene Projekte löschen" on public.raumscan_projects;
create policy "eigene Projekte löschen" on public.raumscan_projects
  for delete using (owner = auth.uid());
