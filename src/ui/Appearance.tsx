import { type RefObject, useMemo, useRef } from "react";
import { type Settings, type ThemeMode, WALLPAPERS } from "../lib/settings.ts";
import { drawScene } from "../storage/samples.ts";
import { background } from "./bits.tsx";

const scenes = new Map<string, string>();
export function sceneUrl(id: string): string | undefined {
  if (id === "plain") return undefined;
  if (!scenes.has(id)) scenes.set(id, URL.createObjectURL(drawScene(id)));
  return scenes.get(id);
}

interface Props {
  settings: Settings;
  update: (change: Partial<Settings>) => void;
  monthPhoto?: string;
  own?: string;
  onOwn: (file: File) => void;
}

const THEMES: [ThemeMode, string][] = [["auto", "Tự động"], ["light", "Sáng"], ["dark", "Tối"]];
const TIMES: [Settings["minutes"], string][] = [[1, "1 phút"], [2, "2 phút"], [0, "Không đổi"]];

export function Appearance({ settings, update, monthPhoto, own, onOwn }: Props) {
  const popover = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const tiles = useMemo(() => WALLPAPERS.map(([id, name]) => ({ id, name, url: sceneUrl(id) })), []);
  const place = () => {
    const at = button.current!.getBoundingClientRect(), width = Math.min(420, innerWidth * 0.94);
    popover.current!.style.top = `${at.bottom + 8}px`;
    popover.current!.style.left = `${Math.max(10, Math.min(at.left, innerWidth - width - 10))}px`;
  };
  const tile = (id: string, name: string, url: string | undefined, pick: () => void) => (
    <button key={id} className={`tile ${settings.wallpaper === id ? "on" : ""}`} aria-pressed={settings.wallpaper === id} onClick={pick}><i style={background(url)} />{name}</button>
  );
  return (
    <>
      <button ref={button} className="button outline push" popoverTarget="appearance" onClick={place}>Giao diện</button>
      <div id="appearance" className="appearance" popover="auto" ref={popover as RefObject<HTMLDivElement>}>
        <h2>Giao diện</h2>
        <div className="frame segments">
          {THEMES.map(([id, name]) => <button key={id} className={settings.theme === id ? "on" : ""} aria-pressed={settings.theme === id} onClick={() => update({ theme: id })}>{name}</button>)}
        </div>
        <p className="muted">Tự động: sáng từ 6 giờ, tối từ 18 giờ theo giờ máy.</p>
        <h3>Ảnh nền</h3>
        <div className="tiles">
          {tile("month", "Hình trong tháng", monthPhoto, () => update({ wallpaper: "month" }))}
          {tiles.map((t) => tile(t.id, t.name, t.url, () => update({ wallpaper: t.id, fallback: t.id })))}
          <label className={`tile ${settings.wallpaper === "own" ? "on" : ""}`}>
            <i style={background(own)}>{own ? "" : "+"}</i>Của bạn
            <input className="hidden-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) onOwn(f); e.target.value = ""; }} />
          </label>
        </div>
        <h3>Tự đổi hình</h3>
        <div className="frame segments">
          {TIMES.map(([n, name]) => <button key={n} className={settings.minutes === n ? "on" : ""} aria-pressed={settings.minutes === n} onClick={() => update({ minutes: n })}>{name}</button>)}
        </div>
        <p className="muted">Dành cho nền "Hình trong tháng". Hình ở khung tháng đổi mỗi 30 giây. Tháng chưa có hình thì dùng nền {WALLPAPERS.find(([id]) => id === settings.fallback)?.[1]}.</p>
      </div>
    </>
  );
}
