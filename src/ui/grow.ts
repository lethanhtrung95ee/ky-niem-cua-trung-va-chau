/** Where the last click was: the calendar cell or the picture that was pressed. */
let from: DOMRect | undefined;
addEventListener("click", (e) => {
  const target = (e.target as Element).closest?.(".cell, .rail button, .month-still, .month-tile");
  from = target && e.detail > 0 ? target.getBoundingClientRect() : undefined; // detail is 0 for the keyboard, which gets no show
}, true);

/** Lets an element grow out of the picture that was clicked, so it is clear where it came from. */
export function growFromClick(el: HTMLElement) {
  const start = from;
  from = undefined;
  if (!start || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const end = el.getBoundingClientRect();
  const x = start.x + start.width / 2 - end.x - end.width / 2, y = start.y + start.height / 2 - end.y - end.height / 2;
  const scale = Math.max(start.width / end.width, start.height / end.height);
  el.animate([{ transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity: 0 }, { opacity: 1, offset: .35 }, { transform: "none", opacity: 1 }], { duration: 380, easing: "cubic-bezier(.23, 1, .32, 1)" });
}
