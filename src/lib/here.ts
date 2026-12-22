import type { PhotoLocation } from "../storage/types.ts";
import { t } from "./lang.ts";
import { loadCities, nearestPlace } from "./places.ts";

/** The browser's own time limit does not always end the wait, so there is one here as well. */
async function position(): Promise<GeolocationPosition> {
  const state = await navigator.permissions?.query({ name: "geolocation" }).then((p) => p.state, () => "prompt");
  if (state === "denied") throw { code: 1 };
  return new Promise((resolve, reject) => {
    setTimeout(() => reject({ code: 3 }), state === "granted" ? 6000 : 30_000); // longer while the question is still open
    navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 6000, maximumAge: 6 * 3_600_000 });
  });
}

let asked: Promise<PhotoLocation> | undefined;
/** The town this computer is in. The browser asks for permission the first time. Only the town is kept, not the exact spot. */
export function currentPlace(): Promise<PhotoLocation> {
  asked ??= Promise.all([position(), loadCities()]).then(([{ coords }]) => ({ ...nearestPlace(coords.latitude, coords.longitude), source: "manual" as const }));
  asked.catch(() => { asked = undefined; }); // may be asked for again
  return asked;
}

export const whyNoPlace = (error: unknown) =>
  (error as { code?: number })?.code === 1
    ? t("The browser is blocking your location. Allow it from the icon at the start of the address bar, or enter the place yourself.", "Trình duyệt đang chặn vị trí. Bấm biểu tượng ở đầu thanh địa chỉ để cho phép, hoặc tự nhập nơi chụp.")
    : t("This computer does not tell where it is. On Windows, turn on Settings > Privacy & security > Location, or enter the place yourself.", "Máy này không báo vị trí. Trên Windows, bật Settings > Privacy & security > Location, hoặc tự nhập nơi chụp.");
