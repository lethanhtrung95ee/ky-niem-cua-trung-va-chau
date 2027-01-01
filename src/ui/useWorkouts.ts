import { useCallback, useEffect, useState } from "react";
import type { Library } from "../library.ts";
import { type Choices as MuscleChoices, isMuscle } from "../lib/muscles.ts";
import { USUAL_TARGET } from "../lib/progress.ts";
import { KG_PER_LB, type BarWeights, readExports, type TrainingLog, USUAL_BARS } from "../lib/workouts.ts";
import { type AppError, toAppError } from "../storage/errors.ts";
import { lang } from "../lib/lang.ts";

const HASHES = { "": "", workout: "#workout", body: "#workout-body" };
export type WorkoutView = keyof typeof HASHES; // "" is the calendar of memories
const current = () => (Object.keys(HASHES) as WorkoutView[]).find((v) => v && HASHES[v] === location.hash) ?? "";
/** Each page has an address of its own, so it stays after a refresh and the Back button leaves it. */
export function useWorkoutPage(): [WorkoutView, (view: WorkoutView) => void] {
  const [open, setOpen] = useState(current);
  useEffect(() => {
    const look = () => setOpen(current());
    addEventListener("popstate", look);
    addEventListener("hashchange", look);
    return () => {
      removeEventListener("popstate", look);
      removeEventListener("hashchange", look);
    };
  }, []);
  return [open, (next) => {
    history.pushState(null, "", next ? HASHES[next] : location.pathname + location.search);
    setOpen(next);
  }];
}

/** Shows what this browser already has, then looks for new exports now and whenever the window comes back. */
export function useWorkouts(library: Library): { log?: TrainingLog; problem?: AppError; busy: boolean; look: () => void } {
  const [log, setLog] = useState<TrainingLog>();
  const [problem, setProblem] = useState<AppError>();
  const [busy, setBusy] = useState(true);
  const look = useCallback(async () => {
    setBusy(true);
    try {
      setLog(readExports((await library.provider.getWorkoutFiles()) ?? []));
      setProblem(undefined);
    } catch (e) {
      setProblem(toAppError(e));
    }
    setBusy(false);
  }, [library]);
  useEffect(() => {
    let last = Date.now();
    library.provider.getWorkoutFiles(true).then((files) => files && setLog((now) => now ?? readExports(files)), () => {}).then(look);
    const back = () => {
      if (document.hidden || Date.now() - last < 30_000) return;
      last = Date.now();
      void look();
    };
    document.addEventListener("visibilitychange", back);
    addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      removeEventListener("focus", back);
    };
  }, [library, look]);
  return { log, problem, busy, look };
}

export type Unit = "kg" | "lb";
interface Choices { unit: Unit; bars: BarWeights; muscles: MuscleChoices; target: number }
const KEY = "memories.workout";
export function useChoices(): [Choices, (change: Partial<Choices>) => void] {
  const [choices, set] = useState<Choices>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      return { unit: saved.unit === "lb" ? "lb" : "kg", bars: { ...USUAL_BARS, ...saved.bars }, muscles: Object.fromEntries(Object.entries(saved.muscles ?? {}).filter((e): e is [string, MuscleChoices[string]] => isMuscle(e[1]))), target: saved.target >= 1 && saved.target <= 40 ? saved.target : USUAL_TARGET };
    } catch {
      return { unit: "kg", bars: USUAL_BARS, muscles: {}, target: USUAL_TARGET };
    }
  });
  return [choices, (change) => set((old) => {
    const next = { ...old, ...change };
    localStorage.setItem(KEY, JSON.stringify(next));
    return next;
  })];
}

const locale = lang === "vi" ? "vi-VN" : "en-US";
export const inUnit = (kg: number, unit: Unit) => (unit === "lb" ? kg / KG_PER_LB : kg);
export const formatNumber = (n: number, digits = 1) => n.toLocaleString(locale, { maximumFractionDigits: digits });
