import { lang } from "./lang.ts";

// Dates are plain "YYYY-MM-DD" strings: the local day where a photo was taken.
export type DateKey = string;

export const pad = (n: number) => String(n).padStart(2, "0");
export const dateKey = (y: number, m: number, d: number): DateKey => `${y}-${pad(m)}-${pad(d)}`;
export const yearOf = (key: DateKey) => Number(key.slice(0, 4));
export const monthOf = (key: DateKey) => Number(key.slice(5, 7));
export const dayOf = (key: DateKey) => Number(key.slice(8, 10));

export const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate();

export function isDateKey(text: string): boolean {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return y >= 1900 && mo >= 1 && mo <= 12 && d >= 1 && d <= daysInMonth(y, mo);
}

export function addMonths(y: number, m: number, n: number): [number, number] {
  const index = y * 12 + (m - 1) + n;
  return [Math.floor(index / 12), (((index % 12) + 12) % 12) + 1];
}

/** Always 42 slots, Monday first, so the grid keeps its shape. Slots outside the month are null. */
export function monthGrid(y: number, m: number): (DateKey | null)[] {
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const total = daysInMonth(y, m);
  return Array.from({ length: 42 }, (_, i) => {
    const d = i - lead + 1;
    return d >= 1 && d <= total ? dateKey(y, m, d) : null;
  });
}

const WEEKDAYS = lang === "vi" ? ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"]
  : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (m: number) => (lang === "vi" ? `Tháng ${m}` : MONTHS[m - 1]);
export const monthShort = (m: number) => (lang === "vi" ? `Thg ${m}` : MONTHS[m - 1].slice(0, 3));
const weekdayIndex = (key: DateKey) => new Date(yearOf(key), monthOf(key) - 1, dayOf(key)).getDay();
export const weekday = (key: DateKey) => WEEKDAYS[weekdayIndex(key)];
/** "Thu" or "T5". */
export const weekdayShort = (key: DateKey) => (lang === "vi" ? ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][weekdayIndex(key)] : weekday(key).slice(0, 3));
export const isWeekend = (key: DateKey) => weekdayIndex(key) % 6 === 0;

/** "December 19, 2026" or "19/12/2026". */
export const formatDate = (key: DateKey) => (lang === "vi" ? key.split("-").reverse().join("/") : `${monthName(monthOf(key))} ${dayOf(key)}, ${yearOf(key)}`);
/** "Dec 19" or "19/12". */
export const formatShort = (key: DateKey) => (lang === "vi" ? formatDate(key).slice(0, 5) : `${monthShort(monthOf(key))} ${dayOf(key)}`);
export const formatLong = (key: DateKey) => `${weekday(key)}, ${formatDate(key)}`;

/** Whole days from one date to another. */
export const daysBetween = (from: DateKey, to: DateKey) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);

export const addDays = (key: DateKey, n: number): DateKey => new Date(Date.parse(key) + n * 864e5).toISOString().slice(0, 10);

export function today(now = new Date()): DateKey {
  return dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
}
