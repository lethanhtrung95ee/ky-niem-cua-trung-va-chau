import { useEffect } from "react";
import { type Library, useImage } from "../library.ts";
import { FadeImage } from "./bits.tsx";

function MonthTile({ library, year, month, onOpen }: { library: Library; year: number; month: number; onOpen: () => void }) {
  const index = library.month(year, month);
  const cover = index?.days.find((d) => d.title) ?? index?.days[0];
  const url = useImage(library, cover?.date, cover?.photos[0], "thumb");
  const total = index?.days.reduce((n, d) => n + d.count, 0) ?? 0;
  return (
    <button className="month-tile" onClick={onOpen}>
      <FadeImage className="month-photo" url={url} />
      <span className="caption"><b>Tháng {month}</b><span className="muted">{!index && !library.missingYears.has(year) ? "Đang tải…" : total ? `${total} hình, ${index!.days.length} ngày` : "Chưa có hình"}</span></span>
    </button>
  );
}

export function YearView({ library, year, onOpen }: { library: Library; year: number; onOpen: (month: number) => void }) {
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  useEffect(() => months.forEach((m) => library.loadMonth(year, m)));
  return <div className="year-grid">{months.map((m) => <MonthTile key={`${year}-${m}`} library={library} year={year} month={m} onOpen={() => onOpen(m)} />)}</div>;
}
