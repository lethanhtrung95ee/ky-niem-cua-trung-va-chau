import { useMemo } from "react";
import { type DateKey, formatLong, formatShort, daysBetween, monthGrid, monthOf, yearOf } from "../lib/dates.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { type Library, useImage } from "../library.ts";
import type { MonthIndex } from "../storage/types.ts";
import { FadeImage, HolidayName, Icon } from "./bits.tsx";
import { ENOUGH, PhotoRail } from "./PhotoRail.tsx";
import { type MonthPhoto, photosOf } from "./useRotation.ts";

/** The holidays still to come this month; none for another month. */
const holidaysLeft = (year: number, month: number, today: DateKey) => yearOf(today) !== year || monthOf(today) !== month ? []
  : monthGrid(year, month).filter((date) => date !== null && date >= today).flatMap((date) => holidaysOn(date!).map((holiday) => ({ date: date!, holiday })));
const countdown = (days: number) => (days ? `còn ${days} ngày` : "Hôm nay");

interface Props { library: Library; year: number; month: number; missing: boolean; index?: MonthIndex; hero?: MonthPhoto; scenery?: string; today: DateKey; yearPhotos: MonthPhoto[]; onOpen: (photo?: Pick<MonthPhoto, "date" | "photo">) => void; onYearPhoto: (photo: MonthPhoto) => void; onAdd: () => void }

export function MonthPane({ library, year, month, missing, index, hero, scenery, today, yearPhotos, onOpen, onYearPhoto, onAdd }: Props) {
  const holidays = useMemo(() => holidaysLeft(year, month, today), [year, month, today]);
  const photos = photosOf(index), moving = photos.length >= ENOUGH;
  const thumb = useImage(library, hero?.date, hero?.photo, "thumb");
  const large = useImage(library, moving ? undefined : hero?.date, hero?.photo, "preview");
  const total = index?.days.reduce((n, d) => n + d.count, 0) ?? 0;
  const heading = !index && !missing ? "Đang tải…" : total ? `${total} hình trong tháng ${month}` : `Tháng ${month} chưa có hình`;
  const empty = !!index && !total;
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
      {empty && <div className="month-empty">
        <button className="button add-button" onClick={onAdd}><Icon name="plus" />Thêm hình đầu tiên</button>
      </div>}
      {empty && yearPhotos.length >= ENOUGH && <div className="month-rail year-rail"><div className="rail-head"><h3>Kỷ niệm khác trong năm {year}</h3></div><PhotoRail key={year} library={library} photos={yearPhotos} onPick={onYearPhoto} /></div>}
      {holidays.length > 0 && <div className="upcoming">
        <h3>Ngày lễ sắp tới</h3>
        {holidays.map((h) => (
          <div key={h.date + h.holiday.name}><i>{formatShort(h.date)}</i><HolidayName holiday={h.holiday} /><span>{countdown(daysBetween(today, h.date))}</span></div>
        ))}
      </div>}
    </div>
  );
}
