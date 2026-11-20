-- =====================================================================
-- PraxisFunk – Datenbankschema für Supabase (Postgres)
-- Einmalig im Supabase-Dashboard unter "SQL Editor" ausführen.
-- Ein Supabase-Projekt = eine Praxis.
-- =====================================================================

-- ---------- Tabellen ----------

create table if not exists public.profiles (
  id          text primary key,                 -- = auth.users.id
  name        text not null,
  role_title  text not null default 'ZFA',
  is_admin    boolean not null default false,
  color       text not null default '#0E9F9A',
  phone       text,
  status      text,
  created_at  timestamptz not null default now()
);

create table if not exists public.channels (
  id          text primary key default gen_random_uuid()::text,
  name        text not null default '',
  description text,
  kind        text not null check (kind in ('group', 'direct')),
  member_ids  text[] not null default '{}',
  created_by  text references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.messages (
  id          text primary key default gen_random_uuid()::text,
  channel_id  text not null references public.channels(id) on delete cascade,
  author_id   text not null references public.profiles(id) on delete cascade,
  text        text not null,
  urgent      boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists messages_channel_idx on public.messages(channel_id, created_at desc);

create table if not exists public.channel_reads (
  id           text primary key,               -- channel_id:user_id
  channel_id   text not null references public.channels(id) on delete cascade,
  user_id      text not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now()
);

create table if not exists public.news (
  id                    text primary key default gen_random_uuid()::text,
  author_id             text not null references public.profiles(id) on delete cascade,
  title                 text not null,
  body                  text not null,
  category              text not null default 'Allgemein',
  pinned                boolean not null default false,
  requires_confirmation boolean not null default false,
  created_at            timestamptz not null default now()
);

create table if not exists public.news_reads (
  id          text primary key,                 -- news_id:user_id
  news_id     text not null references public.news(id) on delete cascade,
  user_id     text not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table if not exists public.tasks (
  id          text primary key default gen_random_uuid()::text,
  title       text not null,
  description text,
  assignee_id text references public.profiles(id) on delete set null,
  created_by  text not null references public.profiles(id) on delete cascade,
  due_date    date,
  priority    text not null default 'normal' check (priority in ('niedrig', 'normal', 'hoch')),
  category    text not null default 'Allgemein',
  done        boolean not null default false,
  done_by     text references public.profiles(id) on delete set null,
  done_at     timestamptz,
  created_at  timestamptz not null default now()
);

create table if not exists public.shifts (
  id          text primary key default gen_random_uuid()::text,
  user_id     text not null references public.profiles(id) on delete cascade,
  date        date not null,
  kind        text not null,
  start_time  text not null,
  end_time    text not null,
  area        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists shifts_date_idx on public.shifts(date);

create table if not exists public.absences (
  id          text primary key default gen_random_uuid()::text,
  user_id     text not null references public.profiles(id) on delete cascade,
  type        text not null,
  start_date  date not null,
  end_date    date not null,
  note        text,
  status      text not null default 'beantragt' check (status in ('beantragt', 'genehmigt', 'abgelehnt')),
  decided_by  text references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists public.documents (
  id           text primary key default gen_random_uuid()::text,
  title        text not null,
  category     text not null,
  body         text not null,
  version      int  not null default 1,
  requires_ack boolean not null default false,
  author_id    text references public.profiles(id) on delete set null,
  updated_at   timestamptz not null default now(),
  created_at   timestamptz not null default now()
);

create table if not exists public.document_acks (
  id          text primary key,                 -- document_id:user_id:version
  document_id text not null references public.documents(id) on delete cascade,
  user_id     text not null references public.profiles(id) on delete cascade,
  version     int  not null,
  created_at  timestamptz not null default now()
);

-- ---------- Hilfsfunktionen ----------

create or replace function public.me() returns text
language sql stable as $$ select auth.uid()::text $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()::text), false)
$$;

create or replace function public.is_member(ch text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.channels where id = ch and auth.uid()::text = any(member_ids))
$$;

-- Neues Konto → Profil anlegen. Die erste registrierte Person wird Admin.
-- Alle neuen Mitarbeitenden kommen automatisch in den Kanal "Praxisteam".
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
begin
  select not exists (select 1 from public.profiles) into first_user;
  insert into public.profiles (id, name, role_title, is_admin, color)
  values (
    new.id::text,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'role_title', 'ZFA'),
    first_user,
    (array['#0E9F9A','#3B82F6','#8B5CF6','#F59E0B','#10B981','#EC4899','#EF4444','#6366F1'])[1 + floor(random() * 8)::int]
  );
  insert into public.channels (id, name, description, kind, member_ids, created_by)
  values ('praxisteam', 'Praxisteam', 'Allgemeiner Austausch für alle', 'group', array[new.id::text], new.id::text)
  on conflict (id) do update set member_ids = array_append(channels.member_ids, new.id::text);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Nur Admins dürfen Admin-Rechte vergeben.
create or replace function public.protect_admin_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_admin is distinct from old.is_admin and not public.is_admin() then
    raise exception 'Nur Admins dürfen Admin-Rechte ändern';
  end if;
  return new;
end $$;

drop trigger if exists profiles_protect_admin on public.profiles;
create trigger profiles_protect_admin before update on public.profiles
  for each row execute function public.protect_admin_flag();

-- ---------- Row Level Security ----------

alter table public.profiles      enable row level security;
alter table public.channels      enable row level security;
alter table public.messages      enable row level security;
alter table public.channel_reads enable row level security;
alter table public.news          enable row level security;
alter table public.news_reads    enable row level security;
alter table public.tasks         enable row level security;
alter table public.shifts        enable row level security;
alter table public.absences      enable row level security;
alter table public.documents     enable row level security;
alter table public.document_acks enable row level security;

-- Profile
create policy "profiles_read"   on public.profiles for select to authenticated using (true);
create policy "profiles_update" on public.profiles for update to authenticated
  using (id = public.me() or public.is_admin()) with check (id = public.me() or public.is_admin());

-- Chats: nur Mitglieder sehen Kanal und Nachrichten
create policy "channels_read"   on public.channels for select to authenticated using (public.me() = any(member_ids));
create policy "channels_insert" on public.channels for insert to authenticated
  with check (created_by = public.me() and public.me() = any(member_ids));
create policy "channels_update" on public.channels for update to authenticated
  using (created_by = public.me() or public.is_admin());
create policy "channels_delete" on public.channels for delete to authenticated
  using (created_by = public.me() or public.is_admin());

create policy "messages_read"   on public.messages for select to authenticated using (public.is_member(channel_id));
create policy "messages_insert" on public.messages for insert to authenticated
  with check (author_id = public.me() and public.is_member(channel_id));
create policy "messages_update" on public.messages for update to authenticated using (author_id = public.me());
create policy "messages_delete" on public.messages for delete to authenticated
  using (author_id = public.me() or public.is_admin());

create policy "reads_own" on public.channel_reads for all to authenticated
  using (user_id = public.me()) with check (user_id = public.me());

-- Pinnwand: alle lesen, Admins schreiben
create policy "news_read"  on public.news for select to authenticated using (true);
create policy "news_write" on public.news for all to authenticated
  using (public.is_admin() or author_id = public.me()) with check (public.is_admin());

create policy "news_reads_read"   on public.news_reads for select to authenticated using (true);
create policy "news_reads_insert" on public.news_reads for insert to authenticated with check (user_id = public.me());
create policy "news_reads_update" on public.news_reads for update to authenticated using (user_id = public.me());

-- Aufgaben: alle können anlegen und abhaken
create policy "tasks_read"   on public.tasks for select to authenticated using (true);
create policy "tasks_insert" on public.tasks for insert to authenticated with check (created_by = public.me());
create policy "tasks_update" on public.tasks for update to authenticated using (true);
create policy "tasks_delete" on public.tasks for delete to authenticated
  using (created_by = public.me() or public.is_admin());

-- Dienstplan: alle lesen, Admins planen
create policy "shifts_read"  on public.shifts for select to authenticated using (true);
create policy "shifts_write" on public.shifts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Abwesenheiten: eigene Anträge stellen, Admins genehmigen
create policy "absences_read"   on public.absences for select to authenticated using (true);
create policy "absences_insert" on public.absences for insert to authenticated
  with check (user_id = public.me() and (status = 'beantragt' or type = 'Krank' or public.is_admin()));
create policy "absences_update" on public.absences for update to authenticated
  using (public.is_admin() or (user_id = public.me() and status = 'beantragt'))
  with check (public.is_admin() or status = 'beantragt');
create policy "absences_delete" on public.absences for delete to authenticated
  using (public.is_admin() or (user_id = public.me() and status = 'beantragt'));

-- Dokumente / QM: alle lesen, Admins pflegen
create policy "documents_read"  on public.documents for select to authenticated using (true);
create policy "documents_write" on public.documents for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "acks_read"   on public.document_acks for select to authenticated using (true);
create policy "acks_insert" on public.document_acks for insert to authenticated with check (user_id = public.me());
create policy "acks_update" on public.document_acks for update to authenticated using (user_id = public.me());

-- ---------- Realtime ----------
-- Änderungen werden live an alle Geräte verteilt (RLS gilt auch hier).
alter table public.messages      replica identity full;
alter table public.channels      replica identity full;

do $$
declare t text;
begin
  foreach t in array array['profiles','channels','messages','channel_reads','news','news_reads','tasks','shifts','absences','documents','document_acks']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
