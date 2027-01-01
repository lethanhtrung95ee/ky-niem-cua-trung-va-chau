import { useEffect, useRef } from "react";
import { addMonths, monthName, monthOf, monthShort, yearOf } from "../lib/dates.ts";
import { type Library, useImage } from "../library.ts";
import { background, Icon } from "./bits.tsx";
import { coverOf } from "./useRotation.ts";
import { t } from "../lib/lang.ts";

export interface View { year: number; month: number; mode: "month" | "year" }

/** A month in the row: on its first photo, or only its name while there is none. */
function MonthButton({ library, year, month, on, news, onPick }: { library: Library; year: number; month: number; on: boolean; news: boolean; onPick: () => void }) {
  const cover = coverOf(library.month(year, month));
  const url = useImage(library, cover?.date, cover?.photo, "thumb");
  return (
    <button className={`${on ? "on" : ""} ${cover ? "with-photo" : ""}`} aria-label={news ? `${monthName(month)}, ${t("new", "có mới")}` : monthName(month)} aria-current={on || undefined} onClick={onPick}>
      {cover && <i style={background(url)} />}<span>{monthShort(month)}</span>{news && <em />}
    </button>
  );
}

interface Props {
  view: View;
  isCurrent: boolean;
  library: Library;
  onChange: (view: View) => void;
  onToday: () => void;
  choices: React.ReactNode; // which clock, and whose plans
  children: React.ReactNode;
}

export function Header({ view, isCurrent, library, onChange, onToday, choices, children }: Props) {
  const { year, month, mode } = view;
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Keep the chosen month in sight where the bar scrolls (phones).
    const el = strip.current, on = el?.querySelector<HTMLElement>(".on");
    if (el && on) el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
  }, [month, mode]);
  const shift = (n: number) => {
    const [y, m] = addMonths(year, month, n);
    onChange({ ...view, year: y, month: m });
  };
  const arrow = (n: -1 | 1, label: string, go: () => void) => (
    <button className="arrow" aria-label={label} title={label} onClick={go}><Icon name={n < 0 ? "left" : "right"} /></button>
  );
  return (
    <header className="header">
      <div className="toolbar">
        <div className="title">
          <h1>{mode === "month" && <>{monthName(month)} </>}<span>{year}</span></h1>
          <div className="title-arrows">
            {mode === "month" ? arrow(-1, t("Previous month", "Tháng trước"), () => shift(-1)) : arrow(-1, `${year - 1}`, () => onChange({ ...view, year: year - 1 }))}
            {mode === "month" ? arrow(1, t("Next month", "Tháng sau"), () => shift(1)) : arrow(1, `${year + 1}`, () => onChange({ ...view, year: year + 1 }))}
          </div>
          <button className="button outline" disabled={isCurrent} onClick={onToday}>{t("Today", "Hôm nay")}</button>
        </div>
        {children}
      </div>
      {/* The year as a line: the one before, all of this one, its months, the one after */}
      <nav className="months-strip" ref={strip} aria-label={t("Months", "Chọn tháng")}>
        <button className="other-year" onClick={() => onChange({ ...view, year: year - 1 })}>{year - 1}</button>
        <button className={`whole ${mode === "year" ? "on" : ""}`} aria-current={mode === "year" || undefined} onClick={() => onChange({ ...view, mode: "year" })}>{t("All year", "Cả năm")}</button>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
          <MonthButton key={m} library={library} year={year} month={m} on={mode === "month" && m === month} news={library.news.some((n) => yearOf(n.date) === year && monthOf(n.date) === m)} onPick={() => onChange({ year, month: m, mode: "month" })} />
        ))}
        <button className="other-year" onClick={() => onChange({ ...view, year: year + 1 })}>{year + 1}</button>
      </nav>
      {mode === "month" && <div className="choices">{choices}</div>}
    </header>
  );
}
