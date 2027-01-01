import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { minutesOf, type Shown, type Spot } from "../lib/plans.ts";
import { PEOPLE } from "../lib/profile.ts";

const STEP = 15, SHORTEST = 30; // minutes
const HOLD = 350; // ms a finger rests before it drags; until then it scrolls the page

/** When a plan ends, in minutes from the midnight before it starts. */
const endOf = (plan: Shown) => minutesOf(plan.end!) + (plan.overnight ? 1440 : 0);

interface Grip { plan: Shown; resize: boolean; x: number; y: number; offset: number; active: boolean; moved: boolean; timer?: number; spot?: Spot }

/** The box around that scrolls. */
function scroller(el: Element): Element | null {
  for (let at = el.parentElement; at; at = at.parentElement) if (at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  return null;
}

/**
 * Lets plans be dragged: up and down for another time, to the other column for the other person, to the
 * top row for the whole day, and by the lower edge for another end. `first` and `last` are the hours on show.
 */
export function usePlanDrag(calendar: RefObject<HTMLDivElement | null>, first: number, last: number, onDrop: (plan: Shown, spot: Spot) => void) {
  const grip = useRef<Grip | null>(null);
  const [ghost, setGhost] = useState<{ plan: Shown; spot: Spot } | null>(null);
  useEffect(() => {
    // React's own listener could not stop the page from scrolling.
    const el = calendar.current!, hold = (e: TouchEvent) => { if (grip.current?.active && e.cancelable) e.preventDefault(); };
    el.addEventListener("touchmove", hold, { passive: false });
    return () => {
      el.removeEventListener("touchmove", hold);
      clearTimeout(grip.current?.timer);
    };
  }, [calendar]);

  const spotAt = (g: Grip, x: number, y: number): Spot => {
    const columns = [...calendar.current!.querySelectorAll(".day-column")].map((c) => c.getBoundingClientRect());
    const { top, height } = columns[0], from = g.plan.time ? minutesOf(g.plan.time) : 0;
    const minutes = (at: number) => Math.round((first * 60 + ((at - top) / height) * (last - first) * 60) / STEP) * STEP;
    if (g.resize) return { person: g.plan.person, from, to: Math.min(Math.max(minutes(y), from + SHORTEST), last * 60) };
    const person = PEOPLE[Math.max(0, columns.findLastIndex((c) => x >= c.left))].id;
    if (y < top) return { person };
    const long = g.plan.end ? endOf(g.plan) - from : 0;
    const start = Math.max(first * 60, Math.min(minutes(y - g.offset), last * 60 - (long && !g.plan.overnight ? long : SHORTEST)));
    return { person, from: start, ...(long && { to: start + long }) };
  };
  const stop = () => {
    clearTimeout(grip.current?.timer);
    if (grip.current) grip.current.active = false;
    setGhost(null);
  };

  const handlers = (plan: Shown) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button || !e.isPrimary) return;
      const el = e.currentTarget, resize = !!(e.target as Element).closest(".edge");
      const g: Grip = { plan, resize, x: e.clientX, y: e.clientY, offset: plan.time ? e.clientY - el.getBoundingClientRect().top : 10, active: false, moved: false };
      grip.current = g;
      el.setPointerCapture(e.pointerId);
      if (e.pointerType !== "mouse" && !resize) {
        g.timer = window.setTimeout(() => {
          g.active = true;
          navigator.vibrate?.(12);
          setGhost({ plan, spot: { person: plan.person, ...(plan.time && { from: minutesOf(plan.time) }), ...(plan.end && { to: endOf(plan) }) } });
        }, HOLD);
      }
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const g = grip.current;
      if (!g || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const far = Math.hypot(e.clientX - g.x, e.clientY - g.y) > 5;
      if (!g.active) {
        if (!far) return;
        if (g.timer) return clearTimeout(g.timer); // the finger is scrolling
        g.active = true;
      }
      if (far) g.moved = true;
      if (!g.moved) return;
      const box = scroller(calendar.current!), edge = box?.getBoundingClientRect();
      if (box && edge && (e.clientY < edge.top + 40 || e.clientY > edge.bottom - 40)) box.scrollTop += e.clientY < edge.top + 40 ? -12 : 12;
      g.spot = spotAt(g, e.clientX, e.clientY);
      setGhost({ plan, spot: g.spot });
    },
    onPointerUp: () => {
      const g = grip.current;
      const dropped = g?.active && g.moved && g.spot;
      stop();
      if (dropped) onDrop(plan, dropped);
    },
    onPointerCancel: stop,
    onContextMenu: (e: { preventDefault: () => void }) => { if (grip.current?.active) e.preventDefault(); },
  });
  /** Whether the click that just came was the end of a drag. */
  const wasDrag = () => {
    const was = !!grip.current?.moved;
    grip.current = null;
    return was;
  };
  return { ghost, handlers, wasDrag };
}
