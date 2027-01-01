import { describe, expect, it } from "vitest";
import shapes from "../src/assets/body-shapes.json";
import { factsOf, isMuscle, MUSCLES, muscleOf, unknownIn } from "../src/lib/muscles.ts";
import type { TrainingLog, WorkoutSet } from "../src/lib/workouts.ts";

const bars = { straight: 20, trap: 25, smith: 10, ez: 0 };
const set = (weight: number | undefined, reps: number, type = "Standard Set"): WorkoutSet => ({ type, weight, reps });
const log: TrainingLog = {
  exportedAt: "", muscles: new Map([["2026-03-01", new Map([["Triceps", 2], ["Chest", 3]])], ["2026-03-04", new Map([["Triceps", 1]])]]),
  workouts: [
    { date: "2026-03-01", name: "Push A", program: "", seconds: 0, exercises: [{ name: "Barbell Bench Press", sets: [set(60, 3), set(200, 1, "Warm Up")] }] },
    { date: "2026-03-10", name: "Push B", program: "", seconds: 0, exercises: [{ name: "Barbell Bench Press", sets: [set(20, 8), set(30, 8)] }, { name: "Cable Fly", base: 0, sets: [set(15, 12)] }, { name: "Pull-Up", sets: [set(undefined, 5), set(undefined, 4)] }] },
  ],
};

describe("muscles", () => {
  it("finds the main muscle of an exercise by its name", () => {
    const expected = {
      "Pause Barbell Bench Press": "Chest", "Low Incline Dumbbell Press": "Chest", "Horizontal Cable Fly": "Chest", "Seated Plate-Loaded Machine Chest Press": "Chest",
      "Seated Dumbbell Overhead Press": "Front Delts", "Seated Dumbbell Lateral Raise": "Side Delts", "Multi Flight Rear Delt Fly": "Rear Delts", "Bent-Over Neutral Grip Dumbbell Rear Delt Fly": "Rear Delts",
      "Standing EZ Bar Overhead Triceps Extension": "Triceps", "Seated Dumbbell Biceps Curl": "Biceps", "Pendlay Row": "Upper Back", "Chest-Supported Overhand Grip T-Bar Row": "Upper Back",
      "Overhand Grip Pull-Up": "Lats", "Cable Bar Straight-Arm Lat Pulldown": "Lats", "Pin-Loaded Machine Pullover": "Lats", "Dumbbell Side Bend": "Obliques", "Horizontal Cable Chop": "Obliques",
      "Machine Upper Torso Rotation (With Chest Pad)": "Obliques", "Front Squat": "Quads", "Horizontal Hack Squat": "Quads", "Lever-Arm Belt Squat Machine Romanian Deadlift": "Hamstrings",
      "Seated Single Leg Hamstring Curl": "Hamstrings", "Low Handle Trap Bar Deadlift": "Glutes", "Pin-Loaded Machine Hip Thrust": "Glutes", "Pin-Loaded Machine Squatting Hip Abduction": "Abductors",
      "Standing Plate-Loaded Machine Calf Raise": "Calves",
    };
    for (const [exercise, muscle] of Object.entries(expected)) expect([exercise, muscleOf(exercise)]).toEqual([exercise, muscle]);
    expect(muscleOf("Something New")).toBeUndefined();
    const odd: TrainingLog = { ...log, workouts: [{ ...log.workouts[0]!, exercises: [{ name: "Something New", sets: [] }, ...log.workouts[0]!.exercises] }] };
    expect(unknownIn(odd)).toEqual(["Something New"]);
    expect(unknownIn(odd, { "Something New": "Abs" })).toEqual([]);
    expect(muscleOf("Front Squat", { "Front Squat": "Glutes" })).toBe("Glutes");
  });

  it("tells the heaviest set, the mean of the last seven days and the last time", () => {
    const facts = factsOf(log, "Chest", bars, "2026-03-12");
    expect(facts.best).toEqual({ exercise: "Barbell Bench Press", date: "2026-03-01", load: 80, reps: 3 }); // not the warm-up
    expect(facts.recent).toEqual({ sets: 3, load: (40 + 50 + 15) / 3, reps: undefined, free: 0 });
    expect(facts.last).toEqual({ date: "2026-03-10", ago: 2, workouts: ["Push B"] });
    expect(factsOf(log, "Chest", bars, "2026-03-16").recent.sets).toBe(3); // the seventh day still counts
    expect(factsOf(log, "Chest", bars, "2026-03-17").recent).toEqual({ sets: 0, load: undefined, reps: undefined, free: 0 });
  });

  it("counts repetitions where only the body is lifted, and says when a muscle only helped", () => {
    const lats = factsOf(log, "Lats", bars, "2026-03-12");
    expect([lats.best?.load, lats.best?.reps, lats.recent.load, lats.recent.reps]).toEqual([undefined, 5, undefined, 4.5]);
    expect(factsOf(log, "Lats", bars, "2026-03-12", { "Cable Fly": "Lats" }).recent).toEqual({ sets: 1, load: 15, reps: undefined, free: 2 });
    expect(factsOf(log, "Triceps", bars, "2026-03-12")).toMatchObject({ exercises: [], best: undefined, last: undefined, helped: "2026-03-04" });
  });

  it("has a shape on the body for every muscle", () => {
    const drawn = new Set([...Object.keys(shapes.front), ...Object.keys(shapes.back)]);
    expect([...drawn].every(isMuscle)).toBe(true);
    expect(MUSCLES.filter((m) => !drawn.has(m))).toEqual([]);
  });
});
