import { useMemo } from "react";
import { type DateKey, formatLong, formatShort, daysBetween, monthGrid, monthOf, yearOf } from "../lib/dates.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { quoteOf } from "../lib/quotes.ts";
import { type Library, useImage } from "../library.ts";
import type { MonthIndex } from "../storage/types.ts";
import { FadeImage, HolidayName, Icon } from "./bits.tsx";
import { ENOUGH, PhotoRail } from "./PhotoRail.tsx";
import { type MonthPhoto, photosOf } from "./useRotation.ts";

/** The holidays still to come this month; none for another month. */
const holidaysLeft = (year: number, month: number, today: DateKey) => yearOf(today) !== year || monthOf(today) !== month ? []
  : monthGrid(year, month).filter((date) => date !== null && date >= today).flatMap((date) => holidaysOn(date!).map((holiday) => ({ date: date!, holiday })));
const countdown = (days: number) => (days ? `còn ${days} ngày` : "Hôm nay");

interface Props { library: Library; year: number; month: number; missing: boolean; index?: MonthIndex; hero?: MonthPhoto; scenery?: string; today: DateKey; onOpen: (photo?: Pick<MonthPhoto, "date" | "photo">) => void; onAdd: () => void }

export function MonthPane({ library, year, month, missing, index, hero, scenery, today, onOpen, onAdd }: Props) {
  const holidays = useMemo(() => holidaysLeft(year, month, today), [year, month, today]);
  const photos = photosOf(index), moving = photos.length >= ENOUGH;
  const thumb = useImage(library, hero?.date, hero?.photo, "thumb");
  const large = useImage(library, moving ? undefined : hero?.date, hero?.photo, "preview");
  const total = index?.days.reduce((n, d) => n + d.count, 0) ?? 0;
  const heading = !index && !missing ? "Đang tải…" : total ? `${total} hình trong tháng ${month}` : `Tháng ${month} chưa có hình`;
  const [text, author, source] = quoteOf(today);
  return (
    <>
    <div className="card month-card">
      <div className="month-rail">
        <div className="rail-head">
          <h2>{heading}</h2>
          {total > 0 ? <button className="button primary" onClick={() => onOpen()}><Icon name="play" />Xem</button>
            : index && <button className="button add-button" onClick={onAdd}><Icon name="plus" />Thêm hình</button>}
        </div>
        {moving ? <PhotoRail key={`${year}-${month}`} library={library} photos={photos} onPick={onOpen} />
          : hero ? <button className="month-still" aria-label={formatLong(hero.date)} title={formatLong(hero.date)} onClick={() => onOpen(hero)}><FadeImage className="month-photo" url={large ?? thumb} /></button>
          : <div className="month-still"><FadeImage className="month-photo" url={scenery} /></div>}
      </div>
      {holidays.length > 0 && <div className="upcoming">
        <h3>Ngày lễ sắp tới</h3>
        {holidays.map((h) => (
          <div key={h.date + h.holiday.name}><i>{formatShort(h.date)}</i><HolidayName holiday={h.holiday} /><span>{countdown(daysBetween(today, h.date))}</span></div>
        ))}
      </div>}
    </div>
    <figure className="card quote">
      <blockquote>{text}</blockquote>
      <figcaption><b>{author}</b>{source && `, ${source}`}</figcaption>
    </figure>
    </>
  );
}
