import { useMemo } from "react";
import { type DateKey, formatLong, formatShort, daysBetween, monthGrid } from "../lib/dates.ts";
import { holidaysOn, nextBigVietnamese } from "../lib/holidays.ts";
import { type Library, useImage } from "../library.ts";
import type { MonthIndex } from "../storage/types.ts";
import { FadeImage, HolidayName, Icon } from "./bits.tsx";
import { ENOUGH, PhotoRail } from "./PhotoRail.tsx";
import { type MonthPhoto, photosOf } from "./useRotation.ts";

/** What is left of the month's holidays. Without a Vietnamese one among them, the next big one follows. */
function holidaysLeft(year: number, month: number, today: DateKey) {
  const days = monthGrid(year, month).filter((date) => date !== null), end = days.at(-1)!;
  if (end < today) return [];
  const left = days.filter((date) => date >= today).flatMap((date) => holidaysOn(date).map((holiday) => ({ date, holiday })));
  const next = left.some((h) => h.holiday.country === "VN") ? undefined : nextBigVietnamese(end);
  return next ? [...left, next] : left;
}
const countdown = (days: number) => (days ? `còn ${days} ngày` : "Hôm nay");

interface Props { library: Library; year: number; month: number; missing: boolean; index?: MonthIndex; hero?: MonthPhoto; scenery?: string; today: DateKey; onOpen: (photo?: Pick<MonthPhoto, "date" | "photo">) => void }

export function MonthPane({ library, year, month, missing, index, hero, scenery, today, onOpen }: Props) {
  const holidays = useMemo(() => holidaysLeft(year, month, today), [year, month, today]);
  const photos = photosOf(index), moving = photos.length >= ENOUGH;
  const thumb = useImage(library, hero?.date, hero?.photo, "thumb");
  const large = useImage(library, moving ? undefined : hero?.date, hero?.photo, "preview");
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
      {moving ? (
        <div className="month-rail">
          <div className="rail-head"><h2>{heading}</h2><button className="button primary" onClick={() => onOpen()}><Icon name="play" />Xem</button></div>
          <PhotoRail key={`${year}-${month}`} library={library} photos={photos} onPick={onOpen} />
        </div>
      ) : hero ? <button className="month-hero" onClick={() => onOpen()}>{body}<span className="play"><Icon name="play" />Xem từ đầu</span></button> : <div className="month-hero">{body}</div>}
      {holidays.length > 0 && <div className="upcoming">
        <h3>Ngày lễ sắp tới</h3>
        {holidays.map((h) => (
          <div key={h.date + h.holiday.name}><i>{formatShort(h.date)}</i><HolidayName holiday={h.holiday} /><span>{countdown(daysBetween(today, h.date))}</span></div>
        ))}
      </div>}
    </div>
  );
}
