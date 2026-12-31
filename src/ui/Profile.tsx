import { type PointerEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { openPicture, toJpeg, UnusablePhoto } from "../lib/images.ts";
import { t } from "../lib/lang.ts";
import { chooseProfile, PEOPLE, type Person, personOf, useProfile } from "../lib/profile.ts";
import type { Library } from "../library.ts";
import { toAppError } from "../storage/errors.ts";
import { Dialog } from "./bits.tsx";

const COLOURS = ["#b3463c", "#2f6f8f", "#7a5c1e", "#4c7a45", "#7b4a8c", "#a34e72"];

/** The picture someone chose, or else a letter in a colour of their own among `names`. */
export function Avatar({ library, name, names = PEOPLE.map((p) => p.name) }: { library: Library; name: string; names?: string[] }) {
  const url = library.avatars.get(personOf(name)?.id ?? "");
  if (url) return <img className="avatar" src={url} alt="" draggable={false} />;
  const at = names.indexOf(name.trim());
  return <i className="avatar" style={{ background: COLOURS[(at < 0 ? names.length : at) % COLOURS.length] }} aria-hidden="true">{name.trim().slice(0, 1).toUpperCase()}</i>;
}

const SIZE = 320; // pixels of the saved picture

/** Drag and zoom until the face is in the circle. What the circle shows is what is saved. */
function CropDialog({ library, person, picture, onClose }: { library: Library; person: Person; picture: HTMLCanvasElement; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ x: picture.width / 2, y: picture.height * 0.4, zoom: 1 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** Keeps the circle inside the picture. */
  const change = (next: Partial<typeof view>) => setView((old) => {
    const { x, y, zoom } = { ...old, ...next }, half = Math.min(picture.width, picture.height) / zoom / 2;
    return { zoom, x: Math.min(Math.max(x, half), picture.width - half), y: Math.min(Math.max(y, half), picture.height - half) };
  });
  useEffect(() => change({}), []);
  const side = Math.min(picture.width, picture.height) / view.zoom;
  useEffect(() => {
    const context = canvas.current!.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(picture, view.x - side / 2, view.y - side / 2, side, side, 0, 0, SIZE, SIZE);
  }, [picture, view, side]);
  const drag = (e: PointerEvent<HTMLCanvasElement>) => {
    if (busy || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const scale = side / e.currentTarget.clientWidth;
    change({ x: view.x - e.movementX * scale, y: view.y - e.movementY * scale });
  };
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await library.saveAvatar(person.id, await toJpeg(canvas.current!, 0.88));
      onClose();
    } catch (e) {
      setError(toAppError(e).message);
      setBusy(false);
    }
  };
  const close = () => { if (!busy) onClose(); };
  const title = `${t("Avatar of", "Avatar của")} ${person.name}`;
  // Outside the page's own tree, so that it stays when the settings close; its keys are not meant for what is behind.
  return createPortal(
    <div onKeyDown={(e) => e.stopPropagation()}>
      <Dialog className="dialog crop" label={title} onClose={close}>
        <h2>{title}</h2>
        <p className="muted">{t("Drag the picture to move it.", "Kéo hình để canh mặt vào giữa.")}</p>
        <canvas ref={canvas} width={SIZE} height={SIZE} onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={drag} />
        <label>{t("Zoom", "Phóng to")}<input type="range" min="1" max="6" step="0.01" value={view.zoom} disabled={busy} onChange={(e) => change({ zoom: Number(e.target.value) })} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-end">
          <button type="button" className="button outline" disabled={busy} onClick={close}>{t("Cancel", "Hủy")}</button>
          <button type="button" className="button primary" disabled={busy} onClick={save}>{busy ? t("Saving…", "Đang lưu…") : t("Save", "Lưu")}</button>
        </div>
      </Dialog>
    </div>, document.body);
}

/** Who is using this browser, and the picture of that person. */
export function ProfilePicker({ library, onPick }: { library: Library; onPick?: () => void }) {
  const profile = useProfile();
  const [picture, setPicture] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const choose = () => {
    // Not part of the page: its "cancel" event would otherwise close the dialog around it.
    const box = (input.current = document.createElement("input"));
    box.type = "file";
    box.accept = "image/*,.heic,.heif";
    box.onchange = async () => {
      setError("");
      try {
        if (box.files?.[0]) setPicture(await openPicture(box.files[0]));
      } catch (e) {
        setError(`${t("This picture cannot be used", "Không dùng được hình này")}: ${e instanceof UnusablePhoto ? e.message : t("damaged file", "file hỏng, không mở được")}`);
      }
    };
    box.click();
  };
  return (
    <div className="people">
      {PEOPLE.map((p) => (
        <button key={p.id} type="button" className={`person ${p === profile ? "on" : ""}`} aria-pressed={p === profile} onClick={() => { chooseProfile(p); onPick?.(); }}><Avatar library={library} name={p.name} />{p.name}</button>
      ))}
      {profile && <button type="button" className="link" onClick={choose}>{library.avatars.has(profile.id) ? t("Change avatar", "Đổi avatar") : t("Add an avatar", "Thêm avatar")}</button>}
      {error && <p className="error" role="alert">{error}</p>}
      {picture && profile && <CropDialog library={library} person={profile} picture={picture} onClose={() => setPicture(null)} />}
    </div>
  );
}
