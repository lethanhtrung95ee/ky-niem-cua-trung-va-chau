import { useEffect, useState } from "react";
import { type DateKey, dayOf, formatLong, isWeekend, monthOf, yearOf } from "../lib/dates.ts";
import type { Holiday } from "../lib/holidays.ts";
import { toLunar } from "../lib/lunar.ts";
import { type Library, useImage } from "../library.ts";
import type { Plan } from "../lib/plans.ts";
import type { DaySummary } from "../storage/types.ts";
import { FadeImage, HolidayName, Icon, Ticker } from "./bits.tsx";
import { CellPlans, planLabel } from "./Plans.tsx";
import { photoCount, t } from "../lib/lang.ts";

const HOVER_SECONDS = 10;

interface Props {
  library: Library;
  date: DateKey;
  summary?: DaySummary;
  holidays: Holiday[];
  plans: Plan[];
  isToday: boolean;
  selected: boolean;
  fresh: boolean;
  news: boolean; // something came in that was not looked at yet
  onOpen: (date: DateKey) => void;
  onAdd?: (date: DateKey) => void;
}

export function DayCell({ library, date, summary, holidays, plans, isToday, selected, fresh, news, onOpen, onAdd }: Props) {
  const photos = summary?.photos ?? [];
  const [hovering, setHovering] = useState(false);
  const [index, setIndex] = useState(0);
  const photo = photos[index % Math.max(1, photos.length)];
  const url = useImage(library, date, photo, "thumb");

  useEffect(() => {
    if (!hovering || photos.length < 2) return;
    const timer = setInterval(() => setIndex((i) => i + 1), HOVER_SECONDS * 1000);
    return () => {
      clearInterval(timer);
      setIndex(0);
    };
  }, [hovering, photos.length]);

  const lunar = toLunar(yearOf(date), monthOf(date), dayOf(date));
  const classes = ["cell", photo && "has-photo", isWeekend(date) && "weekend", isToday && "today", selected && "selected", fresh && "fresh"];
  return (
    <div className={classes.filter(Boolean).join(" ")} data-date={date} onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}>
      {photo && <FadeImage className="cell-photo" url={url} />}
      <button className="cell-open" onClick={() => onOpen(date)} aria-label={[formatLong(date), `${lunar.day}/${lunar.month} ${t("lunar", "âm lịch")}`, summary?.title, ...holidays.map((h) => h.name), ...plans.map(planLabel), summary && photoCount(summary.count), news && t("new", "mới")].filter(Boolean).join(", ")}>
        <span className="cell-text">
          <span className="number">{dayOf(date)}</span>
          <span className={`lunar ${lunar.day === 1 || lunar.day === 15 ? "moon" : ""}`} title={t("Lunar date", "Ngày âm lịch")}>{lunar.day}{(lunar.day === 1 || dayOf(date) === 1) && <i>/{lunar.month}</i>}</span>
          {summary?.title && <Ticker title={summary.title}>{summary.title}</Ticker>}
          {holidays.slice(0, 2).map((h) => <Ticker key={h.name} className="holiday" title={h.name}><HolidayName holiday={h} /></Ticker>)}
          <CellPlans library={library} plans={plans} room={2 - (summary?.title ? 1 : 0) - Math.min(2, holidays.length)} />
        </span>
      </button>
      {news ? <span className="count new" aria-hidden="true">{t("New", "Mới")}</span> : photos.length > 1 && <span className="count" aria-hidden="true">{photos.length}<em>{t(" photos", " hình")}</em></span>}
      {onAdd && <button className="cell-add" aria-label={`${t("Add photos to", "Thêm hình vào")} ${formatLong(date)}`} title={t("Add photos", "Thêm hình")} onClick={() => onAdd(date)}><Icon name="plus" /></button>}
    </div>
  );
}
