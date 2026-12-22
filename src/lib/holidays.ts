import { type DateKey, dayOf, daysInMonth, monthOf, yearOf } from "./dates.ts";
import { toLunar } from "./lunar.ts";

export interface Holiday { name: string; country: "US" | "VN" }

const VN_SOLAR: Record<string, string> = {
  "1-1": "Tết Dương lịch", "3-8": "Quốc tế Phụ nữ", "4-30": "Giải phóng miền Nam", "5-1": "Quốc tế Lao động",
  "6-1": "Quốc tế Thiếu nhi", "6-28": "Ngày Gia đình Việt Nam", "9-2": "Quốc khánh", "10-20": "Phụ nữ Việt Nam",
  "11-20": "Nhà giáo Việt Nam", "12-22": "Quân đội Nhân dân",
};
const VN_LUNAR: Record<string, string> = {
  "1-1": "Mùng 1 Tết", "1-2": "Mùng 2 Tết", "1-3": "Mùng 3 Tết", "1-15": "Rằm tháng Giêng", "3-10": "Giỗ Tổ Hùng Vương",
  "5-5": "Tết Đoan Ngọ", "7-15": "Lễ Vu Lan", "8-15": "Tết Trung thu", "12-23": "Ông Công Ông Táo",
};
// New Year's Day is left out: it is the same day as Tết Dương lịch.
const US_FIXED: Record<string, string> = {
  "2-14": "Valentine's Day", "3-17": "St. Patrick's Day", "6-19": "Juneteenth",
  "7-4": "Independence Day", "10-31": "Halloween", "11-11": "Veterans Day", "12-24": "Christmas Eve",
  "12-25": "Christmas Day", "12-31": "New Year's Eve",
};
// month-weekday-nth (weekday 0 is Sunday)
const US_NTH: Record<string, string> = {
  "1-1-3": "Martin Luther King Jr. Day", "2-1-3": "Presidents' Day", "5-0-2": "Mother's Day", "6-0-3": "Father's Day",
  "9-1-1": "Labor Day", "10-1-2": "Columbus Day", "11-4-4": "Thanksgiving",
};

export function easter(y: number): [number, number] {
  const f = Math.floor;
  const a = y % 19, b = f(y / 100), c = y % 100;
  const h = (19 * a + b - f(b / 4) - f((b - f((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * f(c / 4) - h - (c % 4)) % 7;
  const m = f((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return [f(n / 31), (n % 31) + 1];
}

/** US holidays keep their English names and come first when a day has both. */
export function holidaysOn(key: DateKey): Holiday[] {
  const y = yearOf(key), m = monthOf(key), d = dayOf(key);
  const us: (string | undefined)[] = [US_FIXED[`${m}-${d}`]];
  const weekday = new Date(y, m - 1, d).getDay();
  us.push(US_NTH[`${m}-${weekday}-${Math.floor((d - 1) / 7) + 1}`]);
  if (m === 5 && weekday === 1 && d + 7 > daysInMonth(y, m)) us.push("Memorial Day");
  if (m === 11 && weekday === 5 && d >= 23 && d <= 29) us.push("Black Friday");
  const [em, ed] = easter(y);
  if (m === em && d === ed) us.push("Easter Sunday");

  const lunar = toLunar(y, m, d);
  const vn = [VN_SOLAR[`${m}-${d}`], lunar.leap ? undefined : VN_LUNAR[`${lunar.month}-${lunar.day}`]];
  const named = (names: (string | undefined)[], country: "US" | "VN") =>
    names.filter((n): n is string => !!n).map((name) => ({ name, country }));
  return [...named(us, "US"), ...named(vn, "VN")];
}
