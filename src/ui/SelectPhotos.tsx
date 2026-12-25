import { type MouseEvent, useEffect, useRef, useState } from "react";
import { type DateKey, formatLong } from "../lib/dates.ts";
import { photoCount, t } from "../lib/lang.ts";
import { type Library, type PhotoAt, useImage } from "../library.ts";
import type { MonthIndex, PhotoRef } from "../storage/types.ts";
import { background, Dialog, Icon } from "./bits.tsx";

const keyOf = (date: DateKey, id: string) => `${date}/${id}`;

function Tile({ library, date, photo, on, label, onClick }: { library: Library; date: DateKey; photo: PhotoRef; on: boolean; label: string; onClick: (e: MouseEvent) => void }) {
  const box = useRef<HTMLButtonElement>(null);
  const [seen, setSeen] = useState(false); // a big month is only fetched as far as it is scrolled
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { rootMargin: "400px" });
    watcher.observe(box.current!);
    return () => watcher.disconnect();
  }, []);
  const url = useImage(library, date, seen ? photo : undefined, "thumb");
  return <button ref={box} type="button" className={`pick ${on ? "on" : ""}`} aria-pressed={on} aria-label={label} style={background(url)} onClick={onClick}><i>{on && <Icon name="check" />}</i></button>;
}

interface Props { library: Library; index: MonthIndex; title: string; first?: PhotoAt; onDelete: (photos: PhotoAt[]) => void; onClose: () => void }

/** All photos of a month, to tick the ones to delete. */
export function SelectPhotos({ library, index, title, first, onDelete, onClose }: Props) {
  const [chosen, setChosen] = useState(() => new Set(first ? [keyOf(first.date, first.id)] : []));
  const last = useRef(""); // where a range picked with Shift starts
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (first) body.current!.querySelector(`[data-day="${first.date}"]`)?.scrollIntoView();
    // only when it opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const all = index.days.flatMap((d) => d.photos.map((p) => ({ date: d.date, id: p.id })));
  const keys = all.map((p) => keyOf(p.date, p.id));
  const picked = all.filter((p) => chosen.has(keyOf(p.date, p.id))); // some may have been deleted elsewhere meanwhile
  const mark = (list: string[], on: boolean) => setChosen((old) => {
    const next = new Set(old);
    for (const k of list) if (on) next.add(k); else next.delete(k);
    return next;
  });
  const click = (key: string, shift: boolean) => {
    const from = shift ? keys.indexOf(last.current) : -1, to = keys.indexOf(key);
    mark(from < 0 ? [key] : keys.slice(Math.min(from, to), Math.max(from, to) + 1), !chosen.has(key));
    last.current = key;
  };
  const remove = () => {
    const emptied = index.days.some((d) => d.photos.every((p) => chosen.has(keyOf(d.date, p.id))));
    const texts = emptied ? ` ${t("Days left without photos also lose their title, diary and comments.", "Ngày nào không còn hình thì tiêu đề, nhật ký và bình luận cũng bị xóa.")}` : "";
    if (confirm(`${t(`Delete ${photoCount(picked.length)}?`, `Xóa ${picked.length} hình?`)}${texts}\n\n${t("This also removes them from GitHub and cannot be undone.", "Hình bị xóa hẳn khỏi lịch và khỏi GitHub, không lấy lại được.")}`)) onDelete(picked);
  };
  const everything = picked.length === all.length;
  return (
    <Dialog className="dialog add" label={t("Select photos", "Chọn hình")} onClose={onClose}>
      <div className="add-drop">
        <div className="dialog-top select-top">
          <h2>{title}</h2>
          <button type="button" className="link" onClick={() => mark(keys, !everything)}>{everything ? t("Clear all", "Bỏ chọn hết") : t("Select all", "Chọn hết")}</button>
        </div>
        <div className="dialog-body" ref={body}>
          {index.days.map((d) => {
            const own = d.photos.map((p) => keyOf(d.date, p.id)), full = own.every((k) => chosen.has(k));
            return (
              <section key={d.date} data-day={d.date}>
                <div className="select-day"><h3>{formatLong(d.date)}</h3><button type="button" className="link" onClick={() => mark(own, !full)}>{full ? t("Clear", "Bỏ chọn") : t("Select the day", "Chọn cả ngày")}</button></div>
                <div className="draft-photos">{d.photos.map((p, i) => <Tile key={p.id} library={library} date={d.date} photo={p} on={chosen.has(own[i])} label={`${t("Photo", "Hình")} ${i + 1}, ${formatLong(d.date)}`} onClick={(e) => click(own[i], e.shiftKey)} />)}</div>
              </section>
            );
          })}
        </div>
        <div className="dialog-end">
          <b className="first" role="status">{picked.length ? t(`${picked.length} selected`, `Đã chọn ${picked.length} hình`) : t("Click photos to select them", "Bấm vào hình để chọn")}</b>
          <button type="button" className="button outline" onClick={onClose}>{t("Cancel", "Hủy")}</button>
          <button type="button" className="button danger" disabled={!picked.length} onClick={remove}><Icon name="trash" />{t("Delete", "Xóa")}{picked.length > 0 && ` (${picked.length})`}</button>
        </div>
      </div>
    </Dialog>
  );
}
