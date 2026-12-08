/**
 * Domain-Modell der Praxis-App.
 * Feldnamen sind bewusst snake_case, damit sie 1:1 den Spalten der
 * Supabase-Tabellen entsprechen (siehe supabase/schema.sql).
 */

export type RoleTitle =
  | 'Zahnärztin/Zahnarzt'
  | 'Praxismanagement'
  | 'ZFA'
  | 'ZMP / Prophylaxe'
  | 'ZMV / Verwaltung'
  | 'Rezeption'
  | 'Auszubildende/r'
  | 'Zahntechnik';

export type Profile = {
  id: string;
  name: string;
  role_title: RoleTitle;
  is_admin: boolean;
  color: string;
  phone?: string | null;
  status?: string | null;
  created_at: string;
};

export type Channel = {
  id: string;
  name: string;
  description?: string | null;
  kind: 'group' | 'direct';
  member_ids: string[];
  created_by: string;
  created_at: string;
};

export type Message = {
  id: string;
  channel_id: string;
  author_id: string;
  text: string;
  urgent: boolean;
  created_at: string;
};

export type ChannelRead = {
  id: string; // `${channel_id}:${user_id}`
  channel_id: string;
  user_id: string;
  last_read_at: string;
};

export type NewsCategory = 'Allgemein' | 'Organisation' | 'Hygiene' | 'Fortbildung' | 'Termine' | 'Wichtig';

export type News = {
  id: string;
  author_id: string;
  title: string;
  body: string;
  category: NewsCategory;
  pinned: boolean;
  requires_confirmation: boolean;
  created_at: string;
};

export type NewsRead = {
  id: string; // `${news_id}:${user_id}`
  news_id: string;
  user_id: string;
  created_at: string;
};

export type TaskPriority = 'niedrig' | 'normal' | 'hoch';

export type Task = {
  id: string;
  title: string;
  description?: string | null;
  assignee_id?: string | null; // null = ganzes Team
  created_by: string;
  due_date?: string | null; // YYYY-MM-DD
  priority: TaskPriority;
  category: string;
  done: boolean;
  done_by?: string | null;
  done_at?: string | null;
  created_at: string;
};

export type ShiftKind = 'Früh' | 'Spät' | 'Ganztags' | 'Notdienst' | 'Berufsschule';

export type Shift = {
  id: string;
  user_id: string;
  date: string; // YYYY-MM-DD
  kind: ShiftKind;
  start_time: string; // HH:MM
  end_time: string;
  /** Pause in Minuten; leer = gesetzliche Mindestpause (§ 4 ArbZG). */
  break_minutes?: number | null;
  area: string;
  created_at: string;
};

export type AbsenceType = 'Urlaub' | 'Krank' | 'Fortbildung' | 'Überstundenabbau' | 'Sonstiges';
export type AbsenceStatus = 'beantragt' | 'genehmigt' | 'abgelehnt';

export type Absence = {
  id: string;
  user_id: string;
  type: AbsenceType;
  start_date: string;
  end_date: string;
  note?: string | null;
  status: AbsenceStatus;
  decided_by?: string | null;
  created_at: string;
};

/**
 * Arbeitsvertrag (nur Admins pflegen). `id` = `user_id`.
 * Wochentage: 0 = Montag … 5 = Samstag.
 */
export type Employment = {
  id: string;
  user_id: string;
  weekly_hours: number;
  work_days: number[];
  /** Jahresurlaub in Tagen; leer = anteilig aus dem Vollzeitanspruch berechnet. */
  vacation_days?: number | null;
  /** Ab diesem Datum zählt das Arbeitszeitkonto. */
  account_start: string;
  /** Übertrag aus der Zeit davor (Stunden, +/-). */
  opening_balance: number;
  updated_at: string;
};

/**
 * Verfügbarkeit an einem Wochentag. `id` = `${user_id}:${weekday}`.
 * Kein Eintrag = ganztags verfügbar. `start_time`/`end_time` leer = an diesem Tag nicht verfügbar.
 */
export type Availability = {
  id: string;
  user_id: string;
  weekday: number;
  start_time?: string | null;
  end_time?: string | null;
  note?: string | null;
  updated_at: string;
};

/** Korrektur am Arbeitszeitkonto, z. B. Feiertag, Mehrarbeit, Auszahlung. */
export type TimeAdjustment = {
  id: string;
  user_id: string;
  date: string;
  hours: number;
  note: string;
  created_by: string;
  created_at: string;
};

export type SwapStatus = 'offen' | 'angenommen' | 'genehmigt' | 'abgelehnt' | 'zurückgezogen';

/** Schichttausch: anbieten → Kolleg:in übernimmt oder tauscht → Praxisleitung bestätigt. */
export type ShiftSwap = {
  id: string;
  shift_id: string;
  requester_id: string;
  /** Nur an diese Person gerichtet; leer = an alle. */
  target_id?: string | null;
  taker_id?: string | null;
  /** Schicht, die die übernehmende Person im Gegenzug abgibt (optional). */
  counter_shift_id?: string | null;
  note?: string | null;
  status: SwapStatus;
  decided_by?: string | null;
  created_at: string;
};

export type DocumentCategory =
  | 'Hygiene'
  | 'QM-Handbuch'
  | 'Arbeitsanweisung'
  | 'Notfall'
  | 'Gerätebuch'
  | 'Formulare';

export type PracticeDocument = {
  id: string;
  title: string;
  category: DocumentCategory;
  body: string;
  version: number;
  requires_ack: boolean;
  author_id: string;
  updated_at: string;
  created_at: string;
};

export type DocumentAck = {
  id: string; // `${document_id}:${user_id}:${version}`
  document_id: string;
  user_id: string;
  version: number;
  created_at: string;
};

export type DB = {
  profiles: Profile[];
  channels: Channel[];
  messages: Message[];
  channel_reads: ChannelRead[];
  news: News[];
  news_reads: NewsRead[];
  tasks: Task[];
  shifts: Shift[];
  absences: Absence[];
  documents: PracticeDocument[];
  document_acks: DocumentAck[];
  employments: Employment[];
  availabilities: Availability[];
  time_adjustments: TimeAdjustment[];
  shift_swaps: ShiftSwap[];
};

export type Collection = keyof DB;
export type Row<C extends Collection> = DB[C][number];

export const COLLECTIONS: Collection[] = [
  'profiles',
  'channels',
  'messages',
  'channel_reads',
  'news',
  'news_reads',
  'tasks',
  'shifts',
  'absences',
  'documents',
  'document_acks',
  'employments',
  'availabilities',
  'time_adjustments',
  'shift_swaps',
];

export const emptyDB = (): DB => ({
  profiles: [],
  channels: [],
  messages: [],
  channel_reads: [],
  news: [],
  news_reads: [],
  tasks: [],
  shifts: [],
  absences: [],
  documents: [],
  document_acks: [],
  employments: [],
  availabilities: [],
  time_adjustments: [],
  shift_swaps: [],
});
