import { PETS } from "../lib/pets.ts";
import { type RefObject, useMemo, useRef } from "react";
import { type Settings, WALLPAPERS } from "../lib/settings.ts";
import { drawScene } from "../lib/scenes.ts";
import { background, Icon } from "./bits.tsx";
import { ProfilePicker } from "./Profile.tsx";
import type { Library } from "../library.ts";
import { changeLang, lang, t } from "../lib/lang.ts";

const scenes = new Map<string, string>();
export function sceneUrl(id: string): string {
  if (!scenes.has(id)) scenes.set(id, URL.createObjectURL(drawScene(id)));
  return scenes.get(id)!;
}

export const LanguageSwitch = () => (
  <div className="frame segments language">
    {([["en", "English"], ["vi", "Tiếng Việt"]] as const).map(([id, name]) => <button key={id} type="button" className={lang === id ? "on" : ""} aria-pressed={lang === id} onClick={() => changeLang(id)}>{name}</button>)}
  </div>
);

interface Props {
  library: Library;
  settings: Settings;
  update: (change: Partial<Settings>) => void;
  monthPhoto?: string;
  own?: string;
  onOwn: (file: File) => void;
  year: number;
  onExport: () => void;
  onForget: () => void;
}

const TIMES: [Settings["minutes"], string][] = [[1, t("1 minute", "1 phút")], [2, t("2 minutes", "2 phút")], [0, t("Never", "Không đổi")]];

export function Appearance({ library, settings, update, monthPhoto, own, onOwn, year, onExport, onForget }: Props) {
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
      <button ref={button} className="button round push" aria-label={t("Settings", "Cài đặt")} title={t("Settings", "Cài đặt")} popoverTarget="appearance" onClick={place}><Icon name="settings" /></button>
      <div id="appearance" className="appearance" popover="auto" onToggle={() => PETS.forEach(([id]) => void library.loadPet(id))} ref={popover as RefObject<HTMLDivElement>}>
        <h2>{t("Settings", "Cài đặt")}</h2>
        <h3>{t("Who uses this browser", "Ai dùng trình duyệt này")}</h3>
        <ProfilePicker library={library} />
        <h3>{t("Language", "Ngôn ngữ")}</h3>
        <LanguageSwitch />
        {library.pets.size > 0 && <>
          <h3>{t("The cat on the page", "Bé mèo đi dạo")}</h3>
          <div className="pets">
            {PETS.map(([id, name]) => <button key={id} className={settings.pet === id ? "on" : ""} aria-pressed={settings.pet === id} aria-label={name} title={name} onClick={() => update({ pet: id })}><i style={background(library.pets.get(id))} /></button>)}
            <button className={settings.pet ? "" : "on"} aria-pressed={!settings.pet} onClick={() => update({ pet: "" })}>{t("None", "Tắt")}</button>
          </div>
          <small className="credit">{t("Drawn by emptyboat", "Hình của emptyboat")}</small>
        </>}
        <h3>{t("Background", "Ảnh nền")}</h3>
        <div className="tiles">
          {tile("month", t("This month", "Hình của tháng"), monthPhoto, () => update({ wallpaper: "month" }))}
          {tiles.map((s) => tile(s.id, s.name, s.url, () => update({ wallpaper: s.id })))}
          <label className={`tile ${settings.wallpaper === "own" ? "on" : ""}`}>
            <i style={background(own)}>{own ? "" : "+"}</i>{t("Your own", "Của bạn")}
            <input className="hidden-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) onOwn(f); e.target.value = ""; }} />
          </label>
        </div>
        {settings.wallpaper === "month" && <><h3>{t("Change the background every", "Bao lâu đổi hình nền một lần")}</h3>
        <div className="frame segments">
          {TIMES.map(([n, name]) => <button key={n} className={settings.minutes === n ? "on" : ""} aria-pressed={settings.minutes === n} onClick={() => update({ minutes: n })}>{name}</button>)}
        </div>
        </>}
        <div className="panel-end">
          <button onClick={() => { popover.current!.hidePopover(); onExport(); }}><Icon name="download" /><span><b>{t(`Download all photos of ${year}`, `Tải hết hình năm ${year} về máy`)}</b><small>{t("One ZIP file to keep.", "Một file ZIP để bạn cất giữ.")}</small></span></button>
          <button onClick={onForget}><Icon name="exit" /><span><b>{t("Sign out of this browser", "Thoát khỏi trình duyệt này")}</b><small>{t("Deletes the token and the photo copies kept in this browser. Your photos stay on GitHub.", "Xóa token và các bản hình lưu tạm trong trình duyệt. Hình gốc vẫn nằm trên GitHub.")}</small></span></button>
        </div>
      </div>
    </>
  );
}
