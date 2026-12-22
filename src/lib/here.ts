import type { PhotoLocation } from "../storage/types.ts";
import { loadCities, nearestPlace } from "./places.ts";

let asked: Promise<PhotoLocation> | undefined;

/** The town this computer is in. The browser asks for permission the first time. Only the town is kept, not the exact spot. */
export function currentPlace(): Promise<PhotoLocation> {
  asked ??= Promise.all([
    new Promise<GeolocationPosition>((resolve, reject) =>
      navigator.geolocation ? navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 15_000, maximumAge: 600_000 }) : reject(new Error("no geolocation"))),
    loadCities(),
  ]).then(([{ coords }]) => {
    const place = nearestPlace(coords.latitude, coords.longitude);
    return { ...place, source: "manual" as const };
  });
  asked.catch(() => { asked = undefined; }); // may be asked for again
  return asked;
}

export const whyNoPlace = (error: unknown) =>
  (error as GeolocationPositionError)?.code === 1
    ? "Trình duyệt đang chặn vị trí. Bấm biểu tượng ở đầu thanh địa chỉ để cho phép, rồi thử lại."
    : "Không xác định được vị trí hiện tại. Bạn gõ tên nơi chụp nhé.";
