import { type DateKey, daysBetween, isDateKey } from "./dates.ts";
import { t } from "./lang.ts";
import { PEOPLE, type Person } from "./profile.ts";

/** Something one of the two has to do. Day and time are those of the place where that person is. */
export interface Plan {
  id: string;
  person: Person["id"];
  date: DateKey;
  time?: string; // "09:30"; missing when it is any time that day
  zone?: string; // time zone of the person, e.g. "Asia/Ho_Chi_Minh"; missing when not known yet
  text: string;
  done?: boolean;
  createdAt: string;
}

/** What changed in the plans of a year: the version editing started from, and the edited version. */
export interface PlansEdit { base: Plan[]; mine: Plan[] }

export const isPlan = (p: Partial<Plan> | null): p is Plan =>
  !!p && typeof p.id === "string" && typeof p.text === "string" && isDateKey(String(p.date)) && PEOPLE.some((x) => x.id === p.person)
  && (p.time === undefined || /^([01]\d|2[0-3]):[0-5]\d$/.test(p.time));

/** Whatever has no time comes first. */
export const sortPlans = (plans: Plan[]) => plans.toSorted((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "") || a.createdAt.localeCompare(b.createdAt));

export const hereZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * Where a person is: this computer's zone for whoever uses it, otherwise that of their latest plan.
 * Châu lives in Vietnam. Where Trung is only becomes known on her side once he has written a plan.
 */
export function zoneOf(person: Person["id"], me: Person["id"] | undefined, plans: Plan[]): string | undefined {
  if (person === me) return hereZone();
  const last = plans.filter((p) => p.person === person && p.zone).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1);
  return last?.zone ?? (person === "chau" ? "Asia/Ho_Chi_Minh" : undefined);
}

/** What a clock in that zone shows, as "2026-12-30T09:30". */
const clockIn = (at: number, zone: string) =>
  new Date(at).toLocaleString("sv-SE", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(" ", "T");
const asUtc = (clock: string) => Date.parse(`${clock}:00Z`);

/** The same moment on a clock elsewhere, or null when it cannot be told or is no different. */
export function elsewhere(plan: Plan, zone: string | undefined): { time: string; days: number } | null {
  if (!plan.time || !plan.zone || !zone) return null;
  try {
    const wanted = asUtc(`${plan.date}T${plan.time}`);
    let at = wanted;
    for (let i = 0; i < 2; i++) at += wanted - asUtc(clockIn(at, plan.zone)); // twice, for the days when the clocks change
    const there = clockIn(at, zone), days = daysBetween(plan.date, there.slice(0, 10)), time = there.slice(11);
    return time === plan.time && !days ? null : { time, days };
  } catch {
    return null; // a zone this browser does not know
  }
}
export const dayShift = (days: number) => (days < 0 ? t(" the day before", " hôm trước") : days > 0 ? t(" the day after", " hôm sau") : "");
