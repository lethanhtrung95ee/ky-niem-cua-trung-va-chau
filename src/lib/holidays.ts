import { type DateKey, dayOf, daysInMonth, monthOf, yearOf } from "./dates.ts";
import { lang, t } from "./lang.ts";
import { toLunar } from "./lunar.ts";

export interface Holiday { name: string; country: "US" | "VN" | "OURS" }

/** A day of the two of us that comes back every year. Kept in the private repository, never in this code. */
export interface OurDay { date: string; en: string; vi: string; since?: number } // date is "month-day", e.g. "12-14"
let ourDays: OurDay[] = [];
export const setOurDays = (days: OurDay[]) => { ourDays = days; };
/** The first day the two of them celebrate, if one is known with its year. */
export const sinceWhen = () => ourDays.filter((d) => d.since).map((d) => `${d.since}-${d.date}`).sort()[0] as string | undefined;

function oursOn(y: number, m: number, d: number): Holiday[] {
  return ourDays.filter(({ date, since }) => date.split("-").map(Number).join("-") === `${m}-${d}` && y >= (since ?? 0)).map(({ en, vi, since }) => {
    const years = since ? y - since : 0;
    return { name: `${lang === "vi" ? vi : en}${years ? ` · ${t(`${years} year${years > 1 ? "s" : ""}`, `${years} năm`)}` : ""}`, country: "OURS" };
  });
}

// Only the ones people really mark, so that the calendar stays easy to read.
const VN_SOLAR: Record<string, string> = {
  "3-8": t("Women's Day", "Quốc tế Phụ nữ"), "4-30": t("Reunification Day", "Giải phóng miền Nam"), "5-1": t("Labour Day", "Quốc tế Lao động"), "9-2": t("National Day", "Quốc khánh"),
  "10-20": t("Vietnamese Women's Day", "Phụ nữ Việt Nam"), "11-20": t("Teachers' Day", "Nhà giáo Việt Nam"),
};
const VN_LUNAR: Record<string, string> = {
  "1-1": t("Tết, day 1", "Mùng 1 Tết"), "1-2": t("Tết, day 2", "Mùng 2 Tết"), "1-3": t("Tết, day 3", "Mùng 3 Tết"), "1-15": t("Lantern Festival", "Rằm tháng Giêng"), "3-10": t("Hùng Kings' Day", "Giỗ Tổ Hùng Vương"),
  "5-5": t("Đoan Ngọ", "Tết Đoan Ngọ"), "7-15": t("Vu Lan", "Lễ Vu Lan"), "8-15": t("Mid-Autumn Festival", "Tết Trung thu"), "12-23": t("Kitchen Gods' Day", "Ông Công Ông Táo"),
};
const US_FIXED: Record<string, string> = {
  "1-1": "New Year's Day", "2-14": "Valentine's Day", "7-4": "Independence Day", "10-31": "Halloween",
  "12-24": "Christmas Eve", "12-25": "Christmas Day", "12-31": "New Year's Eve",
};
// month-weekday-nth (weekday 0 is Sunday)
const US_NTH: Record<string, string> = { "5-0-2": "Mother's Day", "6-0-3": "Father's Day", "9-1-1": "Labor Day", "11-4-4": "Thanksgiving" };

export function easter(y: number): [number, number] {
  const f = Math.floor;
  const a = y % 19, b = f(y / 100), c = y % 100;
  const h = (19 * a + b - f(b / 4) - f((b - f((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * f(c / 4) - h - (c % 4)) % 7;
  const m = f((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return [f(n / 31), (n % 31) + 1];
}

/** US holidays keep their English names. On a day that both countries celebrate, only the US one is named. */
export function holidaysOn(key: DateKey): Holiday[] {
  const y = yearOf(key), m = monthOf(key), d = dayOf(key);
  const us: (string | undefined)[] = [US_FIXED[`${m}-${d}`]];
  const weekday = new Date(y, m - 1, d).getDay();
  us.push(US_NTH[`${m}-${weekday}-${Math.floor((d - 1) / 7) + 1}`]);
  if (m === 5 && weekday === 1 && d + 7 > daysInMonth(y, m)) us.push("Memorial Day");
  const [em, ed] = easter(y);
  if (m === em && d === ed) us.push("Easter Sunday");

  const lunar = toLunar(y, m, d), next = new Date(y, m - 1, d + 1);
  const tomorrow = toLunar(next.getFullYear(), next.getMonth() + 1, next.getDate());
  const vn = [VN_SOLAR[`${m}-${d}`], lunar.leap ? undefined : VN_LUNAR[`${lunar.month}-${lunar.day}`], tomorrow.month === 1 && tomorrow.day === 1 && !tomorrow.leap ? t("Tết Eve", "Giao thừa") : undefined];
  const named = (names: (string | undefined)[], country: "US" | "VN") =>
    names.filter((n): n is string => !!n).map((name) => ({ name, country }));
  const american = named(us, "US");
  return [...oursOn(y, m, d), ...(american.length ? american : named(vn, "VN"))];
}
