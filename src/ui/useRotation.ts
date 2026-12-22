import { useEffect, useMemo, useRef, useState } from "react";
import type { DateKey } from "../lib/dates.ts";
import type { MonthIndex, PhotoRef } from "../storage/types.ts";

export interface MonthPhoto { date: DateKey; title: string; photo: PhotoRef }

const sameAs = (p: MonthPhoto) => (x: MonthPhoto | undefined) => !!x && x.photo.id === p.photo.id && x.date === p.date;

/** A random photo that is not one of `avoid`, dropping the last ones to avoid when there are too few photos. */
export function choose(pool: MonthPhoto[], avoid: (MonthPhoto | undefined)[], random = Math.random): MonthPhoto | undefined {
  for (let n = avoid.length; n >= 0; n--) {
    const left = pool.filter((p) => !avoid.slice(0, n).some(sameAs(p)));
    if (left.length) return left[Math.floor(random() * left.length)];
  }
  return undefined;
}

export const photosOf = (index: MonthIndex | undefined): MonthPhoto[] =>
  index?.days.flatMap((d) => d.photos.map((photo) => ({ date: d.date, title: d.title, photo }))) ?? [];

/** The photo that stands for a month: the first of a day with a title, else simply the first. */
export function coverOf(index: MonthIndex | undefined): MonthPhoto | undefined {
  const all = photosOf(index);
  return all.find((p) => p.title) ?? all[0];
}

/** Picks the wallpaper and the month picture from the month's photos and changes them on a timer. */
export function useRotation(index: MonthIndex | undefined, wallpaperMinutes: number) {
  const pool = useMemo(() => photosOf(index), [index]);
  const [picks, setPicks] = useState<{ wall?: MonthPhoto; hero?: MonthPhoto }>({});
  const latest = useRef(pool);
  latest.current = pool;

  useEffect(() => {
    if (!index) return; // still loading: keep what is on screen
    setPicks((old) => {
      const there = (p?: MonthPhoto) => (p && pool.some(sameAs(p)) ? p : undefined);
      const wall = there(old.wall) ?? choose(pool, [old.hero]);
      return { wall, hero: there(old.hero) ?? choose(pool, [wall]) };
    });
  }, [index, pool]);

  useEffect(() => {
    if (!wallpaperMinutes) return;
    const every = (seconds: number, change: () => void) => setInterval(() => document.hidden || change(), seconds * 1000);
    const a = every(wallpaperMinutes * 60, () => setPicks((p) => ({ ...p, wall: choose(latest.current, [p.wall, p.hero]) })));
    const b = every(30, () => setPicks((p) => ({ ...p, hero: choose(latest.current, [p.hero, p.wall]) })));
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, [wallpaperMinutes]);
  return picks;
}
