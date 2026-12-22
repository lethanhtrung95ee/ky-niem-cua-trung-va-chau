import { type RefObject, useMemo, useRef } from "react";
import { type Settings, WALLPAPERS } from "../lib/settings.ts";
import { drawScene } from "../lib/scenes.ts";
import { background, Icon } from "./bits.tsx";

const scenes = new Map<string, string>();
export function sceneUrl(id: string): string {
  if (!scenes.has(id)) scenes.set(id, URL.createObjectURL(drawScene(id)));
  return scenes.get(id)!;
}

interface Props {
  settings: Settings;
  update: (change: Partial<Settings>) => void;
  monthPhoto?: string;
  own?: string;
  onOwn: (file: File) => void;
  year: number;
  onExport: () => void;
  onForget: () => void;
}

const TIMES: [Settings["minutes"], string][] = [[1, "1 phút"], [2, "2 phút"], [0, "Không đổi"]];

export function Appearance({ settings, update, monthPhoto, own, onOwn, year, onExport, onForget }: Props) {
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
      <button ref={button} className="button round push" aria-label="Cài đặt" title="Cài đặt" popoverTarget="appearance" onClick={place}><Icon name="settings" /></button>
      <div id="appearance" className="appearance" popover="auto" ref={popover as RefObject<HTMLDivElement>}>
        <h2>Cài đặt</h2>
        <h3>Ảnh nền</h3>
        <div className="tiles">
          {tile("month", "Hình của tháng", monthPhoto, () => update({ wallpaper: "month" }))}
          {tiles.map((t) => tile(t.id, t.name, t.url, () => update({ wallpaper: t.id })))}
          <label className={`tile ${settings.wallpaper === "own" ? "on" : ""}`}>
            <i style={background(own)}>{own ? "" : "+"}</i>Của bạn
            <input className="hidden-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) onOwn(f); e.target.value = ""; }} />
          </label>
        </div>
        {settings.wallpaper === "month" && <><h3>Bao lâu đổi hình nền một lần</h3>
        <div className="frame segments">
          {TIMES.map(([n, name]) => <button key={n} className={settings.minutes === n ? "on" : ""} aria-pressed={settings.minutes === n} onClick={() => update({ minutes: n })}>{name}</button>)}
        </div>
        </>}
        <div className="panel-end">
          <button onClick={() => { popover.current!.hidePopover(); onExport(); }}><Icon name="download" /><span><b>Tải hết hình năm {year} về máy</b><small>Một file ZIP để bạn cất giữ.</small></span></button>
          <button onClick={onForget}><Icon name="exit" /><span><b>Thoát trên máy này</b><small>Hình vẫn còn nguyên. Lần sau phải nhập lại token.</small></span></button>
        </div>
      </div>
    </>
  );
}
