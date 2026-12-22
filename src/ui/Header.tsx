import { useEffect, useRef } from "react";
import { addMonths } from "../lib/dates.ts";
import { sceneOf } from "../lib/settings.ts";
import { type Library, useImage } from "../library.ts";
import { sceneUrl } from "./Appearance.tsx";
import { background, Icon } from "./bits.tsx";
import { coverOf } from "./useRotation.ts";

export interface View { year: number; month: number; mode: "month" | "year" }

/** A month as a small picture: its first photo, or its drawing. */
function MonthButton({ library, year, month, on, onPick }: { library: Library; year: number; month: number; on: boolean; onPick: () => void }) {
  const cover = coverOf(library.month(year, month));
  const url = useImage(library, cover?.date, cover?.photo, "thumb");
  return (
    <button className={on ? "on" : ""} aria-label={`Tháng ${month}`} aria-current={on || undefined} onClick={onPick}>
      <i style={background(cover ? url : sceneUrl(sceneOf(month)))} /><span>Thg {month}</span>
    </button>
  );
}

interface Props {
  view: View;
  isCurrent: boolean;
  library: Library;
  onChange: (view: View) => void;
  onToday: () => void;
  children: React.ReactNode;
}

export function Header({ view, isCurrent, library, onChange, onToday, children }: Props) {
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
        <h1>{mode === "year" ? "Cả năm" : `Tháng ${month}`}</h1>
        <div className="frame">
          {arrow(-1, `Năm ${year - 1}`, () => onChange({ ...view, year: year - 1 }))}
          <span className="year-number">{year}</span>
          {arrow(1, `Năm ${year + 1}`, () => onChange({ ...view, year: year + 1 }))}
        </div>
        <div className="frame segments">
          {(["month", "year"] as const).map((m) => (
            <button key={m} className={mode === m ? "on" : ""} aria-pressed={mode === m} onClick={() => onChange({ ...view, mode: m })}>{m === "month" ? "Tháng" : "Năm"}</button>
          ))}
        </div>
        <button className="button" disabled={isCurrent} onClick={onToday}>Hôm nay</button>
        {children}
      </div>
      {mode === "month" && (
        <nav className="months" aria-label="Chọn tháng">
          {arrow(-1, "Tháng trước", () => shift(-1))}
          <div className="months-strip" ref={strip}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <MonthButton key={m} library={library} year={year} month={m} on={m === month} onPick={() => onChange({ ...view, month: m })} />
            ))}
          </div>
          {arrow(1, "Tháng sau", () => shift(1))}
        </nav>
      )}
    </header>
  );
}
