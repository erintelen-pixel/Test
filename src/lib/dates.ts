const pad = (n: number) => String(n).padStart(2, '0');

export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const fromISODate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const today = () => toISODate(new Date());

export const addDays = (iso: string, days: number) => {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
};

/** Montag der Woche, in der `iso` liegt. */
export const startOfWeek = (iso: string) => {
  const d = fromISODate(iso);
  const day = (d.getDay() + 6) % 7; // Mo = 0
  d.setDate(d.getDate() - day);
  return toISODate(d);
};

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export const weekday = (iso: string) => WEEKDAYS[fromISODate(iso).getDay()];

export const formatDate = (iso: string) => {
  const d = fromISODate(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
};

export const formatShortDate = (iso: string) => {
  const d = fromISODate(iso);
  return `${d.getDate()}. ${MONTHS[d.getMonth()]}`;
};

/** "TT.MM.JJJJ" → "YYYY-MM-DD" (oder null bei ungültiger Eingabe) */
export const parseGermanDate = (s: string): string | null => {
  const m = s.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (!m) return null;
  let year = Number(m[3]);
  if (year < 100) year += 2000;
  const d = new Date(year, Number(m[2]) - 1, Number(m[1]));
  if (d.getMonth() !== Number(m[2]) - 1) return null;
  return toISODate(d);
};

export const formatTime = (ts: string) => {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Relative Zeitangabe für Chats und Pinnwand. */
export const formatRelative = (ts: string) => {
  const d = new Date(ts);
  const now = new Date();
  const diffMin = Math.round((now.getTime() - d.getTime()) / 60000);
  if (diffMin < 1) return 'gerade eben';
  if (diffMin < 60) return `vor ${diffMin} Min.`;
  if (toISODate(d) === toISODate(now)) return `heute, ${formatTime(ts)}`;
  if (toISODate(d) === addDays(toISODate(now), -1)) return `gestern, ${formatTime(ts)}`;
  return `${formatDate(toISODate(d))}, ${formatTime(ts)}`;
};

export const daysBetween = (a: string, b: string) =>
  Math.round((fromISODate(b).getTime() - fromISODate(a).getTime()) / 86400000);

/** Anzahl Arbeitstage (Mo–Fr) zwischen zwei Daten inkl. */
export const workdays = (start: string, end: string) => {
  let n = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const wd = fromISODate(d).getDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
};

export const uid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

export const now = () => new Date().toISOString();

/** ISO-Kalenderwoche */
export const isoWeek = (iso: string) => {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const week1 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
};
