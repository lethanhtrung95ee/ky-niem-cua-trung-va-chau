import { describe, expect, it } from "vitest";
import { addDays } from "../src/lib/dates.ts";
import { adviceOf, needsOf, strengthOf, trendOf, weeksOf } from "../src/lib/progress.ts";
import type { TrainingLog, Workout, WorkoutSet } from "../src/lib/workouts.ts";

const bars = { straight: 20, trap: 25, smith: 10, ez: 0 }, today = "2026-03-30";
const workout = (daysAgo: number, name: string, exercise: string, sets: WorkoutSet[]): Workout => ({ date: addDays(today, -daysAgo), name, program: "", seconds: 0, exercises: [{ name: exercise, sets }] });
const set = (weight: number | undefined, reps: number, rir = 0, type = "Standard Set"): WorkoutSet => ({ type, weight, reps, rir });
const log = (workouts: Workout[], muscles: [number, Record<string, number>][] = []): TrainingLog =>
  ({ workouts, muscles: new Map(muscles.map(([ago, sets]) => [addDays(today, -ago), new Map(Object.entries(sets))])), exportedAt: "" });
const weekly = (exercise: string, weights: (number | undefined)[], reps = weights.map(() => 10)) => weights.map((w, i) => workout((weights.length - 1 - i) * 7 + 1, "A", exercise, [set(w, reps[i])]));

describe("trend", () => {
  it("compares sets by weight, repetitions and those left, without warm-ups", () => {
    const e = { name: "Cable Fly", sets: [set(100, 30, 0, "Warm Up"), set(30, 8, 2), set(30, 5, 0)] };
    expect(strengthOf(e, bars)).toBeCloseTo(40);
  });
  it("tells up, down and steady in percent over four weeks", () => {
    const up = trendOf(log(weekly("Cable Fly", [90, 95, 100, 105, 110])), "Chest", bars, today);
    expect([up.direction, Math.round(up.change!)]).toEqual(["up", 20]);
    expect(trendOf(log(weekly("Cable Fly", [60, 58, 56, 54])), "Chest", bars, today).direction).toBe("down");
    expect(trendOf(log(weekly("Cable Fly", [60, 61, 59, 60])), "Chest", bars, today).direction).toBe("steady");
    expect(trendOf(log(weekly("Pull-Up", [undefined, undefined, undefined], [5, 6, 7])), "Lats", bars, today).direction).toBe("up");
  });
  it("says nothing with too few times, too short a time, or after a long break", () => {
    const few = trendOf(log(weekly("Cable Fly", [50, 60])), "Chest", bars, today);
    expect([few.change, few.direction, few.exercises[0]?.points.length]).toEqual([undefined, undefined, 2]);
    expect(trendOf(log([6, 4, 2].map((d) => workout(d, "A", "Cable Fly", [set(50 - d, 10)]))), "Chest", bars, today).change).toBeUndefined();
    expect(trendOf(log([50, 42, 35].map((d) => workout(d, "A", "Cable Fly", [set(50 - d / 10, 10)]))), "Chest", bars, today).change).toBeUndefined();
  });
  it("gives an exercise done more often more say", () => {
    const two = trendOf(log([...weekly("Cable Fly", [90, 95, 100, 105, 110]), ...weekly("Chest Press", [100, 100, 100])].sort((a, b) => a.date.localeCompare(b.date))), "Chest", bars, today);
    expect(two.change).toBeCloseTo((20 * 5) / 8);
  });
});

describe("what next", () => {
  const data = log([workout(5, "Legs", "Front Squat", []), workout(4, "Push", "Cable Fly", []), workout(1, "Pull", "Pendlay Row", [])],
    [[7, { Quads: 20 }], [5, { Quads: 6, Calves: 4 }], [4, { Chest: 12, Triceps: 4 }], [1, { Lats: 9, Chest: 1 }]]);
  const needs = needsOf(data, today, 10), of = (m: string) => needs.find((n) => n.muscle === m);
  it("tells what rests, what has enough and what is short in the last seven days", () => {
    expect(of("Lats")).toEqual({ muscle: "Lats", sets: 9, ago: 1, state: "rest" });
    expect(of("Chest")).toEqual({ muscle: "Chest", sets: 13, ago: 4, state: "enough" }); // one helping set yesterday does not tire
    expect(of("Quads")).toEqual({ muscle: "Quads", sets: 6, ago: 5, state: "short" });
    expect([of("Abs")?.state, of("Abs")?.ago, of("Neck")?.state]).toEqual(["short", undefined, "minor"]);
  });
  it("picks the workout that gives most to what is short", () => {
    expect(adviceOf(data, needs, 10)).toEqual({ workout: "Legs", covers: ["Quads", "Calves"] });
    expect(adviceOf(data, needsOf(data, today, 1), 1)).toBeUndefined();
  });
  it("counts weeks only as far back as the files go", () => {
    expect(weeksOf(data, "Quads", today)).toEqual([6]);
    expect(weeksOf(log([], [[13, { Quads: 5 }], [0, { Quads: 2 }]]), "Quads", today)).toEqual([5, 2]);
  });
});
