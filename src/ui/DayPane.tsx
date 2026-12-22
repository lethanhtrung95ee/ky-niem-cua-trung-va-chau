import { type DateKey, dayOf, formatDate, monthOf, weekday } from "../lib/dates.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { placeLabel } from "../lib/places.ts";
import { type Library, useImage } from "../library.ts";
import type { Day, Photo } from "../storage/types.ts";
import { background } from "./bits.tsx";

function StripPhoto({ library, date, photo, on, index, onPick }: { library: Library; date: DateKey; photo: Photo; on: boolean; index: number; onPick: () => void }) {
  return <button className={on ? "on" : ""} aria-label={`Hình ${index + 1}`} aria-pressed={on} style={background(useImage(library, date, photo, "thumb"))} onClick={onPick} />;
}

interface Props { library: Library; date: DateKey; day: Day | null | undefined; index: number; onPick: (i: number) => void; onZoom: () => void; onAdd: () => void; onClose: () => void }

export function DayPane({ library, date, day, index, onPick, onZoom, onAdd, onClose }: Props) {
  const photos = day?.photos ?? [], photo = photos[index];
  const thumb = useImage(library, date, photo, "thumb"), large = useImage(library, date, photo, "preview");
  const holidays = holidaysOn(date).map((h) => h.name).join(" · ");
  const comments = day?.comments.filter((c) => c.photoId === photo?.id) ?? [];
  return (
    <div className="card day-card">
      <button className="close" onClick={onClose}>Đóng</button>
      {photo && <button className="day-photo" aria-label="Xem toàn màn hình" style={background(large ?? thumb)} onClick={onZoom} />}
      {photos.length > 1 && <div className="strip">{photos.map((p, i) => <StripPhoto key={p.id} library={library} date={date} photo={p} index={i} on={i === index} onPick={() => onPick(i)} />)}</div>}
      <div className={`caption ${photo ? "" : "no-photo"}`}>
        <h2>{day?.title || holidays || `${weekday(date)}, ${dayOf(date)}/${monthOf(date)}`}</h2>
        <p>{weekday(date)}, {formatDate(date)}{day?.title && holidays && ` · ${holidays}`}</p>
      </div>
      <div className="details">
        {day === undefined && <p className="muted">Đang tải…</p>}
        {day === null && <p className="story">Chưa có hình nào trong ngày này.</p>}
        {photo && <>
          <p className="muted">{photo.takenAt?.slice(11, 16) ?? "Không rõ giờ chụp"}{photo.location && ` · ${placeLabel(photo.location)}`}</p>
          {photo.note && <p className="story">{photo.note}</p>}
          {comments.map((c) => <div key={c.id} className="comment"><b>{c.author}</b>{c.text}</div>)}
        </>}
        {day !== undefined && <button className={photo ? "link" : "button primary"} onClick={onAdd}>Thêm hình vào {dayOf(date)}/{monthOf(date)}</button>}
      </div>
    </div>
  );
}
