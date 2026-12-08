import { Brand } from '@/constants/theme';
import type { AbsenceStatus, AbsenceType, DocumentCategory, NewsCategory, ShiftKind, SwapStatus, TaskPriority } from './types';
import type { IconName } from '@/components/ui';

export const NEWS_CATEGORIES: NewsCategory[] = ['Allgemein', 'Organisation', 'Hygiene', 'Fortbildung', 'Termine', 'Wichtig'];
export const NEWS_COLORS: Record<NewsCategory, string> = {
  Allgemein: '#64748B',
  Organisation: Brand.info,
  Hygiene: Brand.primary,
  Fortbildung: '#8B5CF6',
  Termine: Brand.warning,
  Wichtig: Brand.danger,
};

export const TASK_CATEGORIES = ['Allgemein', 'Hygiene', 'Material', 'Verwaltung', 'Notfall', 'Geräte', 'Labor'];
export const PRIORITIES: TaskPriority[] = ['niedrig', 'normal', 'hoch'];
export const PRIORITY_COLORS: Record<TaskPriority, string> = { niedrig: '#64748B', normal: Brand.info, hoch: Brand.danger };

export const SHIFT_KINDS: ShiftKind[] = ['Früh', 'Spät', 'Ganztags', 'Notdienst', 'Berufsschule'];
export const SHIFT_TIMES: Record<ShiftKind, [string, string]> = {
  Früh: ['07:30', '13:30'],
  Spät: ['12:30', '19:00'],
  Ganztags: ['08:00', '17:00'],
  Notdienst: ['09:00', '12:00'],
  Berufsschule: ['08:00', '15:00'],
};
/** Übliche Pausen je Schichtart in Minuten (vorbelegt, pro Schicht änderbar). */
export const SHIFT_BREAKS: Record<ShiftKind, number> = {
  Früh: 0,
  Spät: 30,
  Ganztags: 60,
  Notdienst: 0,
  Berufsschule: 60,
};
export const SHIFT_COLORS: Record<ShiftKind, string> = {
  Früh: '#F59E0B',
  Spät: '#6366F1',
  Ganztags: Brand.primary,
  Notdienst: Brand.danger,
  Berufsschule: '#64748B',
};
export const AREAS = ['Behandlungszimmer 1', 'Behandlungszimmer 2', 'Behandlungszimmer 3', 'Prophylaxe', 'Rezeption', 'Steri / Aufbereitung', 'Verwaltung', 'Labor', 'Berufsschule'];

export const ABSENCE_TYPES: AbsenceType[] = ['Urlaub', 'Krank', 'Fortbildung', 'Überstundenabbau', 'Sonstiges'];
export const ABSENCE_ICONS: Record<AbsenceType, IconName> = {
  Urlaub: 'airplane',
  Krank: 'medkit',
  Fortbildung: 'school',
  Überstundenabbau: 'time',
  Sonstiges: 'ellipsis-horizontal-circle',
};
export const STATUS_COLORS: Record<AbsenceStatus, string> = {
  beantragt: Brand.warning,
  genehmigt: Brand.success,
  abgelehnt: Brand.danger,
};

export const SWAP_COLORS: Record<SwapStatus, string> = {
  offen: Brand.info,
  angenommen: Brand.warning,
  genehmigt: Brand.success,
  abgelehnt: Brand.danger,
  zurückgezogen: '#64748B',
};

export const DOC_CATEGORIES: DocumentCategory[] = ['Hygiene', 'QM-Handbuch', 'Arbeitsanweisung', 'Notfall', 'Gerätebuch', 'Formulare'];
export const DOC_ICONS: Record<DocumentCategory, IconName> = {
  Hygiene: 'water',
  'QM-Handbuch': 'book',
  Arbeitsanweisung: 'list',
  Notfall: 'medkit',
  Gerätebuch: 'construct',
  Formulare: 'document-text',
};

/** Jahresurlaub bei Vollzeit (5-Tage-Woche). Teilzeit wird anteilig nach Arbeitstagen berechnet,
 *  ein abweichender Wert kann pro Person im Arbeitsvertrag hinterlegt werden. */
export const VACATION_DAYS_PER_YEAR = 30;
