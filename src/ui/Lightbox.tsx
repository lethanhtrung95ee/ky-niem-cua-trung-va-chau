import { type Library, useImage } from "../library.ts";
import { type DateKey, formatDate } from "../lib/dates.ts";
import { placeLabel } from "../lib/places.ts";
import type { Photo } from "../storage/types.ts";
import { Dialog } from "./bits.tsx";

interface Props { library: Library; date: DateKey; title: string; photos: Photo[]; index: number; onMove: (n: number) => void; onClose: () => void }

export function Lightbox({ library, date, title, photos, index, onMove, onClose }: Props) {
  const photo = photos[index];
  const thumb = useImage(library, date, photo, "thumb");
  const large = useImage(library, date, photo, "preview");
  return (
    <Dialog className="lightbox" label="Xem hình" onClose={onClose}>
      {(large ?? thumb) && <img src={large ?? thumb} alt={photo.note ?? title} />}
      <button className="close" onClick={onClose}>Đóng</button>
      {photos.length > 1 && <><button className="nav previous" onClick={() => onMove(-1)}>Trước</button><button className="nav next" onClick={() => onMove(1)}>Sau</button></>}
      <div className="caption"><h2>{title || formatDate(date)}</h2><p>Hình {index + 1} trên {photos.length}{photo.location && ` · ${placeLabel(photo.location)}`}</p></div>
    </Dialog>
  );
}
