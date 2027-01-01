import { useEffect, useRef } from "react";
import type { Library } from "../library.ts";
import { Icon } from "./bits.tsx";

// The rows of the picture, four steps each
const FRONT = 0, LEFT = 1, RIGHT = 2;
const SPEED = 42, GRAVITY = 1800; // pixels a second, and more of them every second while falling
const STEP = 0.17; // seconds
const between = (from: number, to: number) => from + Math.random() * (to - from);

/**
 * A small cat that walks along the bottom of the window and now and then stands still. It can be picked up
 * and dropped. A click on it goes to the button behind it, so it is never in the way.
 */
export function Pet({ library, id }: { library: Library; id: string }) {
  const box = useRef<HTMLDivElement>(null);
  const url = library.pets.get(id);
  useEffect(() => void library.loadPet(id), [library, id]);

  useEffect(() => {
    const el = box.current;
    if (!url || !el) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const size = el.offsetWidth, room = () => Math.max(0, document.documentElement.clientWidth - size);
    let x = between(0, room()), height = 0, fall = 0, direction = Math.random() < 0.5 ? -1 : 1;
    let walking = false, left = 1.5, clock = 0, last = 0, frame = 0;
    let held: { dx: number; dy: number; x: number; y: number; moved: boolean } | null = null;

    const draw = () => {
      const row = held?.moved || height > 0 || !walking ? FRONT : direction < 0 ? LEFT : RIGHT;
      const step = held?.moved || height > 0 ? 1 : walking ? Math.floor(clock / STEP) % 4 : 0;
      el.style.transform = `translate(${Math.round(x)}px, ${-Math.round(height)}px)`;
      el.style.backgroundPosition = `${(step * 100) / 3}% ${(row * 100) / 3}%`;
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const passed = Math.min(0.05, (now - last) / 1000); // a tab in the background stops the clock
      last = now;
      if (held) return;
      x = Math.min(x, room());
      if (height > 0) {
        fall += GRAVITY * passed;
        height = Math.max(0, height - fall * passed);
        if (!height) fall = 0;
      } else if (!still.matches) {
        clock += passed;
        left -= passed;
        if (left < 0) {
          walking = !walking;
          left = walking ? between(3, 9) : between(2, 6);
          if (walking && Math.random() < 0.5) direction = -direction;
        }
        if (walking) {
          x += direction * SPEED * passed;
          if (x <= 0 || x >= room()) direction = x <= 0 ? 1 : -1;
          x = Math.max(0, Math.min(room(), x));
        }
      } else walking = false;
      draw();
    };

    const hit = el.firstElementChild as HTMLElement;
    const down = (e: PointerEvent) => {
      if (e.button) return;
      hit.setPointerCapture(e.pointerId);
      held = { dx: e.clientX - x, dy: e.clientY + height, x: e.clientX, y: e.clientY, moved: false };
    };
    const move = (e: PointerEvent) => {
      if (!held) return;
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) > 6) held.moved = true;
      if (!held.moved) return;
      x = Math.max(0, Math.min(room(), e.clientX - held.dx));
      height = Math.max(0, Math.min(innerHeight - size, held.dy - e.clientY));
      draw();
    };
    const up = (e: PointerEvent) => {
      if (!held) return;
      const { moved } = held;
      held = null;
      walking = false;
      left = 2;
      if (moved || e.type === "pointercancel") return;
      const behind = document.elementsFromPoint(e.clientX, e.clientY).find((other) => !el.contains(other));
      const button = behind?.closest<HTMLElement>("button, a, label");
      if (button) return button.click();
      el.classList.remove("happy");
      void el.offsetWidth; // starts the heart again
      el.classList.add("happy");
    };
    hit.addEventListener("pointerdown", down);
    hit.addEventListener("pointermove", move);
    hit.addEventListener("pointerup", up);
    hit.addEventListener("pointercancel", up);
    draw();
    frame = requestAnimationFrame((now) => tick((last = now)));
    return () => {
      cancelAnimationFrame(frame);
      hit.removeEventListener("pointerdown", down);
      hit.removeEventListener("pointermove", move);
      hit.removeEventListener("pointerup", up);
      hit.removeEventListener("pointercancel", up);
    };
  }, [url]);

  if (!url) return null;
  return <div ref={box} className="pet" aria-hidden="true" style={{ backgroundImage: `url("${url}")` }}><i /><Icon name="heart" /></div>;
}
