-- =====================================================================
-- PraxisFunk – Update „Arbeitszeitmodell“
-- Nur für BESTEHENDE Datenbanken: einmal im Supabase-Dashboard unter "SQL Editor" ausführen.
-- Neue Installationen brauchen das nicht – dort ist alles in schema.sql enthalten.
-- Das Skript kann gefahrlos mehrfach ausgeführt werden.
-- =====================================================================

-- Pause in Minuten (leer = gesetzliche Mindestpause). "if not exists", damit das Skript
-- auch auf eine bestehende Datenbank angewendet werden kann.
alter table public.shifts add column if not exists break_minutes int check (break_minutes >= 0);

-- Arbeitsvertrag: Wochenstunden, Arbeitstage (0 = Mo … 5 = Sa), Urlaub, Start des Arbeitszeitkontos
create table if not exists public.employments (
  id              text primary key,             -- = user_id
  user_id         text not null unique references public.profiles(id) on delete cascade,
  weekly_hours    real not null check (weekly_hours >= 0 and weekly_hours <= 60),
  work_days       int[] not null default '{0,1,2,3,4}',
  vacation_days   int check (vacation_days >= 0),
  account_start   date not null default current_date,
  opening_balance real not null default 0,
  updated_at      timestamptz not null default now()
);

-- Verfügbarkeit je Wochentag (kein Eintrag = ganztags verfügbar)
create table if not exists public.availabilities (
  id          text primary key,                 -- user_id:weekday
  user_id     text not null references public.profiles(id) on delete cascade,
  weekday     int  not null check (weekday between 0 and 5),
  start_time  text,
  end_time    text,
  note        text,
  updated_at  timestamptz not null default now(),
  unique (user_id, weekday)
);

-- Korrekturen am Arbeitszeitkonto (Feiertage, Mehrarbeit, Auszahlung …)
create table if not exists public.time_adjustments (
  id          text primary key default gen_random_uuid()::text,
  user_id     text not null references public.profiles(id) on delete cascade,
  date        date not null,
  hours       real not null,
  note        text not null default '',
  created_by  text references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- Schichttausch: anbieten → übernehmen/tauschen → Praxisleitung bestätigt
create table if not exists public.shift_swaps (
  id               text primary key default gen_random_uuid()::text,
  shift_id         text not null references public.shifts(id) on delete cascade,
  requester_id     text not null references public.profiles(id) on delete cascade,
  target_id        text references public.profiles(id) on delete cascade,
  taker_id         text references public.profiles(id) on delete set null,
  counter_shift_id text references public.shifts(id) on delete set null,
  note             text,
  status           text not null default 'offen'
                   check (status in ('offen', 'angenommen', 'genehmigt', 'abgelehnt', 'zurückgezogen')),
  decided_by       text references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now()
);

alter table public.employments      enable row level security;
alter table public.availabilities   enable row level security;
alter table public.time_adjustments enable row level security;
alter table public.shift_swaps      enable row level security;

-- Arbeitsverträge & Arbeitszeitkonto: jede:r sieht nur die eigenen Daten, Admins alle
drop policy if exists "employments_read" on public.employments;
drop policy if exists "employments_write" on public.employments;
create policy "employments_read"  on public.employments for select to authenticated
  using (user_id = public.me() or public.is_admin());
create policy "employments_write" on public.employments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "adjustments_read" on public.time_adjustments;
drop policy if exists "adjustments_write" on public.time_adjustments;
create policy "adjustments_read"  on public.time_adjustments for select to authenticated
  using (user_id = public.me() or public.is_admin());
create policy "adjustments_write" on public.time_adjustments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Verfügbarkeit: für alle sichtbar (Transparenz bei der Planung), pflegen selbst oder Admins
drop policy if exists "availabilities_read" on public.availabilities;
drop policy if exists "availabilities_write" on public.availabilities;
create policy "availabilities_read"  on public.availabilities for select to authenticated using (true);
create policy "availabilities_write" on public.availabilities for all to authenticated
  using (user_id = public.me() or public.is_admin()) with check (user_id = public.me() or public.is_admin());

-- Schichttausch: nur eigene Schichten anbieten; übernehmen kann, wer angesprochen ist;
-- wirksam wird der Tausch erst, wenn ein Admin ihn bestätigt (nur Admins dürfen Schichten ändern).
drop policy if exists "swaps_read" on public.shift_swaps;
drop policy if exists "swaps_insert" on public.shift_swaps;
drop policy if exists "swaps_update" on public.shift_swaps;
drop policy if exists "swaps_delete" on public.shift_swaps;
create policy "swaps_read"   on public.shift_swaps for select to authenticated using (true);
create policy "swaps_insert" on public.shift_swaps for insert to authenticated
  with check (
    requester_id = public.me() and status = 'offen'
    and exists (select 1 from public.shifts s where s.id = shift_id and s.user_id = public.me())
  );
create policy "swaps_update" on public.shift_swaps for update to authenticated
  using (
    public.is_admin() or requester_id = public.me() or taker_id = public.me()
    or (status = 'offen' and (target_id is null or target_id = public.me()))
  )
  with check (
    public.is_admin()
    or (requester_id = public.me() and status in ('offen', 'zurückgezogen'))
    or (taker_id = public.me() and status = 'angenommen' and requester_id <> public.me())
    or (taker_id is null and status = 'offen')
  );
create policy "swaps_delete" on public.shift_swaps for delete to authenticated
  using (requester_id = public.me() or public.is_admin());

-- Realtime
do $$
declare t text;
begin
  foreach t in array array['employments','availabilities','time_adjustments','shift_swaps']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
