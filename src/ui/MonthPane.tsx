import { type DateKey, dayOf, formatLong, daysBetween, monthGrid, monthName, monthOf, weekdayShort, yearOf } from "../lib/dates.ts";
import { holidaysOn } from "../lib/holidays.ts";
import type { Plan } from "../lib/plans.ts";
import { quoteOf } from "../lib/quotes.ts";
import { type Library, useImage } from "../library.ts";
import type { MonthIndex } from "../storage/types.ts";
import { FadeImage, HolidayName, Icon } from "./bits.tsx";
import { nameOf, planLabel } from "./Plans.tsx";
import { Avatar } from "./Profile.tsx";
import { ENOUGH, PhotoRail } from "./PhotoRail.tsx";
import { type MonthPhoto, photosOf } from "./useRotation.ts";
import { lang, photoCount, t } from "../lib/lang.ts";

/** The holidays still to come this month; none for another month. */
const holidaysLeft = (year: number, month: number, today: DateKey) => yearOf(today) !== year || monthOf(today) !== month ? []
  : monthGrid(year, month).filter((date) => date !== null && date >= today).flatMap((date) => holidaysOn(date!).map((holiday) => ({ date: date!, holiday })));
const countdown = (days: number) => (days ? t(days === 1 ? "tomorrow" : `in ${days} days`, days === 1 ? "ngày mai" : `còn ${days} ngày`) : t("today", "hôm nay"));

interface Props { library: Library; year: number; month: number; missing: boolean; index?: MonthIndex; hero?: MonthPhoto; scenery?: string; today: DateKey; plans: Plan[]; onDay: (date: DateKey) => void; onOpen: (photo?: Pick<MonthPhoto, "date" | "photo">) => void; onAdd: () => void; onSelect: () => void }

export function MonthPane({ library, year, month, missing, index, hero, scenery, today, plans, onDay, onOpen, onAdd, onSelect }: Props) {
  const holidays = holidaysLeft(year, month, today);
  const thisMonth = yearOf(today) === year && monthOf(today) === month;
  const soon = thisMonth ? plans.filter((p) => p.date >= today && monthOf(p.date) === month && yearOf(p.date) === year).slice(0, 6) : [];
  const agenda = [...new Set([...holidays, ...soon].map((x) => x.date))].sort();
  const photos = photosOf(index), moving = photos.length >= ENOUGH;
  const thumb = useImage(library, hero?.date, hero?.photo, "thumb");
  const large = useImage(library, moving ? undefined : hero?.date, hero?.photo, "preview");
  const total = index?.days.reduce((n, d) => n + d.count, 0) ?? 0;
  const heading = !index && !missing ? t("Loading…", "Đang tải…") : total ? photoCount(total) : t(`No photos in ${monthName(month)} yet`, `Tháng ${month} chưa có hình`);
  const quote = quoteOf(today), inLang = (text: string) => (lang === "vi" ? text.split("|").at(-1) : text.split("|")[0]);
  return (
    <>
    <div className="card month-card">
      <div className="month-rail">
        <div className="rail-head">
          <h2>{heading}</h2>
          {total > 0 ? <div><button className="button outline select-button" title={t("Select photos to delete", "Chọn hình để xóa")} onClick={onSelect}>{t("Select", "Chọn")}</button><button className="button primary" onClick={() => onOpen()}><Icon name="play" />{t("View", "Xem")}</button></div>
            : index && <button className="button add-button" onClick={onAdd}><Icon name="plus" />{t("Add photos", "Thêm hình")}</button>}
        </div>
        {moving ? <PhotoRail key={`${year}-${month}`} library={library} photos={photos} onPick={onOpen} />
          : hero ? <button className="month-still" aria-label={formatLong(hero.date)} title={formatLong(hero.date)} onClick={() => onOpen(hero)}><FadeImage className="month-photo" url={large ?? thumb} /></button>
          : <div className="month-still"><FadeImage className="month-photo" url={scenery} /></div>}
      </div>
      {agenda.length > 0 && <div className="upcoming">
        <h3>{t("Coming up", "Sắp tới")}</h3>
        {agenda.map((date) => (
          <div key={date} className="agenda-day">
            <button className={`agenda-date ${date === today ? "now" : ""}`} aria-label={formatLong(date)} title={formatLong(date)} onClick={() => onDay(date)}>
              <small>{weekdayShort(date)}</small><b>{dayOf(date)}</b>
            </button>
            <div>
              <small>{countdown(daysBetween(today, date))}</small>
              {holidays.filter((h) => h.date === date).map((h) => <p key={h.holiday.name} className="agenda-holiday"><HolidayName holiday={h.holiday} /></p>)}
              {soon.filter((p) => p.date === date).map((p) => (
                <button key={p.id} className={`agenda-plan of-${p.person}`} title={planLabel(p)} onClick={() => onDay(date)}>
                  <Avatar library={library} name={nameOf(p.person)} /><span>{p.text}</span>{p.time && <time>{p.time}{p.end && `–${p.end}`}</time>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>}
    </div>
    <figure className="card quote">
      <blockquote>{quote.en}</blockquote>
      <p lang="vi">{quote.vi}</p>
      <figcaption><b>{inLang(quote.who)}</b>{quote.from && `, ${inLang(quote.from)}`}</figcaption>
    </figure>
    </>
  );
}
