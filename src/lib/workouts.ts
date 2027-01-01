import { addDays, type DateKey, isDateKey } from "./dates.ts";
import { t } from "./lang.ts";
import { type Cell, readSheets, type Row } from "./xlsx.ts";

// What MacroFactor exports about training. Weights are kept in kg, as in the files.

export interface WorkoutSet { type: string; weight?: number; reps?: number; rir?: number; seconds?: number; meters?: number }
export interface Exercise { name: string; base?: number; sets: WorkoutSet[] }
export interface Workout { date: DateKey; name: string; program: string; seconds: number; exercises: Exercise[] }
export interface TrainingLog {
  workouts: Workout[]; // the earliest first
  muscles: Map<DateKey, Map<string, number>>; // sets a day for each muscle, as MacroFactor counts them
  exportedAt: string; // from the name of the newest file that could be used
}
export interface ExportedFile { name: string; bytes: Uint8Array }

const LOG = "Workout Log", MUSCLES = "Muscle Groups - Sets";

/** Dates come as text in some sheets and as days since 1899-12-30 in others. */
export function dateOf(cell: Cell): DateKey | undefined {
  if (typeof cell === "number") return addDays("1899-12-30", Math.floor(cell));
  const text = cell?.slice(0, 10) ?? "";
  return isDateKey(text) ? text : undefined;
}
const number = (cell: Cell) => {
  const n = typeof cell === "string" ? Number(cell) : cell;
  return n !== undefined && Number.isFinite(n) ? n : undefined;
};

/** The newest file decides about every day between the first and the last day it lists; older files fill in the rest. */
function merge(sheets: Row[][]): Map<DateKey, Row[]> {
  const out = new Map<DateKey, Row[]>(), covered: [DateKey, DateKey][] = [];
  for (const rows of sheets) {
    const days = new Map<DateKey, Row[]>();
    for (const row of rows) {
      const date = dateOf(row.Date);
      if (date) days.set(date, [...(days.get(date) ?? []), row]);
    }
    if (!days.size) continue;
    for (const [date, list] of days) if (!covered.some(([from, to]) => date >= from && date <= to)) out.set(date, list);
    const dates = [...days.keys()].sort();
    covered.push([dates[0], dates.at(-1)!]);
  }
  return out;
}

const NAMED = /^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d\.xlsx$/;
/** Puts all exports together. Files that are empty, broken or without a workout log are left out. */
export function readExports(files: ExportedFile[]): TrainingLog {
  const order = (f: ExportedFile) => (NAMED.test(f.name) ? f.name : ""); // a file with another name counts as the oldest
  const usable = files.toSorted((a, b) => order(b).localeCompare(order(a))).flatMap(({ name, bytes }) => {
    try {
      const sheets = bytes.length ? readSheets(bytes, [LOG, MUSCLES]) : undefined, log = sheets?.get(LOG);
      return log ? [{ name, log, muscles: sheets!.get(MUSCLES) ?? [] }] : [];
    } catch {
      return [];
    }
  });
  const workouts = [...merge(usable.map((f) => f.log))].flatMap(([date, rows]) => workoutsOf(date, rows)).sort((a, b) => a.date.localeCompare(b.date));
  const muscles = new Map([...merge(usable.map((f) => f.muscles))].map(([date, rows]) => {
    const sets = new Map<string, number>();
    for (const row of rows) for (const title in row) {
      const muscle = / \(sets\)$/.test(title) ? title.slice(0, -7) : "", n = number(row[title]);
      if (muscle && n) sets.set(muscle, (sets.get(muscle) ?? 0) + n);
    }
    return [date, sets];
  }));
  return { workouts, muscles, exportedAt: usable[0]?.name.replace(/\.xlsx$/, "") ?? "" };
}

function workoutsOf(date: DateKey, rows: Row[]): Workout[] {
  const out = new Map<string, Workout>();
  for (const row of rows) {
    const full = String(row.Workout ?? ""), exercise = String(row.Exercise ?? ""), key = `${full}/${row["Workout Duration"]}`;
    if (!exercise) continue;
    const named = /^(.*) \(([^()]+)\)$/.exec(full); // "program (workout)"
    let workout = out.get(key);
    if (!workout) out.set(key, workout = { date, name: named?.[2] ?? (full || t("Workout", "Buổi tập")), program: named?.[1] ?? "", seconds: number(row["Workout Duration"]) ?? 0, exercises: [] });
    let entry = workout.exercises.find((e) => e.name === exercise);
    if (!entry) workout.exercises.push(entry = { name: exercise, base: number(row["Exercise Base Weight (kg)"]), sets: [] });
    const km = number(row["Distance long (km)"]);
    entry.sets.push({
      type: String(row["Set Type"] ?? ""), weight: number(row["Weight (kg)"]), reps: number(row.Reps), rir: number(row.RIR),
      seconds: number(row.Duration), meters: number(row["Distance short (m)"]) ?? (km === undefined ? undefined : km * 1000),
    });
  }
  return [...out.values()];
}

// --- Bars ---

export type Bar = "straight" | "trap" | "smith" | "ez";
export type BarWeights = Record<Bar, number>;
export const KG_PER_LB = 0.45359237;
/** The file leaves the bar out. These are the usual weights; each can be changed on the page. */
export const USUAL_BARS: BarWeights = { straight: 45 * KG_PER_LB, trap: 45 * KG_PER_LB, smith: 20 * KG_PER_LB, ez: 0 };

export function barOf(name: string): Bar | undefined {
  if (/\bsmith\b/i.test(name)) return "smith";
  if (/dumbbell|kettlebell|machine|cable|landmine|t-bar|band/i.test(name)) return undefined;
  if (/\b(trap|hex) bar\b/i.test(name)) return "trap";
  if (/\bez[- ]?bar\b/i.test(name)) return "ez";
  return /barbell|\b(front|back|overhead|zercher) squat|pendlay/i.test(name) ? "straight" : undefined;
}
/** What is lifted besides the weight that was written down: what the file says, or else the bar. */
export const baseOf = (e: Pick<Exercise, "name" | "base">, bars: BarWeights) => {
  const bar = barOf(e.name);
  return e.base ?? (bar ? bars[bar] : 0);
};
/** All that is lifted in a set, or undefined when only the body is. */
export const loadOf = (e: Exercise, set: WorkoutSet, bars: BarWeights) => (set.weight === undefined ? undefined : set.weight + baseOf(e, bars));

// --- Sums ---

export const isWarmUp = (set: WorkoutSet) => /warm/i.test(set.type);
export const setsOf = (w: Workout) => w.exercises.reduce((n, e) => n + e.sets.filter((s) => !isWarmUp(s)).length, 0);
export const volumeOf = (w: Workout, bars: BarWeights) =>
  w.exercises.reduce((sum, e) => sum + e.sets.reduce((n, s) => n + (isWarmUp(s) ? 0 : (loadOf(e, s, bars) ?? 0) * (s.reps ?? 0)), 0), 0);

export interface Best { load?: number; reps: number }
/** The heaviest set, and among equally heavy ones that with the most repetitions. */
export const bestOf = (e: Exercise, bars: BarWeights): Best =>
  e.sets.filter((s) => !isWarmUp(s)).map((s) => ({ load: loadOf(e, s, bars), reps: s.reps ?? 0 }))
    .reduce<Best>((a, b) => ((b.load ?? 0) - (a.load ?? 0) || b.reps - a.reps) > 0 ? b : a, { reps: 0 });

export const historyOf = (log: TrainingLog, name: string) =>
  log.workouts.flatMap((w) => w.exercises.filter((e) => e.name === name).map((exercise) => ({ date: w.date, workout: w.name, exercise })));

/** The Monday of the week of a day. */
export const weekOf = (date: DateKey): DateKey => addDays(date, -((new Date(date).getUTCDay() + 6) % 7));
export const daysOfWeek = (monday: DateKey) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

const MUSCLE_NAMES: Record<string, string> = {
  Chest: "Ngực", Quads: "Đùi trước", "Upper Back": "Lưng trên", Glutes: "Mông", Lats: "Xô", Hamstrings: "Đùi sau", Biceps: "Tay trước", Triceps: "Tay sau",
  "Front Delts": "Vai trước", "Side Delts": "Vai giữa", "Rear Delts": "Vai sau", "Lower Back": "Lưng dưới", Abs: "Bụng", Calves: "Bắp chân", "Upper Traps": "Cầu vai",
  Forearms: "Cẳng tay", Obliques: "Liên sườn", Abductors: "Đùi ngoài", Adductors: "Đùi trong", Neck: "Cổ", Tibialis: "Ống chân", Serratus: "Cơ răng cưa",
};
export const muscleName = (name: string) => t(name, MUSCLE_NAMES[name] ?? name);

export type Kind = "push" | "pull" | "legs" | "other";
export const kindOf = (name: string): Kind => (/push/i.test(name) ? "push" : /pull/i.test(name) ? "pull" : /leg|lower/i.test(name) ? "legs" : "other");
