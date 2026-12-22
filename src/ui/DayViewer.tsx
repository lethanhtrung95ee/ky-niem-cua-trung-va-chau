import { useEffect, useRef, useState } from "react";
import { type DateKey, dayOf, formatDate, formatShort, monthOf, weekday, yearOf } from "../lib/dates.ts";
import { downloadBlob } from "../lib/download.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { placeLabel } from "../lib/places.ts";
import { type Library, useImage } from "../library.ts";
import { toAppError } from "../storage/errors.ts";
import type { Comment, Day, Photo, PhotoLocation, PhotoRef } from "../storage/types.ts";
import { background, Dialog, HolidayName, Icon } from "./bits.tsx";
import { LocationDialog } from "./LocationDialog.tsx";
import { TextForm } from "./TextForm.tsx";

/** One photo in the viewer's list, which is either one day or a whole month. */
export interface Item { date: DateKey; photo: PhotoRef }

function StripPhoto({ library, item, on, near, label, onPick }: { library: Library; item: Item; on: boolean; near: boolean; label: string; onPick: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const wanted = useRef(near); // only photos near the current one are fetched
  if (near) wanted.current = true;
  const url = useImage(library, item.date, wanted.current ? item.photo : undefined, "thumb");
  useEffect(() => {
    const el = button.current!, strip = el.parentElement!;
    if (on) strip.scrollTo({ left: el.offsetLeft - strip.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2, behavior: "smooth" });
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
}

/** Photos over the whole window, and beside each one everything written about it. */
export function DayViewer({ library, items, index, day, onPick, onAdd, onClose, onDirty }: Props) {
  const { date, photo: shown } = items[index], next = items[index + 1];
  const photo = day?.photos.find((p) => p.id === shown.id);
  const thumb = useImage(library, date, shown, "thumb"), large = useImage(library, date, shown, "preview");
  useImage(library, next?.date, next?.photo, "preview"); // ready before it is asked for
  const add = `Thêm hình vào ${formatShort(date)}`;
  return (
    <Dialog className="viewer" label={`${weekday(date)}, ${formatDate(date)}`} onClose={onClose}>
      <div className="stage">
        <i className="blurred" style={background(thumb)} />
        {(large ?? thumb) && <img className={large ? "" : "loading"} src={large ?? thumb} alt={day?.title || `Hình ${index + 1}`} />}
        {index > 0 && <button className="nav previous" aria-label="Hình trước" title="Hình trước" onClick={() => onPick(index - 1)}><Icon name="left" /></button>}
        {next && <button className="nav next" aria-label="Hình sau" title="Hình sau" onClick={() => onPick(index + 1)}><Icon name="right" /></button>}
        {items.length > 1 && <span className="counter">{index + 1} / {items.length}</span>}
      </div>
      <div className="viewer-side">
        <button className="close" aria-label="Đóng" title="Đóng" onClick={onClose}><Icon name="cross" /></button>
        {day && photo
          ? <DayDetails key={date} library={library} day={day} photo={photo} onDirty={onDirty} />
          : <><div className="viewer-bar" /><DateHead date={date} /><p className="details muted">{library.problem || library.missingYears.has(yearOf(date)) ? "Chưa mở được ngày này." : "Đang tải…"}</p></>}
        <div className="strip">
          <div>{items.map((item, i) => <StripPhoto key={item.date + item.photo.id} library={library} item={item} label={`Hình ${i + 1}, ngày ${formatShort(item.date)}`} on={i === index} near={Math.abs(i - index) < 9} onPick={() => onPick(i)} />)}</div>
          <button className="strip-add" aria-label={add} title={add} onClick={onAdd}><Icon name="plus" /></button>
        </div>
      </div>
    </Dialog>
  );
}

function DateHead({ date, photo }: { date: DateKey; photo?: Photo }) {
  const holidays = holidaysOn(date), place = placeLabel(photo?.location);
  return (
    <div className="date-head">
      <b>{dayOf(date)}</b>
      <div>
        <strong>{weekday(date)}</strong>
        <p>Tháng {monthOf(date)}, {yearOf(date)}{photo?.takenAt && ` · ${photo.takenAt.slice(11, 16)}`}</p>
        {place && <p className="place"><Icon name="pin" />{place}</p>}
        {holidays.length > 0 && <p className="date-holidays">{holidays.map((h) => <HolidayName key={h.name} holiday={h} />)}</p>}
      </div>
    </div>
  );
}

/** Reads as plain text once something is written; a click turns it back into a box. */
function Written({ text, className, label, placeholder, multiline, onDirty, onSave }: { text: string; className: string; label: string; placeholder: string; multiline?: boolean; onDirty: (dirty: boolean) => void; onSave: (text: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  if (text && !editing) return <button className={`written ${className}`} title="Bấm để sửa" onClick={() => setEditing(true)}><span>{text}</span><Icon name="pencil" /></button>;
  return <TextForm className={className} label={label} placeholder={placeholder} initial={text} multiline={multiline} autoFocus={editing} onDirty={onDirty} onCancel={editing ? () => setEditing(false) : undefined}
    onSave={async (value) => { await onSave(value); setEditing(false); }} />;
}

function DayDetails({ library, day, photo, onDirty }: { library: Library; day: Day; photo: Photo; onDirty: (dirty: boolean) => void }) {
  const { date } = day;
  const [editing, setEditing] = useState(""); // the id of the comment being changed
  const [placing, setPlacing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Several boxes can hold unsaved text at once
  const unsaved = useRef(new Set<string>());
  const mark = (box: string) => (dirty: boolean) => {
    if (dirty) unsaved.current.add(box); else unsaved.current.delete(box);
    onDirty(unsaved.current.size > 0);
  };

  /** Saves a changed copy of the day. `day` is kept as the base, so edits from another computer can be merged. */
  const save = async (message: string, change: (copy: Day) => void) => {
    const mine = structuredClone(day);
    change(mine);
    setBusy(true);
    setError("");
    try {
      await library.save(yearOf(date), [{ base: day, mine }], [], message);
    } catch (e) {
      setError(toAppError(e).message);
      throw e;
    } finally {
      setBusy(false);
    }
  };
  const quietly = (work: Promise<void>) => void work.catch(() => {});
  const inPhoto = (copy: Day) => copy.photos.find((p) => p.id === photo.id)!;

  const setNote = (text: string) => save("Edit note", (d) => { if (text) d.note = text; else delete d.note; });
  const setLocation = (location: PhotoLocation | undefined) => {
    setPlacing(false);
    quietly(save("Edit place", (d) => { if (location) inPhoto(d).location = location; else delete inPhoto(d).location; }));
  };
  const addComment = (text: string, author: string) => save("Add comment", (d) => void d.comments.push({ id: crypto.randomUUID(), author, text, createdAt: new Date().toISOString() }));
  const editComment = (c: Comment, text: string, author: string) => save("Edit comment", (d) => void Object.assign(d.comments.find((x) => x.id === c.id)!, { text, author }));
  const removeComment = (c: Comment) => {
    if (confirm(`Xóa lời nhắn của ${c.author}?`)) quietly(save("Delete comment", (d) => { d.comments = d.comments.filter((x) => x.id !== c.id); }));
  };
  const removePhoto = () => {
    const last = day.photos.length === 1 && (day.title || day.note || day.comments.length) ? " Đây là hình cuối cùng của ngày, nên những gì đã viết cho ngày này cũng bị xóa." : "";
    if (!confirm(`Xóa hình này?${last}\n\nHình bị xóa hẳn khỏi lịch và khỏi Git, không lấy lại được.`)) return;
    quietly(save("Delete photo", (d) => { d.photos = d.photos.filter((p) => p.id !== photo.id); }));
  };
  const download = async () => {
    try {
      const file = photo.original.split("/").pop()!;
      downloadBlob(await library.provider.getImage(date, photo, "original"), photo.name ?? file);
    } catch (e) {
      setError(toAppError(e).message);
    }
  };
  const authors = [...library.authors];

  const place = placeLabel(photo.location) ? "Đổi vị trí" : "Thêm vị trí";

  return (
    <>
      <div className="viewer-bar">
        <button aria-label={place} title={place} disabled={busy} onClick={() => setPlacing(true)}><Icon name="pin" /></button>
        <button aria-label="Tải ảnh" title="Tải ảnh" onClick={download}><Icon name="download" /></button>
        <button className="danger" aria-label="Xóa hình" title="Xóa hình" disabled={busy} onClick={removePhoto}><Icon name="trash" /></button>
      </div>
      <DateHead date={date} photo={photo} />
      <div className="details">
        {error && <p className="error" role="alert">{error}</p>}
        <div className="day-text">
          <Written className="title-box" label="Tiêu đề của ngày" placeholder="Đặt tiêu đề cho ngày này" text={day.title} onDirty={mark("title")} onSave={(title) => save("Edit title", (d) => { d.title = title; })} />
          <Written className="note-box" label="Chuyện hôm đó" placeholder="Hôm đó có chuyện gì?" text={day.note ?? ""} multiline onDirty={mark("note")} onSave={setNote} />
        </div>
        <section>
          <h3>Lời nhắn</h3>
          {day.comments.map((c) => editing === c.id
            ? <TextForm key={c.id} label="Sửa lời nhắn" placeholder="Lời nhắn" initial={c.text} author={c.author} authors={authors} multiline required autoFocus onDirty={mark(c.id)} onCancel={() => setEditing("")} onSave={async (text, author) => { await editComment(c, text, author); setEditing(""); }} />
            : <div key={c.id} className="comment"><b>{c.author}</b><p>{c.text}</p><span><button className="link small" onClick={() => setEditing(c.id)}>Sửa</button><button className="link small" disabled={busy} onClick={() => removeComment(c)}>Xóa</button></span></div>)}
          <TextForm className="message-box" label="Thêm lời nhắn" placeholder="Nhắn vài lời…" authors={authors} multiline required clears saveLabel="Gửi" onDirty={mark("new")} onSave={addComment} />
        </section>
      </div>
      {placing && <LocationDialog current={photo.location} count={1} onClose={() => setPlacing(false)} onPick={setLocation} />}
    </>
  );
}
