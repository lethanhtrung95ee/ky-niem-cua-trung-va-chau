import { useEffect, useRef } from "react";
import { type DateKey, formatLong } from "../lib/dates.ts";
import { photoCount, t } from "../lib/lang.ts";
import type { News } from "../lib/news.ts";
import { PEOPLE } from "../lib/profile.ts";
import { type Library, useImage } from "../library.ts";
import { background, Icon } from "./bits.tsx";

/** One line: who did what on this day. */
function sentence({ who, photos, comments, title, note }: News): string {
  const did = [
    photos.length && `${t("added", "thêm")} ${photoCount(photos.length)}`,
    note && t("wrote in the diary", "viết nhật ký"),
    title && t("set the title", "đặt tiêu đề"),
    comments.length && t("commented", "bình luận"),
  ].filter(Boolean).join(", ");
  const names = PEOPLE.filter((p) => who.includes(p.id)).map((p) => p.name).join(t(" and ", " và "));
  return names ? `${names} ${did}` : did[0].toUpperCase() + did.slice(1);
}

function Entry({ library, news, onOpen }: { library: Library; news: News; onOpen: () => void }) {
  const cover = news.photos[0] ?? library.day(news.date)?.photos[0];
  useEffect(() => library.loadDay(news.date));
  const url = useImage(library, cover && news.date, cover, "thumb");
  const text = news.comments.at(-1)?.text ?? news.note ?? news.title;
  return (
    <li><button onClick={onOpen}>
      <i style={background(url)} />
      <span><b>{sentence(news)}</b><small>{formatLong(news.date)}</small>{text && <q>{text}</q>}</span>
    </button></li>
  );
}

/** What came in since this browser last looked, to open with one click. */
export function NewsBell({ library, onOpen }: { library: Library; onOpen: (date: DateKey, photoId?: string) => void }) {
  const popover = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const { news } = library;
  const place = () => {
    const at = button.current!.getBoundingClientRect(), width = Math.min(420, innerWidth * 0.94);
    popover.current!.style.top = `${at.bottom + 8}px`;
    popover.current!.style.left = `${Math.max(10, Math.min(at.left, innerWidth - width - 10))}px`;
  };
  const label = news.length ? t(`What's new: ${news.length}`, `Có gì mới: ${news.length} ngày`) : t("What's new", "Có gì mới");
  return (
    <>
      <button ref={button} className="button round bell" aria-label={label} title={label} popoverTarget="news" onClick={place}>
        <Icon name="bell" />{news.length > 0 && <b>{news.length > 99 ? "99+" : news.length}</b>}
      </button>
      <div id="news" className="appearance news" popover="auto" ref={popover}>
        <h2>{t("What's new", "Có gì mới")}</h2>
        {news.length ? <>
          <ul>{news.slice(0, 40).map((n) => <Entry key={n.date} library={library} news={n} onOpen={() => { popover.current!.hidePopover(); onOpen(n.date, n.photos[0]?.id); }} />)}</ul>
          <button className="button outline" onClick={() => void library.markSeen()}>{t("Mark all as seen", "Đánh dấu đã xem hết")}</button>
        </> : <p>{t("Nothing new since you last looked.", "Chưa có gì mới từ lần xem trước.")}</p>}
      </div>
    </>
  );
}
