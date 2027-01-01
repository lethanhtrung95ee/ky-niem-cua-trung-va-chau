import { addDays, type DateKey, daysBetween } from "./dates.ts";
import { type Choices, type Muscle, MUSCLES, muscleOf } from "./muscles.ts";
import { type BarWeights, type Exercise, isWarmUp, loadOf, type TrainingLog } from "./workouts.ts";

// --- Is it going up or down? ---

/** What the best set says about strength, so that 50 kg × 8 and 45 kg × 12 can be compared: the weight that could be lifted once (Epley),
 *  with the repetitions that were still left. Where only the body is lifted it counts as 1, which is enough to compare with itself. */
export function strengthOf(e: Exercise, bars: BarWeights): number {
  return Math.max(0, ...e.sets.filter((s) => !isWarmUp(s) && s.reps).map((s) => (loadOf(e, s, bars) ?? 1) * (1 + (s.reps! + (s.rir ?? 0)) / 30)));
}

export interface ExerciseTrend { name: string; points: { date: DateKey; value: number }[]; change?: number }
export type Direction = "up" | "down" | "steady";
/** change: in percent over four weeks; missing while there is too little to tell. */
export interface Trend { change?: number; direction?: Direction; exercises: ExerciseTrend[] }

const WINDOW = 56, MONTH = 28;
export const TREND_TIMES = 3, TREND_DAYS = 14, STEADY = 2; // it takes three times over two weeks, and within ±2 % is no change

export function trendOf(log: TrainingLog, muscle: Muscle, bars: BarWeights, today: DateKey, chosen: Choices = {}): Trend {
  const from = addDays(today, -WINDOW), found = new Map<string, ExerciseTrend["points"]>();
  for (const w of log.workouts) if (w.date > from && w.date <= today) for (const e of w.exercises) {
    const value = muscleOf(e.name, chosen) === muscle ? strengthOf(e, bars) : 0;
    if (value) found.set(e.name, [...(found.get(e.name) ?? []), { date: w.date, value }]);
  }
  const exercises = [...found].map(([name, points]): ExerciseTrend => ({ name, points, change: changeOf(points, today) })).sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name));
  const known = exercises.filter((e) => e.change !== undefined), times = known.reduce((n, e) => n + e.points.length, 0);
  if (!times) return { exercises };
  const change = known.reduce((sum, e) => sum + e.change! * e.points.length, 0) / times;
  return { change, direction: directionOf(change), exercises };
}
export const directionOf = (change: number): Direction => (Math.round(change) > STEADY ? "up" : Math.round(change) < -STEADY ? "down" : "steady");

/** The slope of the straight line that fits best, so that one good or bad day does not decide. */
function changeOf(points: ExerciseTrend["points"], today: DateKey): number | undefined {
  const first = points[0].date, last = points.at(-1)!.date;
  if (points.length < TREND_TIMES || daysBetween(first, last) < TREND_DAYS || daysBetween(last, today) > MONTH) return undefined;
  const days = points.map((p) => daysBetween(first, p.date)), mean = (list: number[]) => list.reduce((a, b) => a + b) / list.length;
  const day = mean(days), value = mean(points.map((p) => p.value));
  const slope = points.reduce((sum, p, i) => sum + (days[i] - day) * (p.value - value), 0) / days.reduce((sum, d) => sum + (d - day) ** 2, 0);
  return ((slope * MONTH) / value) * 100;
}

// --- What should be trained next? ---

export type State = "short" | "rest" | "enough" | "minor";
export interface Need { muscle: Muscle; sets: number; ago?: number; state: State }
export const USUAL_TARGET = 10; // sets in seven days
const TIRING = 2; // fewer sets in a day do not ask for rest
const MINOR: Muscle[] = ["Neck", "Tibialis", "Serratus"]; // hardly anyone trains them for themselves, so nothing is missing without them

/** The sets of each muscle in the seven days up to this one, as MacroFactor counts them: half a set where a muscle only helps. */
const setsUntil = (log: TrainingLog, muscle: Muscle, day: DateKey) =>
  Array.from({ length: 7 }, (_, i) => log.muscles.get(addDays(day, -i))?.get(muscle) ?? 0).reduce((a, b) => a + b);

export function needsOf(log: TrainingLog, today: DateKey, target: number): Need[] {
  return MUSCLES.map((muscle) => {
    const days = [...log.muscles].filter(([date, sets]) => date <= today && (sets.get(muscle) ?? 0) >= TIRING).map(([date]) => date).sort();
    const ago = days.length ? daysBetween(days.at(-1)!, today) : undefined, sets = setsUntil(log, muscle, today);
    const state: State = ago !== undefined && ago <= 1 ? "rest" : sets >= target ? "enough" : MINOR.includes(muscle) ? "minor" : "short";
    return { muscle, sets, ago, state };
  });
}

/** The sets of each of the last weeks of seven days, the one up to today last; only weeks the files reach back to. */
export function weeksOf(log: TrainingLog, muscle: Muscle, today: DateKey, count = 8): number[] {
  const first = [...log.muscles.keys()].sort()[0];
  if (!first) return [];
  return Array.from({ length: count }, (_, i) => addDays(today, -7 * (count - 1 - i))).filter((end, i) => i === count - 1 || addDays(end, -6) >= first).map((end) => setsUntil(log, muscle, end));
}

export interface Advice { workout: string; covers: Muscle[] }
/** Of the workouts done so far, the one that gives most to the muscles that lack sets and least to those that still rest. */
export function adviceOf(log: TrainingLog, needs: Need[], target: number): Advice | undefined {
  const latest = new Map(log.workouts.map((w) => [w.name, w.date])); // later ones replace earlier ones
  let best: (Advice & { score: number }) | undefined;
  for (const [workout, date] of latest) {
    const gives = (m: Muscle) => log.muscles.get(date)?.get(m) ?? 0;
    const covers = needs.filter((n) => n.state === "short" && gives(n.muscle) >= TIRING).map((n) => n.muscle);
    const score = needs.reduce((sum, n) => sum + (n.state === "short" ? Math.min(target - n.sets, gives(n.muscle)) : n.state === "rest" ? -gives(n.muscle) : 0), 0);
    if (covers.length && score > 0 && score > (best?.score ?? 0)) best = { workout, covers, score };
  }
  return best && { workout: best.workout, covers: best.covers };
}
