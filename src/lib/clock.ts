import { useSyncExternalStore } from "react";
import { t } from "./lang.ts";
import { hereZone, type Plan } from "./plans.ts";

/** The two clocks the calendar can go by. */
export const CLOCKS = [{ id: "us", short: "US", name: t("US time", "Giờ Mỹ") }, { id: "vn", short: "VN", name: t("Vietnam time", "Giờ Việt Nam") }] as const;
export type ClockId = (typeof CLOCKS)[number]["id"];
export const clockOf = (id: ClockId) => CLOCKS.find((c) => c.id === id)!;

export const VIETNAM = "Asia/Ho_Chi_Minh";
const isUs = (zone: string) => /^(US\/.+|Pacific\/Honolulu|America\/(New_York|Detroit|Chicago|Menominee|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Indianapolis|Fort_Wayne|Louisville|(Indiana|Kentucky|North_Dakota)\/.+))$/.test(zone);

/** The US has several time zones: this computer's when it is there, otherwise the one of the latest plan written there. */
export function usZone(plans: Plan[], here = hereZone()): string {
  if (isUs(here)) return here;
  return plans.filter((p) => p.zone && isUs(p.zone)).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1)?.zone ?? "America/New_York";
}

const KEY = "memories.clock";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
/** The clock chosen in this browser; until then the one of the country it is in. */
export const useClock = () => useSyncExternalStore(subscribe, (): ClockId => {
  const kept = localStorage.getItem(KEY);
  return kept === "us" || kept === "vn" ? kept : isUs(hereZone()) ? "us" : "vn";
});
export function chooseClock(id: ClockId) {
  localStorage.setItem(KEY, id);
  listeners.forEach((tell) => tell());
}
