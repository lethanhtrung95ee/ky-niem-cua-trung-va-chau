import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { type DateKey, dayOf, formatDate, formatShort, monthOf, weekday, yearOf } from "../lib/dates.ts";
import { downloadBlob } from "../lib/download.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { toLunar } from "../lib/lunar.ts";
import { placeLabel } from "../lib/places.ts";
import { type Library, type PhotoAt, useImage } from "../library.ts";
import { toAppError } from "../storage/errors.ts";
import type { Comment, Day, PhotoLocation, PhotoRef } from "../storage/types.ts";
import { background, Dialog, HolidayName, Icon } from "./bits.tsx";
import { growFromClick } from "./grow.ts";
import { LocationDialog } from "./LocationDialog.tsx";
import { MoveDialog } from "./MoveDialog.tsx";
import { PlansSection } from "./Plans.tsx";
import { Composer, Messages } from "./Messages.tsx";
import { TextForm } from "./TextForm.tsx";
import { useCities } from "./useCities.ts";
import { t } from "../lib/lang.ts";

/** One photo in the viewer's list, which is either one day or a whole month. */
export interface Item { date: DateKey; photo: PhotoRef }

function StripPhoto({ library, item, on, near, label, onPick }: { library: Library; item: Item; on: boolean; near: boolean; label: string; onPick: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const wanted = useRef(near); // only photos near the current one are fetched
  if (near) wanted.current = true;
  const url = useImage(library, item.date, wanted.current ? item.photo : undefined, "thumb");
  useEffect(() => {
    if (!on) return;
    const show = (behavior: ScrollBehavior) => {
      const el = button.current!, strip = el.parentElement!;
      strip.scrollTo({ left: el.offsetLeft - strip.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2, behavior });
    };
    if (button.current!.offsetWidth) return show("smooth");
    const frame = requestAnimationFrame(() => show("instant")); // the dialog around it is not open yet
    return () => cancelAnimationFrame(frame);
  }, [on]);
  return <button ref={button} className={on ? "on" : ""} aria-label={label} title={label} aria-pressed={on} style={background(url)} onClick={onPick} />;
}

interface Props {
  library: Library;
  items: Item[];
  index: number;
  day: Day | null | undefined; // the day of the photo on show
  onPick: (i: number) => void;
  onAdd: () => void;
  onClose: () => void;
  onDirty: (dirty: boolean) => void;
  mayLeave: () => boolean; // asks first when something written is not saved yet
  onMoved: (date: DateKey, photoId: string, count: number) => void;
  onDelete: (photos: PhotoAt[]) => void;
  onSelect: (first: PhotoAt) => void;
}

/** Photos over the whole window, with what belongs to the photo on it, and beside it the page of its day. */
export function DayViewer({ library, items, index, day, onPick, onAdd, onClose, onDirty, mayLeave, onMoved, onDelete, onSelect }: Props) {
  const { date, photo: shown } = items[index], next = items[index + 1];
  const photo = day?.photos.find((p) => p.id === shown.id);
  const thumb = useImage(library, date, shown, "thumb"), large = useImage(library, date, shown, "preview");
  useImage(library, next?.date, next?.photo, "preview"); // ready before it is asked for
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => growFromClick(stage.current!), []);
  const add = `${t("Add photos to", "Thêm hình vào")} ${formatShort(date)}`;
  const [placing, setPlacing] = useState(false);
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useCities(!!photo?.location && !photo.location.placeName);
  useEffect(() => setError(""), [date]);

  /** Saves a changed copy of the day. `day` is kept as the base, so edits from another computer can be merged. */
  const save: Save = async (message, change) => {
    const mine = structuredClone(day!);
    change(mine);
    setBusy(true);
    setError("");
    try {
      await library.save(yearOf(date), [{ base: day!, mine }], [], message);
    } catch (e) {
      setError(toAppError(e).message);
      throw e;
    } finally {
      setBusy(false);
    }
  };
  const setLocation = (location: PhotoLocation | undefined) => {
    setPlacing(false);
    save("Edit place", (d) => {
      const p = d.photos.find((x) => x.id === shown.id)!;
      if (location) p.location = location; else delete p.location;
    }).catch(() => {});
  };
  const move = async (to: DateKey, all: boolean) => {
    if (!mayLeave()) return setMoving(false);
    const ids = all ? day!.photos.map((p) => p.id) : [shown.id];
    await library.movePhotos(date, ids, to);
    onMoved(to, shown.id, ids.length);
    setMoving(false);
  };
  const forGood = t("This also removes it from GitHub and cannot be undone.", "Hình bị xóa hẳn khỏi lịch và khỏi GitHub, không lấy lại được.");
  const withTexts = day?.title || day?.note || day?.comments.length ? ` ${t("The title, diary and comments of the day go with it.", "Tiêu đề, nhật ký và bình luận của ngày này cũng bị xóa.")}` : "";
  const removePhoto = () => {
    const last = day!.photos.length === 1 ? withTexts : "";
    if (!confirm(`${t("Delete this photo?", "Xóa hình này?")}${last}\n\n${forGood}`)) return;
    onDelete([{ date, id: shown.id }]);
  };
  const removeAll = () => {
    if (!confirm(`${t(`Delete all ${day!.photos.length} photos of ${formatShort(date)}?`, `Xóa hết ${day!.photos.length} hình của ngày ${formatShort(date)}?`)}${withTexts}\n\n${forGood}`)) return;
    onDelete(day!.photos.map((p) => ({ date, id: p.id })));
  };
  const menu = useRef<HTMLDivElement>(null);
  const askDelete = (e: MouseEvent<HTMLButtonElement>) => {
    const at = e.currentTarget.getBoundingClientRect(), box = menu.current!;
    box.style.top = `${at.bottom + 8}px`;
    box.style.right = `${document.documentElement.clientWidth - at.right}px`;
    box.showPopover();
  };
  const download = async () => {
    try {
      downloadBlob(await library.provider.getImage(date, photo!, "original"), photo!.name ?? photo!.original.split("/").pop()!);
    } catch (e) {
      setError(toAppError(e).message);
    }
  };
  const place = placeLabel(photo?.location), time = photo?.takenAt?.slice(11, 16);

  return (
    <Dialog className="viewer" label={`${weekday(date)}, ${formatDate(date)}`} onClose={onClose}>
      <i className="blurred" style={background(thumb)} />
      <div className="stage" ref={stage}>
        <div className="picture">
          {(large ?? thumb) && <img className={large ? "" : "loading"} draggable={false} src={large ?? thumb} alt={day?.title || `${t("Photo", "Hình")} ${index + 1}`} />}
          {index > 0 && <button className="nav previous" aria-label={t("Previous photo", "Hình trước")} title={t("Previous photo", "Hình trước")} onClick={() => onPick(index - 1)}><Icon name="left" /></button>}
          {next && <button className="nav next" aria-label={t("Next photo", "Hình sau")} title={t("Next photo", "Hình sau")} onClick={() => onPick(index + 1)}><Icon name="right" /></button>}
        </div>
        <div className="tools">
          {photo && <>
            <button aria-label={t("Place", "Vị trí")} title={place ? t("Change the place", "Đổi vị trí") : t("Add a place", "Thêm vị trí")} disabled={busy} onClick={() => setPlacing(true)}><Icon name="pin" /></button>
            <button aria-label={t("Move to another day", "Chuyển sang ngày khác")} title={t("Move to another day", "Chuyển sang ngày khác")} disabled={busy} onClick={() => setMoving(true)}><Icon name="calendar" /></button>
            <button aria-label={t("Download", "Tải ảnh")} title={t("Download", "Tải ảnh")} onClick={download}><Icon name="download" /></button>
            <button aria-label={t("Delete", "Xóa hình")} title={t("Delete", "Xóa hình")} disabled={busy} onClick={askDelete}><Icon name="trash" /></button>
          </>}
        </div>
        <div className="menu" popover="auto" ref={menu} onClick={() => menu.current!.hidePopover()}>
          <button onClick={removePhoto}><Icon name="trash" />{t("Delete this photo", "Xóa hình này")}</button>
          {day && day.photos.length > 1 && <button onClick={removeAll}><Icon name="trash" />{t(`Delete all ${day.photos.length} photos of this day`, `Xóa hết ${day.photos.length} hình của ngày này`)}</button>}
          <button className="plain" onClick={() => onSelect({ date, id: shown.id })}><Icon name="grid" />{t("Select several photos…", "Chọn nhiều hình để xóa…")}</button>
        </div>
        <div className="strip">
          <div>{items.map((item, i) => <StripPhoto key={item.date + item.photo.id} library={library} item={item} label={`${t("Photo", "Hình")} ${i + 1}, ${formatShort(item.date)}`} on={i === index} near={Math.abs(i - index) < 9} onPick={() => onPick(i)} />)}</div>
          <button className="strip-add" aria-label={add} title={add} onClick={onAdd}><Icon name="plus" /></button>
          {items.length > 1 && <span className="counter">{index + 1} / {items.length}</span>}
        </div>
      </div>
      <button className="close" aria-label={t("Close", "Đóng")} title={t("Close", "Đóng")} onClick={onClose}><Icon name="cross" /></button>
      <div className="viewer-side">
        {day
          ? <DayPage key={date} library={library} day={day} busy={busy} error={error} save={save} onDirty={onDirty} where={(place || time) && <button className="where" title={t("Change the place", "Đổi vị trí")} disabled={busy} onClick={() => setPlacing(true)}>{place && <><Icon name="pin" />{place}</>}{time && <time>{time}</time>}</button>} />
          : <div className="page"><header><DateLine date={date} /></header><p className="muted">{library.problem || library.missingYears.has(yearOf(date)) ? t("This day cannot be opened yet.", "Chưa mở được ngày này.") : t("Loading…", "Đang tải…")}</p></div>}
      </div>
      {moving && day && photo && <MoveDialog date={date} count={day.photos.length} hasTexts={!!(day.title || day.note || day.comments.length)} onMove={move} onClose={() => setMoving(false)} />}
      {placing && photo && <LocationDialog library={library} current={photo.location} count={1} onClose={() => setPlacing(false)} onPick={setLocation} />}
    </Dialog>
  );
}

type Save = (message: string, change: (copy: Day) => void) => Promise<void>;

function DateLine({ date }: { date: DateKey }) {
  const lunar = toLunar(yearOf(date), monthOf(date), dayOf(date));
  return <p className="date-line"><b>{weekday(date)}, {formatDate(date)}</b><span>{t("Lunar ", "")}{lunar.day}/{lunar.month}{lunar.leap && t(" (leap)", " nhuận")}{t("", " âm lịch")}</span></p>;
}

function DayPage({ library, day, busy, error, save, onDirty, where }: { library: Library; day: Day; busy: boolean; error: string; save: Save; onDirty: (dirty: boolean) => void; where: ReactNode }) {
  const holidays = holidaysOn(day.date);
  const [editing, setEditing] = useState<"title" | "note" | "">("");
  const [showComments, setShowComments] = useState(true);
  // Several boxes can hold unsaved text at once
  const unsaved = useRef(new Set<string>());
  const mark = (box: string, dirty: boolean) => {
    if (dirty) unsaved.current.add(box); else unsaved.current.delete(box);
    onDirty(unsaved.current.size > 0);
  };
  const removeMessage = (m: Comment) => {
    if (confirm(`${t("Delete the comment of", "Xóa bình luận của")} ${m.author}?`)) save("Delete comment", (d) => { d.comments = d.comments.filter((x) => x.id !== m.id); }).catch(() => {});
  };
  return (
    <>
      <div className="page">
        <header>
          <DateLine date={day.date} />
          {where}
          {editing === "title"
            ? <TextForm className="title-form" label={t("Title", "Tiêu đề")} placeholder={t("Title", "Tiêu đề")} initial={day.title} onDirty={(d) => mark("title", d)} onClose={() => setEditing("")} onSave={(title) => save("Edit title", (d) => { d.title = title; })} />
            : <button className={`day-title ${day.title ? "" : "empty"}`} title={t("Click to edit the title", "Bấm để sửa tiêu đề")} onClick={() => setEditing("title")}>{day.title || t("Add a title", "Thêm tiêu đề")}<Icon name="pencil" /></button>}
          <h3>{t("Diary", "Nhật ký")}</h3>
          {editing === "note"
            ? <TextForm className="note-form" label={t("Diary", "Nhật ký")} placeholder={t("Where, with whom, what was fun?", "Hôm đó đi đâu, với ai, có gì vui?")} initial={day.note ?? ""} multiline onDirty={(d) => mark("note", d)} onClose={() => setEditing("")} onSave={(text) => save("Edit note", (d) => { if (text) d.note = text; else delete d.note; })} />
            : <button className={`day-note ${day.note ? "" : "empty"}`} title={t("Click to edit the diary", "Bấm để sửa nhật ký")} onClick={() => setEditing("note")}>{day.note || t("Write about this day", "Viết nhật ký")}<Icon name="pencil" /></button>}
          {holidays.length > 0 && <p className="date-holidays">{holidays.map((h) => <HolidayName key={h.name} holiday={h} />)}</p>}
        </header>
        {error && <p className="error" role="alert">{error}</p>}
        <PlansSection library={library} date={day.date} />
        <section>
          <h3>{day.comments.length ? <button aria-expanded={showComments} onClick={() => setShowComments(!showComments)}>{day.comments.length} {t(day.comments.length === 1 ? "comment" : "comments", "bình luận")}<Icon name="down" /></button> : t("Comments", "Bình luận")}</h3>
          {day.comments.length === 0 && <p className="muted">{t("No comments yet.", "Chưa có bình luận nào.")}</p>}
          <div hidden={!showComments}><Messages library={library} messages={day.comments} names={[...library.authors]} busy={busy} onDirty={mark} onDelete={removeMessage} onEdit={(m, text) => save("Edit comment", (d) => { d.comments.find((x) => x.id === m.id)!.text = text; })} /></div>
        </section>
      </div>
      <Composer library={library} onDirty={(d) => mark("new", d)} onSend={(text, author) => (setShowComments(true), save("Add comment", (d) => void d.comments.push({ id: crypto.randomUUID(), author, text, createdAt: new Date().toISOString() })))} />
    </>
  );
}
