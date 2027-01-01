import { type DateKey, daysBetween, formatDate, formatLong, formatShort, yearOf } from "../lib/dates.ts";
import { sinceWhen } from "../lib/holidays.ts";
import { APP_NAME, dayCount, lang, t } from "../lib/lang.ts";
import { PEOPLE } from "../lib/profile.ts";
import { quoteOf } from "../lib/quotes.ts";
import type { Library } from "../library.ts";
import { FadeImage, type Look } from "./bits.tsx";
import { Avatar } from "./Profile.tsx";
import type { MonthPhoto } from "./useRotation.ts";

/** Whose calendar this is, and a large photo. What stands under the photo is about that photo only. */
export function Poster({ library, url, look, today, photo, onOpen }: { library: Library; url?: string; look: Look; today: DateKey; photo?: MonthPhoto; onOpen: (photo: MonthPhoto) => void }) {
  const since = sinceWhen(), open = t("Open this photo", "Mở hình này");
  return (
    <header className="poster">
      <div className="couple" role="group" aria-label={APP_NAME}>
        <span className="couple-faces">{PEOPLE.map((p) => <Avatar key={p.id} library={library} name={p.name} />)}</span>
        <div>
          <p className="couple-names">{PEOPLE[0].name} <i>{t("&", "và")}</i> {PEOPLE[1].name}</p>
          <p className="couple-since">{since && since <= today ? <>{t("Memories since", "Kỷ niệm từ")} {lang === "vi" ? formatDate(since) : `${formatShort(since)}, ${yearOf(since)}`}, <b>{dayCount(daysBetween(since, today))}</b></> : t("Our memories", "Kỷ niệm của hai đứa")}</p>
        </div>
      </div>
      <div className="poster-frame">
        <FadeImage className="poster-picture" url={url} look={look} />
        {photo && <button aria-label={open} title={open} onClick={() => onOpen(photo)} />}
      </div>
      {photo && <p className="photo-note">{photo.title && <b>{photo.title}</b>}<span>{formatLong(photo.date)}</span></p>}
    </header>
  );
}

/** The line of the day, in the chosen language first. */
export function Quote({ today }: { today: DateKey }) {
  const quote = quoteOf(today), inLang = (text: string) => (lang === "vi" ? text.split("|").at(-1) : text.split("|")[0]);
  return (
    <figure className="quote">
      <h3>{t("A line for today", "Câu của hôm nay")}</h3>
      <blockquote>{lang === "vi" ? quote.vi : quote.en}</blockquote>
      <p lang={lang === "vi" ? "en" : "vi"}>{lang === "vi" ? quote.en : quote.vi}</p>
      <figcaption><b>{inLang(quote.who)}</b>{quote.from && `, ${inLang(quote.from)}`}</figcaption>
    </figure>
  );
}
