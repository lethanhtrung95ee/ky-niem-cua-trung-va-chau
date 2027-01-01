import type { ReactNode } from "react";
import type { DateKey } from "../lib/dates.ts";
import { APP_NAME, lang, t } from "../lib/lang.ts";
import { quoteOf } from "../lib/quotes.ts";
import { FadeImage, type Look } from "./bits.tsx";

/** The leaf of a wall calendar: the picture, the name of the month under it, and the line of the day. */
export function Poster({ url, look, today, children, onOpen }: { url?: string; look: Look; today: DateKey; children: ReactNode; onOpen?: () => void }) {
  const quote = quoteOf(today), inLang = (text: string) => (lang === "vi" ? text.split("|").at(-1) : text.split("|")[0]);
  const open = t("Open this photo", "Mở hình này");
  return (
    <header className="poster">
      <p className="app-name">{APP_NAME}</p>
      <div className="poster-frame">
        <FadeImage className="poster-picture" url={url} look={look} />
        {onOpen && <button aria-label={open} title={open} onClick={onOpen} />}
      </div>
      <h1>{children}</h1>
      <figure className="quote">
        <blockquote>{lang === "vi" ? quote.vi : quote.en}</blockquote>
        <p lang={lang === "vi" ? "en" : "vi"}>{lang === "vi" ? quote.en : quote.vi}</p>
        <figcaption><b>{inLang(quote.who)}</b>{quote.from && `, ${inLang(quote.from)}`}</figcaption>
      </figure>
    </header>
  );
}
