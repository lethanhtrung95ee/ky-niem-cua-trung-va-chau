import { addDays, type DateKey, daysBetween } from "./dates.ts";
import { t } from "./lang.ts";
import { type BarWeights, isWarmUp, loadOf, type TrainingLog } from "./workouts.ts";

/** The names MacroFactor uses, with ours. */
const NAMES = {
  Chest: "Ngực", "Front Delts": "Vai trước", "Side Delts": "Vai giữa", "Rear Delts": "Vai sau", "Upper Traps": "Cầu vai", "Upper Back": "Lưng trên", Lats: "Xô", "Lower Back": "Lưng dưới",
  Biceps: "Tay trước", Triceps: "Tay sau", Forearms: "Cẳng tay", Abs: "Bụng", Obliques: "Liên sườn", Serratus: "Cơ răng cưa", Glutes: "Mông", Quads: "Đùi trước", Hamstrings: "Đùi sau",
  Abductors: "Đùi ngoài", Adductors: "Đùi trong", Calves: "Bắp chân", Tibialis: "Ống chân", Neck: "Cổ",
} as const;
export type Muscle = keyof typeof NAMES;
export const MUSCLES = Object.keys(NAMES) as Muscle[];
export const isMuscle = (name: unknown): name is Muscle => typeof name === "string" && Object.hasOwn(NAMES, name);
export const muscleName = (name: string) => (isMuscle(name) ? t(name, NAMES[name]) : name);

// The export does not say what an exercise is for. The first line that fits its name decides, so the order matters.
const RULES: [RegExp, Muscle][] = [
  [/calf|calves/i, "Calves"], [/tibialis|toe raise/i, "Tibialis"], [/\bneck\b/i, "Neck"], [/abduct/i, "Abductors"], [/adduct/i, "Adductors"],
  [/hip thrust|glute|hip extension/i, "Glutes"], [/hamstring|leg curl|romanian|stiff|good morning|nordic/i, "Hamstrings"], [/deadlift/i, "Glutes"],
  [/squat|leg press|leg extension|lunge|step-?up/i, "Quads"],
  [/wrist|forearm|farmer/i, "Forearms"], [/rear delt|face pull|reverse (pec|fly)/i, "Rear Delts"], [/(lateral|side) raise|upright row/i, "Side Delts"],
  [/front raise|(overhead|shoulder|military|arnold) press/i, "Front Delts"], [/tricep|push-?down|skull|kickback|\bdips?\b|close[- ]grip.*bench/i, "Triceps"], [/bicep|curl/i, "Biceps"],
  [/shrug/i, "Upper Traps"], [/serratus|scapular push/i, "Serratus"], [/side bend|rotation|twist|chop|oblique|side plank/i, "Obliques"],
  [/crunch|sit-?up|(leg|knee) raise|plank|\bab\b|rollout/i, "Abs"], [/back extension|hyperextension/i, "Lower Back"],
  [/pull-?ups?|chin-?ups?|pull-?down|pullover/i, "Lats"], [/\brows?\b/i, "Upper Back"], [/bench|chest|\bfly\b|push-?ups?|\bpec\b|press/i, "Chest"],
];
export type Choices = Record<string, Muscle>; // what the user says instead, by exercise
export const muscleOf = (exercise: string, chosen: Choices = {}): Muscle | undefined => chosen[exercise] ?? RULES.find(([rule]) => rule.test(exercise))?.[1];

/** The exercises whose name says nothing to us, to be given a muscle by hand. */
export const unknownIn = (log: TrainingLog, chosen: Choices = {}) =>
  [...new Set(log.workouts.flatMap((w) => w.exercises.map((e) => e.name)))].filter((name) => !muscleOf(name, chosen)).sort();

export interface MuscleFacts {
  exercises: string[];
  best?: { exercise: string; date: DateKey; load?: number; reps: number }; // without a load it was body weight only
  recent: { sets: number; load?: number; reps?: number; free: number }; // the mean of a set in the last seven days; free: body weight sets left out of it
  last?: { date: DateKey; ago: number; workouts: string[] };
  helped?: DateKey; // the last day MacroFactor counted sets for it, from any exercise
}

export function factsOf(log: TrainingLog, muscle: Muscle, bars: BarWeights, today: DateKey, chosen: Choices = {}): MuscleFacts {
  const from = addDays(today, -6), names = new Set<string>(), loads: number[] = [], reps: number[] = [];
  let best: MuscleFacts["best"], last: MuscleFacts["last"];
  for (const w of log.workouts) for (const e of w.exercises) {
    if (muscleOf(e.name, chosen) !== muscle) continue;
    const sets = e.sets.filter((s) => !isWarmUp(s));
    if (!sets.length) continue;
    names.add(e.name);
    if (last?.date === w.date) last.workouts = [...new Set([...last.workouts, w.name])];
    else last = { date: w.date, ago: daysBetween(w.date, today), workouts: [w.name] };
    for (const s of sets) {
      const load = loadOf(e, s, bars), count = s.reps ?? 0;
      if (!best || ((load ?? -1) - (best.load ?? -1) || count - best.reps) > 0) best = { exercise: e.name, date: w.date, load, reps: count };
      if (w.date < from || w.date > today) continue;
      if (load === undefined) reps.push(count);
      else loads.push(load);
    }
  }
  const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b) / list.length : undefined);
  return {
    exercises: [...names].sort(), best, last,
    recent: { sets: loads.length || reps.length, load: mean(loads), reps: loads.length ? undefined : mean(reps), free: loads.length ? reps.length : 0 },
    helped: [...log.muscles].filter(([, sets]) => sets.has(muscle)).map(([date]) => date).sort().at(-1),
  };
}
