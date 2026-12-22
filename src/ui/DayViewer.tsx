import { useEffect, useRef, useState } from "react";
import { type DateKey, dayOf, formatDate, formatShort, isWeekend, monthOf, weekday, yearOf } from "../lib/dates.ts";
import { downloadBlob } from "../lib/download.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { toLunar } from "../lib/lunar.ts";
import { placeLabel } from "../lib/places.ts";
import { type Library, useImage } from "../library.ts";
import { toAppError } from "../storage/errors.ts";
import type { Comment, Day, PhotoLocation, PhotoRef } from "../storage/types.ts";
import { background, Dialog, HolidayName, Icon } from "./bits.tsx";
import { LocationDialog } from "./LocationDialog.tsx";
import { Composer, Messages } from "./Messages.tsx";
import { TextForm } from "./TextForm.tsx";
import { useCities } from "./useCities.ts";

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

/** Photos over the whole window, with what belongs to the photo on it, and beside it the page of its day. */
export function DayViewer({ library, items, index, day, onPick, onAdd, onClose, onDirty }: Props) {
  const { date, photo: shown } = items[index], next = items[index + 1];
  const photo = day?.photos.find((p) => p.id === shown.id);
  const thumb = useImage(library, date, shown, "thumb"), large = useImage(library, date, shown, "preview");
  useImage(library, next?.date, next?.photo, "preview"); // ready before it is asked for
  const add = `Thêm hình vào ${formatShort(date)}`;
  const [placing, setPlacing] = useState(false);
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
  const removePhoto = () => {
    const last = day!.photos.length === 1 && (day!.title || day!.note || day!.comments.length) ? " Đây là hình cuối cùng của ngày, nên những gì đã viết cho ngày này cũng bị xóa." : "";
    if (!confirm(`Xóa hình này?${last}\n\nHình bị xóa hẳn khỏi lịch và khỏi Git, không lấy lại được.`)) return;
    save("Delete photo", (d) => { d.photos = d.photos.filter((p) => p.id !== shown.id); }).catch(() => {});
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
      <div className="stage">
        <i className="blurred" style={background(thumb)} />
        <div className="picture">
          {(large ?? thumb) && <img className={large ? "" : "loading"} src={large ?? thumb} alt={day?.title || `Hình ${index + 1}`} />}
          {index > 0 && <button className="nav previous" aria-label="Hình trước" title="Hình trước" onClick={() => onPick(index - 1)}><Icon name="left" /></button>}
          {next && <button className="nav next" aria-label="Hình sau" title="Hình sau" onClick={() => onPick(index + 1)}><Icon name="right" /></button>}
        </div>
        <div className="stage-top">
          {(place || time) && <button className="chip" title="Đổi vị trí" disabled={busy} onClick={() => setPlacing(true)}>{place && <><Icon name="pin" /><span>{place}</span></>}{time && <time>{time}</time>}</button>}
          {photo && <div className="tools">
            {!place && <button aria-label="Thêm vị trí" title="Thêm vị trí" disabled={busy} onClick={() => setPlacing(true)}><Icon name="pin" /></button>}
            <button aria-label="Tải ảnh" title="Tải ảnh" onClick={download}><Icon name="download" /></button>
            <button aria-label="Xóa hình" title="Xóa hình" disabled={busy} onClick={removePhoto}><Icon name="trash" /></button>
          </div>}
        </div>
        <div className="strip">
          <div>{items.map((item, i) => <StripPhoto key={item.date + item.photo.id} library={library} item={item} label={`Hình ${i + 1}, ngày ${formatShort(item.date)}`} on={i === index} near={Math.abs(i - index) < 9} onPick={() => onPick(i)} />)}</div>
          <button className="strip-add" aria-label={add} title={add} onClick={onAdd}><Icon name="plus" /></button>
          {items.length > 1 && <span className="counter">{index + 1} / {items.length}</span>}
        </div>
      </div>
      <button className="close" aria-label="Đóng" title="Đóng" onClick={onClose}><Icon name="cross" /></button>
      <div className="viewer-side">
        {day
          ? <DayPage key={date} library={library} day={day} busy={busy} error={error} save={save} onDirty={onDirty} />
          : <div className="page"><div className="page-head"><Leaf date={date} /></div><p className="muted">{library.problem || library.missingYears.has(yearOf(date)) ? "Chưa mở được ngày này." : "Đang tải…"}</p></div>}
      </div>
      {placing && photo && <LocationDialog current={photo.location} count={1} onClose={() => setPlacing(false)} onPick={setLocation} />}
    </Dialog>
  );
}

type Save = (message: string, change: (copy: Day) => void) => Promise<void>;

/** The date as a leaf of a Vietnamese tear-off calendar, with the lunar date at its foot. */
function Leaf({ date }: { date: DateKey }) {
  const lunar = toLunar(yearOf(date), monthOf(date), dayOf(date));
  return (
    <div className={`leaf ${isWeekend(date) ? "weekend" : ""}`}>
      <span>Tháng {monthOf(date)}</span>
      <b>{dayOf(date)}</b>
      <strong>{weekday(date)}</strong>
      <small>{lunar.day}/{lunar.month}{lunar.leap && " nhuận"} âm lịch</small>
    </div>
  );
}

function DayPage({ library, day, busy, error, save, onDirty }: { library: Library; day: Day; busy: boolean; error: string; save: Save; onDirty: (dirty: boolean) => void }) {
  const holidays = holidaysOn(day.date);
  const [editing, setEditing] = useState<"title" | "note" | "">("");
  // Several boxes can hold unsaved text at once
  const unsaved = useRef(new Set<string>());
  const mark = (box: string, dirty: boolean) => {
    if (dirty) unsaved.current.add(box); else unsaved.current.delete(box);
    onDirty(unsaved.current.size > 0);
  };
  const removeMessage = (m: Comment) => {
    if (confirm(`Xóa lời nhắn của ${m.author}?`)) save("Delete comment", (d) => { d.comments = d.comments.filter((x) => x.id !== m.id); }).catch(() => {});
  };
  return (
    <>
      <div className="page">
        <div className="page-head">
          <Leaf date={day.date} />
          <div>
            {editing === "title"
              ? <TextForm className="title-form" label="Tên của ngày này" placeholder="Ví dụ: Sinh nhật mẹ" hint="Hiện trên ô lịch" initial={day.title} onDirty={(d) => mark("title", d)} onClose={() => setEditing("")} onSave={(title) => save("Edit title", (d) => { d.title = title; })} />
              : day.title
                ? <button className="day-title" title="Bấm để sửa tên của ngày" onClick={() => setEditing("title")}>{day.title}<Icon name="pencil" /></button>
                : <button className="ghost" onClick={() => setEditing("title")}><Icon name="plus" />Đặt tên cho ngày này</button>}
            {holidays.length > 0 && <p className="date-holidays">{holidays.map((h) => <HolidayName key={h.name} holiday={h} />)}</p>}
          </div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <section>
          <h3>Nhật ký</h3>
          {editing === "note"
            ? <TextForm className="paper" label="Nhật ký của ngày này" placeholder="Hôm đó đi đâu, với ai, có gì vui?" initial={day.note ?? ""} multiline onDirty={(d) => mark("note", d)} onClose={() => setEditing("")} onSave={(text) => save("Edit note", (d) => { if (text) d.note = text; else delete d.note; })} />
            : day.note
              ? <button className="paper" title="Bấm để viết tiếp" onClick={() => setEditing("note")}>{day.note}</button>
              : <button className="ghost" onClick={() => setEditing("note")}><Icon name="pencil" />Kể lại chuyện hôm đó</button>}
        </section>
        <section>
          <h3>Lời nhắn</h3>
          {day.comments.length === 0 && <p className="muted">Chưa có ai nhắn gì. Viết lời đầu tiên ở ô bên dưới.</p>}
          <Messages messages={day.comments} names={[...library.authors]} busy={busy} onDirty={mark} onDelete={removeMessage} onEdit={(m, text) => save("Edit comment", (d) => { d.comments.find((x) => x.id === m.id)!.text = text; })} />
        </section>
      </div>
      <Composer names={[...library.authors]} onDirty={(d) => mark("new", d)} onSend={(text, author) => save("Add comment", (d) => void d.comments.push({ id: crypto.randomUUID(), author, text, createdAt: new Date().toISOString() }))} />
    </>
  );
}
