import { useEffect, useState } from "react";
import { currentPlace, whyNoPlace } from "../lib/here.ts";
import { cityInAddress, formatCoordinates, fullName, parseCoordinates, placeLabel, plain, searchPlaces, whereabouts } from "../lib/places.ts";
import type { PhotoLocation } from "../storage/types.ts";
import { Dialog, Icon } from "./bits.tsx";
import { useCities } from "./useCities.ts";
import { type Library, useLibrary } from "../library.ts";
import { t } from "../lib/lang.ts";

interface Props { library: Library; current?: PhotoLocation; count: number; onPick: (location: PhotoLocation | undefined) => void; onClose: () => void }

export function LocationDialog({ library, current, count, onPick, onClose }: Props) {
  const [text, setText] = useState("");
  useCities(true);
  useLibrary(library);
  useEffect(() => library.loadPlaces(), [library]);
  const recent = library.places;
  const [finding, setFinding] = useState(false);
  const [problem, setProblem] = useState("");
  const coordinates = parseCoordinates(text), typed = text.trim(), isLink = /^https?:/i.test(typed);
  const options: { location: PhotoLocation; detail: string }[] = [];
  if (coordinates) options.push({ location: { ...coordinates, source: "manual" }, detail: `${t("Coordinates", "Tọa độ")} ${formatCoordinates(coordinates.lat, coordinates.lng)}` });
  else if (!typed) for (const location of recent.slice(0, 6)) options.push({ location, detail: "" });
  else {
    const found = searchPlaces(typed);
    for (const p of found) options.push({ location: { placeName: fullName(p), lat: p.lat, lng: p.lng, source: "manual" }, detail: whereabouts(p) });
    const city = found.length ? undefined : cityInAddress(typed);
    if (city) options.push({ location: { placeName: typed, lat: city.lat, lng: city.lng, source: "manual" }, detail: `${t("Address in", "Địa chỉ ở")} ${fullName(city)}` });
    else if (!isLink && !found.some((p) => plain(p.name) === plain(typed))) options.push({ location: { placeName: typed, source: "manual" }, detail: t("Use exactly this", "Dùng đúng chữ này") });
  }
  const pick = (location: PhotoLocation) => {
    library.rememberPlace(location);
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
    <Dialog className="dialog location" label={t("Choose a place", "Chọn vị trí")} onClose={onClose}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); if (typed && options[0]) pick(options[0].location); }}>
        <h2>{count > 1 ? t(`Where were these ${count} photos taken?`, `Vị trí của ${count} hình`) : t("Where was this photo taken?", "Hình này chụp ở đâu?")}</h2>
        <input className="field" value={text} onChange={(e) => setText(e.target.value)} aria-label={t("Search for a place", "Tìm nơi chụp")} placeholder={t("City, place or address", "Thành phố, địa điểm hoặc địa chỉ")} autoComplete="off" autoFocus />
        <div className="places">
          {!typed && <button type="button" disabled={finding} onClick={pickHere}><Icon name="target" /><b>{finding ? t("Finding you…", "Đang xác định vị trí…") : t("Where I am now", "Vị trí hiện tại của tôi")}</b></button>}
          {problem && <p className="error" role="alert">{problem}</p>}
          {!typed && !recent.length && <p className="muted">{t("Works all over the world: Houston TX, Đà Lạt, Tokyo, or 123 Main St, Houston, TX.", "Tìm được ở Việt Nam, Mỹ và khắp thế giới. Ví dụ: Đà Lạt, Houston TX, Tokyo, hoặc 123 Main St, Houston, TX.")}</p>}
          {!typed && recent.length > 0 && <p className="muted">{t("Used before", "Nơi vừa dùng")}</p>}
          {options.map((o, i) => <button type="button" key={i} onClick={() => pick(o.location)}><Icon name="pin" /><b>{placeLabel(o.location)}</b><span>{o.detail}</span></button>)}
          {isLink && !coordinates && <p className="muted">{t("There are no coordinates in this link.", "Không đọc được tọa độ trong đường dẫn này.")}</p>}
        </div>
        <p className="muted small">{t("For an exact spot: right-click it in Google Maps, click the coordinates to copy them, and paste them here.", "Muốn ghim đúng một điểm: trong Google Maps, bấm chuột phải vào nơi đó, bấm dòng tọa độ để chép, rồi dán vào đây.")}</p>
        <div className="dialog-end">
          {current && <button type="button" className="link first" onClick={() => onPick(undefined)}>{t("Remove the place", "Xóa vị trí")}</button>}
          <button type="button" className="button outline" onClick={onClose}>{t("Cancel", "Hủy")}</button>
        </div>
      </form>
    </Dialog>
  );
}
