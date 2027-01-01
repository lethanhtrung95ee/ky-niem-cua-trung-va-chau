import { type DateKey, daysBetween, formatDate } from "../lib/dates.ts";
import { sinceWhen } from "../lib/holidays.ts";
import { APP_NAME, dayCount, lang, t } from "../lib/lang.ts";
import { PEOPLE } from "../lib/profile.ts";
import { quoteOf } from "../lib/quotes.ts";
import type { Library } from "../library.ts";
import { FadeImage, type Look } from "./bits.tsx";
import { PersonNow } from "./Plans.tsx";
import type { MonthPhoto } from "./useRotation.ts";

/** Whose calendar this is, and a large photo. What stands under the photo is about that photo only. */
export function Poster({ library, url, look, today, photo, onOpen }: { library: Library; url?: string; look: Look; today: DateKey; photo?: MonthPhoto; onOpen: (photo: MonthPhoto) => void }) {
  const since = sinceWhen(), open = t("Open this photo", "Mở hình này");
  return (
    <header className="poster">
      <div className="couple" role="group" aria-label={APP_NAME}>
        <PersonNow library={library} person={PEOPLE[0]} />
        <div className="couple-card">
          <p className="couple-names">{PEOPLE[0].name} <i>{t("&", "và")}</i> {PEOPLE[1].name}</p>
          <p className="couple-since">{since && since <= today ? <>{dayCount(daysBetween(since, today))} {t("since", "kể từ")} <span>{formatDate(since)}</span></> : t("Our memories", "Kỷ niệm của hai đứa")}</p>
        </div>
        <PersonNow library={library} person={PEOPLE[1]} />
      </div>
      <div className="poster-frame">
        <FadeImage className="poster-picture" url={url} look={look} />
        {photo && <button aria-label={open} title={open} onClick={() => onOpen(photo)} />}
      </div>
      {photo && <p className="photo-note">{photo.title && <b>{photo.title}</b>}<span>{formatDate(photo.date)}</span></p>}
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
