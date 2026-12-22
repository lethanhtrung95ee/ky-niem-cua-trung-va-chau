import { useState } from "react";
import { type DateKey, dayOf, formatDate, monthOf, weekday, yearOf } from "../lib/dates.ts";
import { downloadBlob } from "../lib/download.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { placeLabel } from "../lib/places.ts";
import { type Library, useImage } from "../library.ts";
import { toAppError } from "../storage/errors.ts";
import type { Comment, Day, Photo, PhotoLocation, PhotoRef } from "../storage/types.ts";
import { background, Dialog, Icon } from "./bits.tsx";
import { LocationDialog } from "./LocationDialog.tsx";
import { TextForm } from "./TextForm.tsx";

function StripPhoto({ library, date, photo, on, index, onPick }: { library: Library; date: DateKey; photo: PhotoRef; on: boolean; index: number; onPick: () => void }) {
  return <button className={on ? "on" : ""} aria-label={`Hình ${index + 1}`} aria-pressed={on} style={background(useImage(library, date, photo, "thumb"))} onClick={onPick} />;
}

interface Props {
  library: Library;
  date: DateKey;
  day: Day | null | undefined;
  photos: PhotoRef[]; // known before the day itself has loaded
  index: number;
  onPick: (i: number) => void;
  onAdd: () => void;
  onClose: () => void;
  onDirty: (dirty: boolean) => void;
}

/** One day over the whole window: the photo, and beside it everything written about it. */
export function DayViewer({ library, date, day, photos, index, onPick, onAdd, onClose, onDirty }: Props) {
  const shown = photos[index], photo = day?.photos.find((p) => p.id === shown?.id);
  const thumb = useImage(library, date, shown, "thumb"), large = useImage(library, date, shown, "preview");
  const holidays = holidaysOn(date).map((h) => h.name).join(" · ");
  const add = `Thêm hình vào ${dayOf(date)}/${monthOf(date)}`;
  return (
    <Dialog className="viewer" label={`${weekday(date)}, ${formatDate(date)}`} onClose={onClose}>
      <div className="stage">
        <i className="blurred" style={background(thumb)} />
        {(large ?? thumb) && <img className={large ? "" : "loading"} src={large ?? thumb} alt={photo?.note || day?.title || `Hình ${index + 1}`} />}
        {photos.length > 1 && <>
          <button className="nav previous" aria-label="Hình trước" title="Hình trước" onClick={() => onPick(index - 1)}><Icon name="left" /></button>
          <button className="nav next" aria-label="Hình sau" title="Hình sau" onClick={() => onPick(index + 1)}><Icon name="right" /></button>
        </>}
      </div>
      <div className="viewer-side">
        <button className="close" aria-label="Đóng" title="Đóng" onClick={onClose}><Icon name="cross" /></button>
        {day && photo
          ? <DayDetails key={photo.id} library={library} day={day} photo={photo} holidays={holidays} onDirty={onDirty} />
          : <div className="caption"><h2>{holidays || weekday(date)}</h2><p>{weekday(date)}, {formatDate(date)}</p><p>{library.problem || library.missingYears.has(yearOf(date)) ? "Chưa mở được ngày này." : "Đang tải…"}</p></div>}
        <div className="strip">
          {photos.map((p, i) => <StripPhoto key={p.id} library={library} date={date} photo={p} index={i} on={i === index} onPick={() => onPick(i)} />)}
          <button className="strip-add" aria-label={add} title={add} onClick={onAdd}><Icon name="plus" /></button>
        </div>
      </div>
    </Dialog>
  );
}

type Editing = { what: "title" | "note" | "new-comment" } | { what: "comment"; id: string } | null;

function DayDetails({ library, day, photo, holidays, onDirty }: { library: Library; day: Day; photo: Photo; holidays: string; onDirty: (dirty: boolean) => void }) {
  const { date } = day;
  const [editing, setEditing] = useState<Editing>(null);
  const [placing, setPlacing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const comments = day.comments.filter((c) => c.photoId === photo.id);
  const stop = () => {
    setEditing(null);
    onDirty(false);
  };

  /** Saves a changed copy of the day. `day` is kept as the base, so edits from another computer can be merged. */
  const save = async (message: string, change: (copy: Day) => void) => {
    const mine = structuredClone(day);
    change(mine);
    setBusy(true);
    setError("");
    try {
      await library.save(yearOf(date), [{ base: day, mine }], [], message);
      stop();
    } catch (e) {
      setError(toAppError(e).message);
      throw e;
    } finally {
      setBusy(false);
    }
  };
  const quietly = (work: Promise<void>) => void work.catch(() => {});
  const inPhoto = (copy: Day) => copy.photos.find((p) => p.id === photo.id)!;

  const setNote = (text: string) => save("Edit note", (d) => { if (text) inPhoto(d).note = text; else delete inPhoto(d).note; });
  const setLocation = (location: PhotoLocation | undefined) => {
    setPlacing(false);
    quietly(save("Edit place", (d) => { if (location) inPhoto(d).location = location; else delete inPhoto(d).location; }));
  };
  const addComment = (text: string, author: string) => save("Add comment", (d) => void d.comments.push({ id: crypto.randomUUID(), photoId: photo.id, author, text, createdAt: new Date().toISOString() }));
  const editComment = (c: Comment, text: string, author: string) => save("Edit comment", (d) => void Object.assign(d.comments.find((x) => x.id === c.id)!, { text, author }));
  const removeComment = (c: Comment) => {
    if (confirm(`Xóa lời bình của ${c.author}?`)) quietly(save("Delete comment", (d) => { d.comments = d.comments.filter((x) => x.id !== c.id); }));
  };
  const removePhoto = () => {
    const more = comments.length || photo.note ? " Ghi chú và lời bình của hình cũng bị xóa." : "";
    if (!confirm(`Xóa hình này khỏi lịch?${more}\n\nHình vẫn còn trong lịch sử Git của repo.`)) return;
    quietly(save("Delete photo", (d) => {
      d.photos = d.photos.filter((p) => p.id !== photo.id);
      d.comments = d.comments.filter((c) => c.photoId !== photo.id);
    }));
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

  return (
    <>
      <div className="caption">
        {editing?.what === "title"
          ? <TextForm label="Tiêu đề của ngày" initial={day.title} onDirty={onDirty} onCancel={stop} onSave={(title) => save("Edit title", (d) => { d.title = title; })} />
          : <h2>{day.title || holidays || weekday(date)} <button className="link edit-title" onClick={() => setEditing({ what: "title" })}>{day.title ? "Sửa" : "Đặt tiêu đề"}</button></h2>}
        <p>{[`${weekday(date)}, ${formatDate(date)}`, photo.takenAt?.slice(11, 16), day.title && holidays].filter(Boolean).join(" · ")}</p>
        {photo.location && <button className="place-name" title="Đổi vị trí" disabled={busy} onClick={() => setPlacing(true)}><Icon name="pin" />{placeLabel(photo.location)}</button>}
      </div>
      <div className="details">
        {error && <p className="error" role="alert">{error}</p>}
        {editing?.what === "note"
          ? <TextForm label="Hôm đó có chuyện gì?" initial={photo.note} multiline onDirty={onDirty} onCancel={stop} onSave={setNote} />
          : <p className="story">{photo.note ? <>{photo.note} <button className="link small" onClick={() => setEditing({ what: "note" })}>Sửa</button></> : <button className="link" onClick={() => setEditing({ what: "note" })}>Hôm đó có chuyện gì?</button>}</p>}
        {comments.map((c) => editing?.what === "comment" && editing.id === c.id
          ? <TextForm key={c.id} label="Lời bình" initial={c.text} author={c.author} authors={authors} multiline required onDirty={onDirty} onCancel={stop} onSave={(text, author) => editComment(c, text, author)} />
          : <div key={c.id} className="comment"><b>{c.author}</b>{c.text}<span><button className="link small" onClick={() => setEditing({ what: "comment", id: c.id })}>Sửa</button> <button className="link small" disabled={busy} onClick={() => removeComment(c)}>Xóa</button></span></div>)}
        {editing?.what === "new-comment" && <TextForm label="Lời bình" authors={authors} multiline required onDirty={onDirty} onCancel={stop} onSave={addComment} />}
        <div className="actions">
          <button className="link" onClick={() => setEditing({ what: "new-comment" })}>Thêm lời bình</button>
          {!photo.location && <button className="link" disabled={busy} onClick={() => setPlacing(true)}>Thêm vị trí</button>}
          <button className="link" onClick={download}>Tải ảnh</button>
          <button className="link danger" disabled={busy} onClick={removePhoto}>Xóa hình</button>
        </div>
      </div>
      {placing && <LocationDialog current={photo.location} count={1} onClose={() => setPlacing(false)} onPick={setLocation} />}
    </>
  );
}
