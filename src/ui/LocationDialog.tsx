import { useState } from "react";
import { currentPlace, whyNoPlace } from "../lib/here.ts";
import { cityInAddress, formatCoordinates, fullName, parseCoordinates, placeLabel, plain, searchPlaces, whereabouts } from "../lib/places.ts";
import type { PhotoLocation } from "../storage/types.ts";
import { Dialog, Icon } from "./bits.tsx";
import { useCities } from "./useCities.ts";

const recent: PhotoLocation[] = []; // places used since the page was opened

interface Props { current?: PhotoLocation; count: number; onPick: (location: PhotoLocation | undefined) => void; onClose: () => void }

export function LocationDialog({ current, count, onPick, onClose }: Props) {
  const [text, setText] = useState("");
  useCities(true);
  const [finding, setFinding] = useState(false);
  const [problem, setProblem] = useState("");
  const coordinates = parseCoordinates(text), typed = text.trim(), isLink = /^https?:/i.test(typed);
  const options: { location: PhotoLocation; detail: string }[] = [];
  if (coordinates) options.push({ location: { ...coordinates, source: "manual" }, detail: `Tọa độ ${formatCoordinates(coordinates.lat, coordinates.lng)}` });
  else if (!typed) for (const location of recent.slice(0, 5)) options.push({ location, detail: "" });
  else {
    const found = searchPlaces(typed);
    for (const p of found) options.push({ location: { placeName: fullName(p), lat: p.lat, lng: p.lng, source: "manual" }, detail: whereabouts(p) });
    const city = found.length ? undefined : cityInAddress(typed);
    if (city) options.push({ location: { placeName: typed, lat: city.lat, lng: city.lng, source: "manual" }, detail: `Địa chỉ ở ${fullName(city)}` });
    else if (!isLink && !found.some((p) => plain(p.name) === plain(typed))) options.push({ location: { placeName: typed, source: "manual" }, detail: "Dùng đúng chữ này" });
  }
  const pick = (location: PhotoLocation) => {
    const label = placeLabel(location), old = recent.findIndex((r) => placeLabel(r) === label);
    if (old >= 0) recent.splice(old, 1);
    recent.unshift(location);
    onPick({ ...location });
  };
  const pickHere = async () => {
    setFinding(true);
    setProblem("");
    try {
      pick(await currentPlace());
    } catch (e) {
      setProblem(whyNoPlace(e));
      setFinding(false);
    }
  };
  return (
    <Dialog className="dialog location" label="Chọn vị trí" onClose={onClose}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); if (typed && options[0]) pick(options[0].location); }}>
        <h2>{count > 1 ? `Vị trí của ${count} hình` : "Hình này chụp ở đâu?"}</h2>
        <input className="field" value={text} onChange={(e) => setText(e.target.value)} aria-label="Tìm nơi chụp" placeholder="Thành phố, địa điểm hoặc địa chỉ" autoComplete="off" autoFocus />
        <div className="places">
          {!typed && <button type="button" disabled={finding} onClick={pickHere}><Icon name="target" /><b>{finding ? "Đang xác định vị trí…" : "Vị trí hiện tại của tôi"}</b></button>}
          {problem && <p className="error" role="alert">{problem}</p>}
          {!typed && !recent.length && <p className="muted">Tìm được ở Việt Nam, Mỹ và khắp thế giới. Ví dụ: Đà Lạt, Houston TX, Tokyo, hoặc 123 Main St, Houston, TX.</p>}
          {!typed && recent.length > 0 && <p className="muted">Nơi vừa dùng</p>}
          {options.map((o, i) => <button type="button" key={i} onClick={() => pick(o.location)}><Icon name="pin" /><b>{placeLabel(o.location)}</b><span>{o.detail}</span></button>)}
          {isLink && !coordinates && <p className="muted">Không đọc được tọa độ trong đường dẫn này.</p>}
        </div>
        <p className="muted small">Muốn ghim đúng một điểm: trong Google Maps, bấm chuột phải vào nơi đó, bấm dòng tọa độ để chép, rồi dán vào đây.</p>
        <div className="dialog-end">
          {current && <button type="button" className="link first" onClick={() => onPick(undefined)}>Xóa vị trí</button>}
          <button type="button" className="button outline" onClick={onClose}>Hủy</button>
        </div>
      </form>
    </Dialog>
  );
}
