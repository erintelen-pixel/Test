/**
 * Arbeitszeit-Logik: Arbeitszeitkonto, Urlaubsanspruch, Planungswarnungen, Fairness.
 * Reine Funktionen ohne React, damit sie überall (Screens, Tests) nutzbar sind.
 */
import { addDays, fromISODate, startOfWeek, today } from './dates';
import { VACATION_DAYS_PER_YEAR } from './labels';
import type { Absence, Availability, DB, Employment, Shift } from './types';

export const WEEKDAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const WEEKDAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const DEFAULT_WORK_DAYS = [0, 1, 2, 3, 4];
export const FULL_TIME_HOURS = 40;
/** Ab dieser Uhrzeit zählt ein Dienst als Spätdienst. */
export const LATE_FROM = '18:00';
/** Abweichung, ab der eine geplante Woche als „über Vertrag“ markiert wird. */
const WEEK_TOLERANCE_H = 1;

/** 0 = Montag … 6 = Sonntag */
export const weekdayIndex = (iso: string) => (fromISODate(iso).getDay() + 6) % 7;

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Brutto-Dauer einer Schicht in Stunden. */
export const grossHours = (start: string, end: string) => Math.max(0, toMinutes(end) - toMinutes(start)) / 60;

/** Gesetzliche Pause nach § 4 ArbZG: über 6 h → 30 Min., über 9 h → 45 Min. */
export const breakHours = (gross: number) => (gross > 9 ? 0.75 : gross > 6 ? 0.5 : 0);

/** Arbeitszeit einer Schicht nach Abzug der gesetzlichen Pause. */
export const netHours = (start: string, end: string) => {
  const g = grossHours(start, end);
  return g - breakHours(g);
};

/** Netto-Stunden einer Schicht: eingetragene Pause, sonst gesetzliche Mindestpause. */
export const shiftHours = (s: Pick<Shift, 'start_time' | 'end_time' | 'break_minutes'>) => {
  const g = grossHours(s.start_time, s.end_time);
  const pause = s.break_minutes != null ? s.break_minutes / 60 : breakHours(g);
  return Math.max(0, g - pause);
};

export const formatHours = (h: number, signed = false) => {
  const v = Math.round(h * 4) / 4; // auf Viertelstunden
  const str = Math.abs(v).toLocaleString('de-DE', { maximumFractionDigits: 2 });
  if (!signed) return `${v < 0 ? '−' : ''}${str} h`;
  return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${str} h`;
};

export const workDaysLabel = (days: number[]) => {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 0) return 'keine Tage';
  const contiguous = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
  if (contiguous && sorted.length > 2) return `${WEEKDAY_SHORT[sorted[0]]}–${WEEKDAY_SHORT[sorted[sorted.length - 1]]}`;
  return sorted.map((d) => WEEKDAY_SHORT[d]).join(', ');
};

/* ---------- Vertrag ---------- */

export const employmentOf = (db: DB, userId: string): Employment | undefined =>
  db.employments.find((e) => e.user_id === userId);

export const workDaysOf = (emp?: Pick<Employment, 'work_days'>) => (emp && emp.work_days.length ? emp.work_days : DEFAULT_WORK_DAYS);

export const isWorkDay = (emp: Pick<Employment, 'work_days'> | undefined, iso: string) => workDaysOf(emp).includes(weekdayIndex(iso));

/** Soll-Stunden pro Arbeitstag. */
export const dailyTarget = (emp: Pick<Employment, 'work_days' | 'weekly_hours'>) => (emp.work_days.length ? emp.weekly_hours / emp.work_days.length : 0);

export const isPartTime = (emp?: Employment) => !!emp && emp.weekly_hours < FULL_TIME_HOURS - 0.01;

export const contractLabel = (emp?: Employment) =>
  emp
    ? `${isPartTime(emp) ? 'Teilzeit' : 'Vollzeit'} · ${formatHours(emp.weekly_hours)}/Woche · ${workDaysLabel(emp.work_days)}`
    : 'Kein Vertrag hinterlegt';

/* ---------- Urlaub ---------- */

/** Jahresurlaub: individueller Wert oder anteilig nach Arbeitstagen (Vollzeit = 5 Tage). */
export const vacationEntitlement = (emp?: Pick<Employment, 'work_days' | 'vacation_days'>) => {
  if (emp?.vacation_days != null) return emp.vacation_days;
  return Math.round((VACATION_DAYS_PER_YEAR * workDaysOf(emp).length) / 5);
};

/** Urlaubstage = vertragliche Arbeitstage im Zeitraum (ohne Sonntage). */
export const vacationDaysIn = (emp: Pick<Employment, 'work_days'> | undefined, start: string, end: string) => {
  let n = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) if (isWorkDay(emp, d)) n++;
  return n;
};

export const usedVacation = (db: DB, userId: string, year: string) => {
  const emp = employmentOf(db, userId);
  return db.absences
    .filter((a) => a.user_id === userId && a.type === 'Urlaub' && a.status !== 'abgelehnt')
    .reduce((n, a) => {
      // Nur die Tage im jeweiligen Jahr zählen (Urlaub über den Jahreswechsel)
      const s = a.start_date < `${year}-01-01` ? `${year}-01-01` : a.start_date;
      const e = a.end_date > `${year}-12-31` ? `${year}-12-31` : a.end_date;
      return s <= e ? n + vacationDaysIn(emp, s, e) : n;
    }, 0);
};

/* ---------- Arbeitszeitkonto ---------- */

export type AccountSummary = {
  from: string;
  until: string;
  opening: number;
  target: number;
  worked: number;
  credited: number;
  adjustments: number;
  balance: number;
};

const approvedAbsenceOn = (absences: Absence[], iso: string) =>
  absences.find((a) => a.status === 'genehmigt' && a.start_date <= iso && a.end_date >= iso);

/**
 * Saldo = Übertrag + gearbeitete Stunden (laut Dienstplan) + gutgeschriebene Abwesenheiten
 *         + Korrekturen − Soll.
 * Urlaub, Krankheit, Fortbildung und „Sonstiges“ werden mit dem Tages-Soll gutgeschrieben,
 * Überstundenabbau nicht (der Tag geht also vom Konto ab).
 */
export function accountSummary(db: DB, userId: string, from?: string, until = today()): AccountSummary | null {
  const emp = employmentOf(db, userId);
  if (!emp) return null;
  const start = from && from > emp.account_start ? from : emp.account_start;
  const shifts = db.shifts.filter((s) => s.user_id === userId && s.date >= start && s.date <= until);
  const absences = db.absences.filter((a) => a.user_id === userId && a.end_date >= start && a.start_date <= until);
  const perDay = dailyTarget(emp);

  let target = 0;
  let worked = 0;
  let credited = 0;
  for (let d = start; d <= until; d = addDays(d, 1)) {
    const workDay = isWorkDay(emp, d);
    if (workDay) target += perDay;
    const abs = approvedAbsenceOn(absences, d);
    if (abs) {
      if (workDay && abs.type !== 'Überstundenabbau') credited += perDay;
      continue; // Wer abwesend ist, hat die geplante Schicht nicht gearbeitet
    }
    worked += shifts.filter((s) => s.date === d).reduce((n, s) => n + shiftHours(s), 0);
  }
  const adjustments = db.time_adjustments
    .filter((a) => a.user_id === userId && a.date >= start && a.date <= until)
    .reduce((n, a) => n + a.hours, 0);
  const opening = start === emp.account_start ? emp.opening_balance : 0;
  return {
    from: start,
    until,
    opening,
    target,
    worked,
    credited,
    adjustments,
    balance: opening + worked + credited + adjustments - target,
  };
}

/** Geplante Netto-Stunden einer Person in der Woche, in der `iso` liegt. */
export const plannedWeekHours = (db: DB, userId: string, iso: string, ignoreIds: string[] = []) => {
  const mo = startOfWeek(iso);
  const so = addDays(mo, 6);
  return db.shifts
    .filter((s) => s.user_id === userId && s.date >= mo && s.date <= so && !ignoreIds.includes(s.id))
    .reduce((n, s) => n + shiftHours(s), 0);
};

/* ---------- Verfügbarkeit ---------- */

export const availabilityOf = (db: DB, userId: string, weekday: number): Availability | undefined =>
  db.availabilities.find((a) => a.user_id === userId && a.weekday === weekday);

export const availabilityLabel = (a?: Availability) => {
  if (!a) return 'ganztags';
  if (!a.start_time || !a.end_time) return 'nicht verfügbar';
  return `${a.start_time}–${a.end_time}`;
};

/** Kurzbeschreibung, z. B. „nur vormittags“ – für Teamliste und Fairness-Übersicht. */
export const availabilitySummary = (db: DB, userId: string) => {
  const rows = db.availabilities.filter((a) => a.user_id === userId);
  if (rows.length === 0) return null;
  const limited = rows.filter((a) => a.start_time && a.end_time);
  if (limited.length === 0)
    return `${rows
      .map((a) => a.weekday)
      .sort((a, b) => a - b)
      .map((d) => WEEKDAY_SHORT[d])
      .join(', ')} nicht verfügbar`;
  if (limited.length > 0 && limited.every((a) => a.end_time! <= '14:00')) return 'nur vormittags';
  if (limited.length > 0 && limited.every((a) => a.start_time! >= '12:00')) return 'nur nachmittags';
  return 'eingeschränkt verfügbar';
};

/* ---------- Planungswarnungen ---------- */

export type PlanCheck = {
  user_id: string;
  date: string;
  start_time: string;
  end_time: string;
  break_minutes?: number | null;
  /** Schichten, die bei der Prüfung ignoriert werden (z. B. die gerade bearbeitete). */
  ignore?: string[];
};

/**
 * Prüft eine geplante Schicht gegen Abwesenheiten, Verfügbarkeit, Vertrag und Arbeitszeitgesetz.
 * Liefert verständliche Warnungen – geplant werden darf trotzdem.
 */
export function checkShift(db: DB, p: PlanCheck): string[] {
  const out: string[] = [];
  const ignore = p.ignore ?? [];
  const net = shiftHours(p);
  const emp = employmentOf(db, p.user_id);
  const wd = weekdayIndex(p.date);

  const abs = db.absences.find(
    (a) => a.user_id === p.user_id && a.status !== 'abgelehnt' && a.start_date <= p.date && a.end_date >= p.date,
  );
  if (abs) out.push(`${abs.type}${abs.status === 'beantragt' ? ' (beantragt)' : ''} an diesem Tag`);

  const av = availabilityOf(db, p.user_id, wd);
  if (av) {
    if (!av.start_time || !av.end_time) out.push(`${WEEKDAY_NAMES[wd] ?? 'Sonntag'}s nicht verfügbar`);
    else if (p.start_time < av.start_time || p.end_time > av.end_time)
      out.push(`Nur ${av.start_time}–${av.end_time} verfügbar${av.note ? ` (${av.note})` : ''}`);
  }

  if (emp && !isWorkDay(emp, p.date)) out.push(`${WEEKDAY_NAMES[wd] ?? 'Sonntag'} ist laut Vertrag kein Arbeitstag`);

  const sameDay = db.shifts.filter((s) => s.user_id === p.user_id && s.date === p.date && !ignore.includes(s.id));
  if (sameDay.some((s) => s.start_time < p.end_time && s.end_time > p.start_time)) out.push('Überschneidet sich mit einer anderen Schicht');

  const dayNet = sameDay.reduce((n, s) => n + shiftHours(s), 0) + net;
  const minBreak = breakHours(grossHours(p.start_time, p.end_time)) * 60;
  if (p.break_minutes != null && p.break_minutes < minBreak)
    out.push(`Pause kürzer als gesetzlich vorgeschrieben (mind. ${minBreak} Min.)`);

  if (dayNet > 10) out.push(`${formatHours(dayNet)} an einem Tag – mehr als 10 h (ArbZG)`);

  const prevEnd = db.shifts
    .filter((s) => s.user_id === p.user_id && s.date === addDays(p.date, -1) && !ignore.includes(s.id))
    .reduce((m, s) => (s.end_time > m ? s.end_time : m), '');
  if (prevEnd && 24 * 60 - toMinutes(prevEnd) + toMinutes(p.start_time) < 11 * 60)
    out.push('Weniger als 11 h Ruhezeit nach dem Vortag');

  if (emp) {
    const week = plannedWeekHours(db, p.user_id, p.date, ignore) + net;
    if (week > emp.weekly_hours + WEEK_TOLERANCE_H)
      out.push(`Woche: ${formatHours(week)} geplant bei ${formatHours(emp.weekly_hours)} Vertrag`);
  }
  return out;
}

/* ---------- Fairness ---------- */

export type FairnessRow = {
  user_id: string;
  shifts: number;
  hours: number;
  late: number;
  emergency: number;
  saturday: number;
};

export const isLate = (s: Shift) => s.end_time >= LATE_FROM;

export function fairness(db: DB, from: string, to: string): FairnessRow[] {
  return db.profiles.map((p) => {
    const mine = db.shifts.filter((s) => s.user_id === p.id && s.date >= from && s.date <= to);
    return {
      user_id: p.id,
      shifts: mine.length,
      hours: mine.reduce((n, s) => n + shiftHours(s), 0),
      late: mine.filter(isLate).length,
      emergency: mine.filter((s) => s.kind === 'Notdienst').length,
      saturday: mine.filter((s) => weekdayIndex(s.date) === 5).length,
    };
  });
}
