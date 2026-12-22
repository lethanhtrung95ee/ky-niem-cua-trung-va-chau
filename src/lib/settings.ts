import { useEffect, useState } from "react";

export type ThemeMode = "auto" | "light" | "dark";
export interface Settings {
  theme: ThemeMode;
  wallpaper: string; // "month" (photos of the month), a scene id, "plain" or "own"
  fallback: string; // used while a month has no photos
  minutes: 0 | 1 | 2; // how often the wallpaper changes; 0 is never
}

export const WALLPAPERS: [id: string, name: string][] = [
  ["sea-2", "Biển"], ["mountain-2", "Núi"], ["city-1", "Thành phố"], ["night-1", "Biển đêm"],
  ["aurora-1", "Cực quang"], ["forest-1", "Rừng sương"], ["plain", "Trơn"],
];

const KEY = "memories.settings";
const DEFAULTS: Settings = { theme: "auto", wallpaper: "month", fallback: "mountain-2", minutes: 1 };

export function useSettings(): [Settings, (change: Partial<Settings>) => void] {
  const [settings, set] = useState<Settings>(() => {
    try {
      const s: Settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
      const known = (id: string) => WALLPAPERS.some(([w]) => w === id);
      if (!known(s.wallpaper) && s.wallpaper !== "month" && s.wallpaper !== "own") s.wallpaper = "month";
      if (!known(s.fallback)) s.fallback = DEFAULTS.fallback;
      return s;
    } catch {
      return DEFAULTS;
    }
  });
  const update = (change: Partial<Settings>) =>
    set((old) => {
      const next = { ...old, ...change };
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  return [settings, update];
}

const byClock = () => {
  const hour = new Date().getHours();
  return hour < 6 || hour >= 18 ? "dark" : "light";
};

/** Applies the theme to the page. "auto" is light from 6:00 to 18:00 on the computer's clock. */
export function useTheme(mode: ThemeMode) {
  useEffect(() => {
    const apply = () => void (document.documentElement.dataset.theme = mode === "auto" ? byClock() : mode);
    apply();
    const timer = setInterval(apply, 30_000);
    return () => clearInterval(timer);
  }, [mode]);
}
