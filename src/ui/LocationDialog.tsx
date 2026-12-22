import { useState } from "react";
import { formatCoordinates, parseCoordinates, placeLabel, plain, searchPlaces } from "../lib/places.ts";
import type { PhotoLocation } from "../storage/types.ts";
import { Dialog } from "./bits.tsx";

const recent: PhotoLocation[] = []; // places used since the page was opened

interface Props { current?: PhotoLocation; count: number; onPick: (location: PhotoLocation | undefined) => void; onClose: () => void }

export function LocationDialog({ current, count, onPick, onClose }: Props) {
  const [text, setText] = useState("");
  const coordinates = parseCoordinates(text), typed = text.trim(), isLink = /^https?:/i.test(typed);
  const options: { location: PhotoLocation; detail: string }[] = [];
  if (coordinates) options.push({ location: { ...coordinates, source: "manual" }, detail: `Tọa độ ${formatCoordinates(coordinates.lat, coordinates.lng)}` });
  else if (!typed) for (const location of recent.slice(0, 5)) options.push({ location, detail: "" });
  else {
    const found = searchPlaces(typed);
    for (const { name, country, lat, lng } of found) options.push({ location: { placeName: name, lat, lng, source: "manual" }, detail: country });
    if (!isLink && !found.some((p) => plain(p.name) === plain(typed))) options.push({ location: { placeName: typed, source: "manual" }, detail: "Dùng tên này, không có tọa độ" });
  }
  const pick = (location: PhotoLocation) => {
    const label = placeLabel(location), old = recent.findIndex((r) => placeLabel(r) === label);
    if (old >= 0) recent.splice(old, 1);
    recent.unshift(location);
    onPick({ ...location });
  };
  return (
    <Dialog className="dialog location" label="Chọn vị trí" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (typed && options[0]) pick(options[0].location); }}>
        <h2>{count > 1 ? `Vị trí của ${count} hình` : "Hình này chụp ở đâu?"}</h2>
        <input className="field" value={text} onChange={(e) => setText(e.target.value)} aria-label="Tìm nơi chụp" placeholder="Gõ tên nơi chụp, ví dụ Đà Lạt" autoComplete="off" autoFocus />
        <div className="places">
          {!typed && recent.length > 0 && <p className="muted">Nơi vừa dùng</p>}
          {options.map((o, i) => <button type="button" key={i} onClick={() => pick(o.location)}><b>{placeLabel(o.location)}</b><span>{o.detail}</span></button>)}
          {isLink && !coordinates && <p className="muted">Không đọc được tọa độ trong đường dẫn này.</p>}
        </div>
        <p className="muted small">Muốn đúng từng điểm: trong Google Maps, bấm chuột phải vào nơi đó, bấm dòng tọa độ để chép, rồi dán vào đây.</p>
        <div className="dialog-end">
          {current && <button type="button" className="link first" onClick={() => onPick(undefined)}>Xóa vị trí</button>}
          <button type="button" className="button outline" onClick={onClose}>Hủy</button>
        </div>
      </form>
    </Dialog>
  );
}
