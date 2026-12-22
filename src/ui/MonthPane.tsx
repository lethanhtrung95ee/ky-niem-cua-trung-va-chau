import { useMemo } from "react";
import { type DateKey, formatLong, formatShort, today as todayKey, dayOf, monthOf, yearOf } from "../lib/dates.ts";
import { type Holiday, holidaysOn } from "../lib/holidays.ts";
import { type Library, useImage } from "../library.ts";
import type { MonthIndex } from "../storage/types.ts";
import { FadeImage, HolidayName, Icon } from "./bits.tsx";
import type { MonthPhoto } from "./useRotation.ts";

function upcoming(today: DateKey, limit = 6) {
  const out: { date: DateKey; days: number; holiday: Holiday }[] = [];
  for (let i = 0; i < 200 && out.length < limit; i++) {
    const date = todayKey(new Date(yearOf(today), monthOf(today) - 1, dayOf(today) + i));
    for (const holiday of holidaysOn(date)) out.push({ date, days: i, holiday });
  }
  return out.slice(0, limit);
}

interface Props { library: Library; month: number; missing: boolean; index?: MonthIndex; hero?: MonthPhoto; scenery?: string; today: DateKey; onOpen: () => void }

export function MonthPane({ library, month, missing, index, hero, scenery, today, onOpen }: Props) {
  const holidays = useMemo(() => upcoming(today), [today]);
  const thumb = useImage(library, hero?.date, hero?.photo, "thumb");
  const large = useImage(library, hero?.date, hero?.photo, "preview");
  const total = index?.days.reduce((n, d) => n + d.count, 0) ?? 0;
  const heading = !index && !missing ? "Đang tải…" : total ? `${total} hình trong tháng ${month}` : `Tháng ${month} chưa có hình`;
  const body = (
    <>
      <FadeImage className="month-photo" url={hero ? (large ?? thumb) : scenery} />
      <div className="caption">
        <h2>{heading}</h2>
        {hero && <p>{formatLong(hero.date).slice(0, -5)}{hero.title && ` · ${hero.title}`}</p>}
      </div>
    </>
  );
  return (
    <div className="card month-card">
      {hero ? <button className="month-hero" onClick={onOpen}>{body}<span className="play"><Icon name="play" />Xem từ đầu</span></button> : <div className="month-hero">{body}</div>}
      <div className="upcoming">
        <h3>Ngày lễ sắp tới</h3>
        {holidays.map((h) => (
          <div key={h.date + h.holiday.name}><i>{formatShort(h.date)}</i><HolidayName holiday={h.holiday} /><span>{h.days ? `còn ${h.days} ngày` : "hôm nay"}</span></div>
        ))}
      </div>
    </div>
  );
}
