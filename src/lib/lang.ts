export type Lang = "en" | "vi";
const KEY = "memories.language";

function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
/** Fixed for as long as the page is open: changing it loads the page again. */
export const lang: Lang = stored() === "vi" ? "vi" : "en";

/** Every text of the app is written in both languages, right where it is used. */
export const t = (en: string, vi: string) => (lang === "vi" ? vi : en);

/** What the calendar is called. */
export const APP_NAME = t("Trung & Châu's memories", "Kỷ niệm của Trung và Châu");

export function changeLang(to: Lang) {
  if (to === lang) return;
  localStorage.setItem(KEY, to);
  location.reload();
}

const count = (n: number, one: string, vi: string) => t(`${n} ${one}${n === 1 ? "" : "s"}`, `${n} ${vi}`);
export const photoCount = (n: number) => count(n, "photo", "hình");
export const dayCount = (n: number) => count(n, "day", "ngày");
