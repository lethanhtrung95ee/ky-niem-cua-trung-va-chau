import { addDays, type DateKey, daysBetween, isDateKey } from "./dates.ts";
import { t } from "./lang.ts";
import { PEOPLE, type Person } from "./profile.ts";

/** Something one of the two has to do. Day and time are what a clock in `zone` shows. */
export interface Plan {
  id: string;
  person: Person["id"];
  date: DateKey;
  time?: string; // "09:30"; missing when it is any time that day
  end?: string; // the next day when it is not after `time`; missing when not said
  zone?: string; // e.g. "Asia/Ho_Chi_Minh"; missing in some older plans
  text: string;
  createdAt: string;
}

/** What changed in the plans of a year: the version editing started from, and the edited version. */
export interface PlansEdit { base: Plan[]; mine: Plan[] }

export const isPlan = (p: Partial<Plan> | null): p is Plan =>
  !!p && typeof p.id === "string" && typeof p.text === "string" && isDateKey(String(p.date)) && PEOPLE.some((x) => x.id === p.person)
  && [p.time, p.end].every((x) => x === undefined || /^([01]\d|2[0-3]):[0-5]\d$/.test(x));

/** Whatever has no time comes first. */
export const sortPlans = <T extends Plan>(plans: T[]): T[] => plans.toSorted((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "") || a.createdAt.localeCompare(b.createdAt));

export const hereZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const clocks = new Map<string, Intl.DateTimeFormat>(); // making one is slow
/** What a clock in that zone shows, as "2026-12-30T09:30". Daylight saving time is part of the zone. */
const clockIn = (at: number, zone: string) => {
  let clock = clocks.get(zone);
  if (!clock) clocks.set(zone, (clock = new Intl.DateTimeFormat("sv-SE", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })));
  return clock.format(at).replace(" ", "T");
};
const asUtc = (clock: string) => Date.parse(`${clock}:00Z`);
/** The moment a clock in that zone shows this. */
function momentOf(clock: string, zone: string): number {
  const wanted = asUtc(clock);
  let at = wanted;
  for (let i = 0; i < 2; i++) at += wanted - asUtc(clockIn(at, zone)); // twice, for the days when the clocks change
  return at;
}

/** A plan with its day and time as another clock shows them. */
export interface Shown extends Plan {
  source: Plan; // as it is stored
  overnight: boolean; // ends the next day
}

/** The plan on a clock in `zone`. A whole day in the US is mostly the next day in Vietnam, and the other way round the day before, so those move by a day. `home` is where an older plan without a zone was meant. */
export function shownIn(plan: Plan, zone: string, home: string): Shown {
  const { date, time, end, zone: own = home } = plan, overnight = !!time && !!end && end <= time;
  const same = { ...plan, source: plan, overnight };
  if (own === zone) return same;
  try {
    if (!time) {
      const noon = `${date}T12:00`, ahead = asUtc(clockIn(momentOf(noon, own), zone)) - asUtc(noon);
      return { ...same, zone, date: addDays(date, Math.abs(ahead) > 6 * 36e5 ? Math.sign(ahead) : 0) };
    }
    const from = clockIn(momentOf(`${date}T${time}`, own), zone), to = end && clockIn(momentOf(`${addDays(date, overnight ? 1 : 0)}T${end}`, own), zone);
    return { ...same, zone, date: from.slice(0, 10), time: from.slice(11), ...(to && { end: to.slice(11) }), overnight: !!to && to.slice(0, 10) > from.slice(0, 10) };
  } catch {
    return same; // a zone this browser does not know
  }
}
/** What takes place on a day, the end of last night included. */
export const plansOn = (plans: Shown[], date: DateKey) => plans.filter((p) => p.date === date || fromLastNight(p, date));
export const fromLastNight = (p: Shown, date: DateKey) => p.overnight && p.end !== "00:00" && addDays(p.date, 1) === date;

/** The same moment on a clock elsewhere, or null when there is no time to tell or it is no different. */
export function elsewhere(plan: Plan, zone: string): { time: string; days: number } | null {
  if (!plan.time || !plan.zone) return null;
  const there = shownIn(plan, zone, plan.zone), days = daysBetween(plan.date, there.date);
  return there.time === plan.time && !days ? null : { time: there.time!, days };
}
export const dayShift = (days: number) => (days < 0 ? t(" the day before", " hôm trước") : days > 0 ? t(" the day after", " hôm sau") : "");

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
/** The date and time it is now in a zone. */
export function nowIn(zone: string, at = Date.now()): { date: DateKey; time: string } {
  const clock = clockIn(at, zone);
  return { date: clock.slice(0, 10), time: clock.slice(11) };
}

/** A plan as a block of the day: minutes from midnight, and which of `lanes` side by side it stands in. */
export interface Block { plan: Shown; from: number; to: number; lane: number; lanes: number }

/** Places the plans of a day that have a time. Those that overlap share the width; one without an end takes an hour. */
export function blocksOf(plans: Shown[], date: DateKey): Block[] {
  const out: Block[] = [];
  let group: Block[] = [], until = 0;
  const close = () => {
    const lanes = Math.max(0, ...group.map((b) => b.lane)) + 1;
    group.forEach((b) => { b.lanes = lanes; });
    out.push(...group);
    group = [];
  };
  for (const plan of sortPlans(plans)) { // one from last night comes first, its date being earlier
    if (!plan.time) continue;
    const late = fromLastNight(plan, date), from = late ? 0 : minutesOf(plan.time), end = plan.overnight && !late ? 1440 : plan.end ? minutesOf(plan.end) : from + 60, to = Math.min(1440, Math.max(end, from + 30));
    if (from >= until) close();
    let lane = 0;
    while (group.some((b) => b.lane === lane && b.to > from)) lane++;
    group.push({ plan, from, to, lane, lanes: 1 });
    until = Math.max(until, to);
  }
  close();
  return out;
}

/** Where a plan is dropped: whose it is, and its minutes from midnight. Without `from` it takes the whole day. */
export interface Spot { person: Person["id"]; from?: number; to?: number } // past 1440 is the next day
const timeAt = (minutes: number) => {
  const m = minutes % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
/** The plan at its new place, on the clock in `zone`. */
export function movedTo({ source: _source, overnight: _overnight, time: _time, end: _end, ...plan }: Shown, { person, from, to }: Spot, zone: string): Plan {
  return { ...plan, person, zone, ...(from !== undefined && { time: timeAt(from) }), ...(from !== undefined && to !== undefined && { end: timeAt(to) }) };
}
