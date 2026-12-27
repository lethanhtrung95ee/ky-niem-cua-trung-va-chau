import { describe, expect, it } from "vitest";
import { addMonths, dayOf, daysInMonth, isDateKey, isWeekend, monthGrid, weekday } from "../src/lib/dates.ts";
import { holidaysOn, setOurDays } from "../src/lib/holidays.ts";
import { toLunar } from "../src/lib/lunar.ts";

describe("month grid", () => {
  it("has 42 slots and only days of that month, for 30 years", () => {
    for (let y = 2010; y < 2040; y++)
      for (let m = 1; m <= 12; m++) {
        const grid = monthGrid(y, m), days = grid.filter((d) => d !== null);
        expect(grid).toHaveLength(42);
        expect(days.map(dayOf)).toEqual(Array.from({ length: daysInMonth(y, m) }, (_, i) => i + 1));
        grid.forEach((d, i) => d && expect(isWeekend(d)).toBe(i % 7 > 4));
      }
  });
  it("starts on Monday", () => {
    expect(monthGrid(2026, 12).indexOf("2026-12-01")).toBe(1); // a Tuesday
    expect(monthGrid(2026, 11).indexOf("2026-11-01")).toBe(6); // a Sunday
    expect(weekday("2026-12-21")).toBe("Monday");
  });
  it("handles leap years and year ends", () => {
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(addMonths(2026, 12, 1)).toEqual([2027, 1]);
    expect(addMonths(2026, 1, -1)).toEqual([2025, 12]);
    expect(isDateKey("2026-02-29")).toBe(false);
    expect(isDateKey("2028-02-29")).toBe(true);
  });
});

describe("holidays", () => {
  const names = (k: string) => holidaysOn(k).map((h) => h.name);
  it("knows the lunar new year", () => {
    expect(names("2025-01-29")).toEqual(["Tết, day 1"]);
    expect(names("2026-02-17")).toEqual(["Tết, day 1"]);
    expect(names("2027-02-06")).toEqual(["Tết, day 1"]);
    expect(toLunar(2025, 7, 25)).toEqual({ day: 1, month: 6, leap: true });
  });
  it("names only the US holiday on a day that has both", () => {
    expect(names("2026-01-01")).toEqual(["New Year's Day"]);
    expect(names("2027-02-14")).toEqual(["Valentine's Day"]);
  });
  it("knows the Vietnamese days families mark", () => {
    expect(names("2027-02-05")).toEqual(["Tết Eve"]);
    expect(names("2026-06-19")).toEqual(["Đoan Ngọ"]);
    expect(names("2026-10-20")).toEqual(["Vietnamese Women's Day"]);
  });
  it("leaves out the smaller ones", () => {
    for (const day of ["2026-12-22", "2026-06-28", "2027-01-18", "2026-11-27"]) expect(names(day)).toEqual([]);
  });
  it("shows the days of the two of us every year, before the others", () => {
    setOurDays([{ date: "06-01", en: "Our day", vi: "Ngày của mình" }, { date: "12-25", en: "Met", vi: "Gặp", since: 2025 }]);
    expect(names("2026-06-01")).toEqual(["Our day"]);
    expect(names("2031-06-01")).toEqual(["Our day"]);
    expect(names("2024-12-25")).toEqual(["Christmas Day"]);
    expect(names("2025-12-25")).toEqual(["Met", "Christmas Day"]);
    expect(names("2027-12-25")).toEqual(["Met · 2 years", "Christmas Day"]);
    setOurDays([]);
  });
  it("finds US holidays that move", () => {
    expect(names("2026-11-26")).toEqual(["Thanksgiving"]);
    expect(names("2026-05-25")).toEqual(["Memorial Day"]);
    expect(names("2027-05-31")).toEqual(["Memorial Day"]);
    expect(names("2026-04-05")).toEqual(["Easter Sunday"]);
  });
});
