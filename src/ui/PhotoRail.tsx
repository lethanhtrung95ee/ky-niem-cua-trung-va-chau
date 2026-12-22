import { type CSSProperties, useEffect, useRef, useState } from "react";
import { dayOf, formatLong, formatShort } from "../lib/dates.ts";
import { type Library, useImage } from "../library.ts";
import type { MonthPhoto } from "./useRotation.ts";

const SPEED = 28; // pixels a second
const MOST = 40;
/** With fewer photos the same ones would be on screen twice. */
export const ENOUGH = 3;

/** Up to `MOST` photos, spread evenly over all of them. */
export const spread = <T,>(all: T[]): T[] => (all.length <= MOST ? all : Array.from({ length: MOST }, (_, i) => all[Math.floor((i * all.length) / MOST)]));

function Card({ library, item, copy, withMonth, onPick }: { library: Library; item: MonthPhoto; copy: boolean; withMonth?: boolean; onPick: (item: MonthPhoto) => void }) {
  const url = useImage(library, item.date, item.photo, "thumb");
  const label = [formatLong(item.date), item.title].filter(Boolean).join(", ");
  return (
    <button aria-label={label} title={label} aria-hidden={copy || undefined} tabIndex={copy ? -1 : undefined} onClick={() => onPick(item)}>
      {url ? <img src={url} alt="" draggable={false} /> : <i />}
      <b>{withMonth ? formatShort(item.date) : dayOf(item.date)}</b>
    </button>
  );
}

/** Photos drifting past in an endless row. They stop under the mouse, and a click opens one. */
export function PhotoRail({ library, photos, withMonth, onPick }: { library: Library; photos: MonthPhoto[]; withMonth?: boolean; onPick: (item: MonthPhoto) => void }) {
  const box = useRef<HTMLDivElement>(null), first = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ box: 0, set: 0 });
  useEffect(() => {
    const measure = () => setSize({ box: box.current!.clientWidth, set: first.current!.offsetWidth });
    const observer = new ResizeObserver(measure); // photos get their width as they load
    observer.observe(box.current!);
    observer.observe(first.current!);
    return () => observer.disconnect();
  }, []);
  const shown = spread(photos);
  const copies = size.set ? Math.ceil(size.box / size.set) + 1 : 1; // enough to fill the row at every moment
  return (
    <div className="rail" ref={box}>
      <div className="rail-track" style={{ "--set": `${size.set}px`, "--time": `${size.set / SPEED}s` } as CSSProperties}>
        {Array.from({ length: copies }, (_, n) => (
          <div key={n} ref={n ? undefined : first}>
            {shown.map((p) => <Card key={p.date + p.photo.id} library={library} item={p} copy={n > 0} withMonth={withMonth} onPick={onPick} />)}
          </div>
        ))}
      </div>
    </div>
  );
}
