import { useState } from "react";

export interface Settings {
  wallpaper: string; // "month" (the photos of the month), a scene id or "own"
  minutes: 0 | 1 | 2; // how often the wallpaper changes; 0 is never
}

export const WALLPAPERS: [id: string, name: string][] = [
  ["sea-1", "Biển"], ["sea-4", "Hoàng hôn"], ["mountain-2", "Núi"], ["blossom-2", "Hoa anh đào"], ["autumn-1", "Mùa thu"],
  ["winter-1", "Tuyết"], ["city-1", "Thành phố"], ["night-1", "Biển đêm"], ["aurora-1", "Cực quang"], ["forest-1", "Rừng sương"],
];

const SEASONS = ["mountain-1", "blossom-2", "mountain-2", "forest-1", "sea-1", "sea-4", "sea-2", "mountain-3", "night-1", "autumn-1", "city-1", "winter-1"];
/** The drawing that stands in for a month without photos. */
export const sceneOf = (month: number) => SEASONS[month - 1];

const KEY = "memories.settings";
const DEFAULTS: Settings = { wallpaper: "month", minutes: 1 };

export function useSettings(): [Settings, (change: Partial<Settings>) => void] {
  const [settings, set] = useState<Settings>(() => {
    try {
      const s: Settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
      const known = (id: string) => WALLPAPERS.some(([w]) => w === id);
      if (!known(s.wallpaper) && s.wallpaper !== "month" && s.wallpaper !== "own") s.wallpaper = "month";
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
