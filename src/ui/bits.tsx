import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Holiday } from "../lib/holidays.ts";

const PATHS = {
  heart: "M12 20.500C5 15.500 3 12 3 8.500A4.700 4.700 0 0 1 12 6.500a4.700 4.700 0 0 1 9 2c0 3.500-2 7-9 12z",
  check: "M5 12.500l4.500 4.500L19 7.500", grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 17l2.200 2.200L20.500 15",
  calendar: "M4 6h16v14H4zM4 10.500h16M8 3.500v4M16 3.500v4M9.500 15.200h5M12.500 13l2.200 2.200-2.200 2.200",
  down: "M5 9l7 7 7-7", left: "M15 5l-7 7 7 7", right: "M9 5l7 7-7 7", plus: "M12 5v14M5 12h14", cross: "M6 6l12 12M18 6L6 18",
  download: "M12 4v11M7 10.500l5 5 5-5M5 20h14", trash: "M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5M14 11v5", send: "M12 19V5M6 11l6-6 6 6", target: "M12 3v3M12 18v3M3 12h3M18 12h3M12 7a5 5 0 1 0 0 10a5 5 0 0 0 0-10z", pencil: "M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19z", play: "M8 5l11 7-11 7z",
  settings: "M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500v5M8 14.500v5", exit: "M10 4H5v16h5M9 12h11M16 8l4 4-4 4",
  pin: "M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z",
};
export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

export const background = (url?: string): CSSProperties => (url ? { backgroundImage: `url("${url}")` } : {});

/**
 * How a picture fills its box. "cover" fills it. "fit" does too, but never enlarges the picture until it looks
 * blocky: what is left over shows a blurred copy. "soft" shows only the blurred copy, for thumbnails.
 */
export type Look = "cover" | "fit" | "soft";
interface Layer { id: number; url: string; look: Look; width: number; ratio: number }

/** Shows a picture and cross-fades whenever the address changes, once the new one has loaded. */
export function FadeImage({ url, className, look = "cover" }: { url?: string; className: string; look?: Look }) {
  const [layers, setLayers] = useState<Layer[]>([]);
  const next = useRef(0);
  useEffect(() => {
    if (!url) return setLayers([]);
    let live = true;
    const image = new Image();
    image.onload = () => {
      const { naturalWidth: width, naturalHeight: height } = image;
      if (live) setLayers((l) => (l.at(-1)?.url === url ? l : [...l, { id: next.current++, url, look, width, ratio: width / height }]));
    };
    image.src = url;
    return () => {
      live = false;
    };
  }, [url, look]);
  return (
    <div className={className}>
      {layers.map((layer) => (
        <i key={layer.id} style={layer.look === "cover" ? background(layer.url) : undefined} onAnimationEnd={() => setLayers((l) => l.slice(Math.max(0, l.findIndex((x) => x.id === layer.id))))}>
          {layer.look !== "cover" && <b className="blurred" style={background(layer.url)} />}
          {layer.look === "fit" && <b className="sharp" style={{ ...background(layer.url), "--own": `${layer.width / devicePixelRatio}px`, "--ratio": layer.ratio } as CSSProperties} />}
        </i>
      ))}
    </div>
  );
}

/** One line of text that slowly runs back and forth when it does not fit. */
export function Ticker({ children, className = "", title }: { children: ReactNode; className?: string; title: string }) {
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = box.current!, text = el.firstElementChild as HTMLElement;
    const measure = () => {
      const extra = text.offsetWidth - el.clientWidth;
      el.classList.toggle("moving", extra > 2);
      el.style.setProperty("--shift", `${-extra}px`);
      el.style.setProperty("--time", `${Math.max(4, extra / 10)}s`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(text);
    return () => observer.disconnect();
  }, []);
  return <span ref={box} className={`ticker ${className}`} title={title}><span>{children}</span></span>;
}

export const HolidayName = ({ holiday }: { holiday: Holiday }) => (
  holiday.country === "OURS" ? <span className="ours"><Icon name="heart" />{holiday.name}</span>
    : <span className={holiday.country === "US" ? "us" : "vn"}><b className="country">{holiday.country}</b>{holiday.name}</span>
);

/** A native modal dialog that is open for as long as it is rendered. */
export function Dialog({ children, className, label, onClose }: { children: ReactNode; className?: string; label: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (!el.open) el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} className={className} aria-label={label} onCancel={(e) => {
        if (e.target !== e.currentTarget) return; // Escape in a dialog on top of this one
        e.preventDefault();
        onClose();
      }}
      onClose={(e) => {
        // The browser closes it by itself on a second Escape. Unsaved text must still be asked about.
        if (e.target !== ref.current || ref.current.open || !ref.current.isConnected) return;
        ref.current.showModal();
        onClose();
      }}>
      {children}
    </dialog>
  );
}
