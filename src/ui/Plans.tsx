import { type CSSProperties, type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { chooseClock, type ClockId, CLOCKS, clockOf, useClock, usZone, VIETNAM } from "../lib/clock.ts";
import { type DateKey, dayOf, formatDate, formatLong, isDateKey, monthOf, weekday, weekdayShort, yearOf } from "../lib/dates.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { t } from "../lib/lang.ts";
import { toLunar } from "../lib/lunar.ts";
import { blocksOf, dayShift, elsewhere, fromLastNight, minutesOf, movedTo, nowIn, type Plan, plansOn, type Shown, shownIn, sortPlans } from "../lib/plans.ts";
import { PEOPLE, type Person, useProfile } from "../lib/profile.ts";
import { type Library, useLibrary } from "../library.ts";
import { toAppError } from "../storage/errors.ts";
import { Dialog, HolidayName, Icon, Ticker } from "./bits.tsx";
import { Avatar } from "./Profile.tsx";
import { usePlanDrag } from "./usePlanDrag.ts";

/** Whose plans the calendar shows; "" is both. */
export type Whose = Person["id"] | "";
export const nameOf = (id: Person["id"]) => PEOPLE.find((p) => p.id === id)!.name;
export const planLabel = (p: Plan) => `${nameOf(p.person)}: ${p.time ? `${p.time} ` : ""}${p.text}`;

/** Draws again as time goes by. */
function useTicking() {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 10_000);
    return () => clearInterval(timer);
  }, []);
}

/** Every plan, and what day it is, on the clock chosen in this browser. */
export function usePlans(library: Library) {
  const clock = useClock(), all = library.allPlans(), us = usZone(all);
  const zones: Record<ClockId, string> = { us, vn: VIETNAM }, zone = zones[clock];
  const on = (plan: Plan) => shownIn(plan, zone, plan.person === "chau" ? VIETNAM : us);
  // By id: one on its way to another year is in both for a moment.
  const plans = useMemo(() => sortPlans([...new Map(all.map((p) => [p.id, on(p)])).values()]), [JSON.stringify(all), zone, us]);
  useTicking();
  return { clock, zone, zones, plans, on, today: nowIn(zone).date };
}

/** Saves a plan. Another year is another repository: it is only taken away there once it is safe here. */
async function savePlan(library: Library, next: Plan, old: Plan | undefined, message: string, atOnce = false) {
  await library.changePlans(yearOf(next.date), message, (all) => [...all.filter((p) => p.id !== next.id), next], atOnce);
  if (old && yearOf(old.date) !== yearOf(next.date)) await library.changePlans(yearOf(old.date), "Move plan to another year", (all) => all.filter((p) => p.id !== next.id), atOnce);
}

/** By which country's time the calendar goes. */
export function ClockSwitch() {
  const clock = useClock();
  return (
    <div className="clocks" role="group" aria-label={t("Show times in", "Xem theo giờ")}>
      {CLOCKS.map((c) => <button key={c.id} type="button" className={clock === c.id ? "on" : ""} aria-pressed={clock === c.id} onClick={() => chooseClock(c.id)}>{c.name}</button>)}
    </div>
  );
}

/** One of the two, with the time where that person lives. */
export function PersonNow({ library, person }: { library: Library; person: Person }) {
  const { zones } = usePlans(library), home = person.id === "chau" ? "vn" : "us", now = nowIn(zones[home]);
  return (
    <div className="person-now" title={`${person.name}: ${formatLong(now.date)}, ${now.time} (${clockOf(home).name})`}>
      <Avatar library={library} name={person.name} />
      <time>{now.time}</time>
      <small>{weekdayShort(now.date)}, {home === "vn" ? "VN" : t("US", "Mỹ")}</small>
    </div>
  );
}

export function WhoseFilter({ library, whose, onChange }: { library: Library; whose: Whose; onChange: (whose: Whose) => void }) {
  return (
    <div className="whose" role="group" aria-label={t("Whose plans to show", "Xem việc của ai")}>
        <button className={whose ? "" : "on"} aria-pressed={!whose} onClick={() => onChange("")}><span className="couple-faces">{PEOPLE.map((p) => <Avatar key={p.id} library={library} name={p.name} />)}</span><b>{t("Both", "Cả hai")}</b></button>
        {PEOPLE.map((p) => <button key={p.id} className={whose === p.id ? "on" : ""} aria-pressed={whose === p.id} aria-label={p.name} title={p.name} onClick={() => onChange(p.id)}><Avatar library={library} name={p.name} /><b>{p.name}</b></button>)}
    </div>
  );
}

/** The plans in a cell of the calendar: as many lines as there is room for, or only the faces. */
export function CellPlans({ library, plans, room }: { library: Library; plans: Plan[]; room: number }) {
  if (!plans.length) return null;
  const lines = plans.slice(0, room), more = plans.length - lines.length;
  const people = PEOPLE.filter((p) => plans.some((x) => x.person === p.id));
  const hidden = people.filter((p) => !lines.some((x) => x.person === p.id)); // so that nobody's plans go unseen
  return <>
    <span className={`cell-faces ${room > 0 ? "small-only" : ""}`} title={plans.map(planLabel).join("\n")}>{people.map((p) => <Avatar key={p.id} library={library} name={p.name} />)}</span>
    {lines.map((p, i) => (
      <span key={p.id} className={`cell-plan of-${p.person}`}>
        <Avatar library={library} name={nameOf(p.person)} /><Ticker title={planLabel(p)}>{p.time && <b>{p.time} </b>}{p.text}</Ticker>{more > 0 && i === lines.length - 1 && <>{hidden.map((x) => <Avatar key={x.id} library={library} name={x.name} />)}<em>+{more}</em></>}
      </span>
    ))}
  </>;
}

/** The same moment on the other clock, such as "VN 02:30 hôm sau". */
function otherTime(plan: Plan, clock: ClockId, zones: Record<ClockId, string>): string {
  const other = CLOCKS.find((c) => c.id !== clock)!, there = elsewhere(plan, zones[other.id]);
  return there ? `${other.short} ${there.time}${dayShift(there.days)}` : "";
}

type Draft = Pick<Plan, "date"> & Partial<Shown>;

function PlanDialog({ library, draft, onClose }: { library: Library; draft: Draft; onClose: () => void }) {
  const me = useProfile()?.id;
  const { clock: shown, zones } = usePlans(library);
  const [clock, setClock] = useState(shown); // the one the times below are read on
  const [plan, setPlan] = useState<Draft>({ person: me, text: "", ...draft });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (change: Partial<Draft>) => { setPlan({ ...plan, ...change }); setDirty(true); };
  const { source } = draft, { person, date, time, end } = plan, text = plan.text!.trim();
  const empty = !!time && end === time, overnight = !!time && !!end && end < time;
  const ready = !!text && !!person && isDateKey(date) && !empty;
  const zone = zones[clock];
  const other = CLOCKS.find((c) => c.id !== clock)!;
  const there = !isDateKey(date) ? "" : time ? otherTime({ ...plan, zone } as Plan, clock, zones) : `${other.short} ${formatLong(shownIn({ ...plan, zone } as Plan, zones[other.id], zone).date)}`;
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      onClose();
    } catch (e) {
      setError(toAppError(e).message);
      setBusy(false);
    }
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    // With the same day and time as before, they stay written as they were.
    const asBefore = source && clock === shown && date === draft.date && time === draft.time && end === draft.end;
    const when = asBefore ? source : { date, time, end, zone };
    const next: Plan = { id: draft.id ?? crypto.randomUUID(), person, date: when.date, ...(when.time && { time: when.time }), ...(when.time && when.end && { end: when.end }), ...(when.zone && { zone: when.zone }), text, createdAt: draft.createdAt ?? new Date().toISOString() };
    void run(() => savePlan(library, next, source, source ? "Edit plan" : "Add plan"));
  };
  const remove = () => {
    if (confirm(`${t("Delete this plan?", "Xóa việc này?")}\n\n${draft.text}`)) void run(() => library.changePlans(yearOf(source!.date), "Delete plan", (all) => all.filter((p) => p.id !== draft.id)));
  };
  const close = () => {
    if (!busy && (!dirty || confirm(t("Discard what you wrote? It is not saved yet.", "Bỏ phần bạn đang viết? Nội dung chưa được lưu.")))) onClose();
  };
  const title = draft.id ? t("Edit plan", "Sửa việc") : t("New plan", "Việc mới");
  return (
    <Dialog className="dialog plan-dialog" label={title} onClose={close}>
      <form noValidate onSubmit={save}>
        <h2>{title}</h2>
        <input className="field" value={plan.text} maxLength={300} disabled={busy} autoFocus={!matchMedia("(pointer: coarse)").matches} placeholder={t("What is there to do?", "Cần làm gì?")} aria-label={t("What is there to do?", "Cần làm gì?")} onChange={(e) => set({ text: e.target.value })} />
        <div className="people" role="group" aria-label={t("Who has to do it", "Ai làm việc này")}>
          {PEOPLE.map((p) => <button key={p.id} type="button" className={`person ${p.id === person ? "on" : ""}`} aria-pressed={p.id === person} disabled={busy} onClick={() => set({ person: p.id })}><Avatar library={library} name={p.name} />{p.name}</button>)}
        </div>
        <div className="plan-times">
          <label>{t("Day", "Ngày")}<input className="field" type="date" min="2026-01-01" value={date} disabled={busy} onChange={(e) => set({ date: e.target.value })} /></label>
          <label>{t("From", "Từ")}<input className="field" type="time" value={time ?? ""} disabled={busy} onChange={(e) => set({ time: e.target.value || undefined })} /></label>
          <label>{t("To", "Đến")}<input className="field" type="time" value={(time && end) ?? ""} disabled={busy || !time} onChange={(e) => set({ end: e.target.value || undefined })} /></label>
        </div>
        <div className="frame segments plan-clock" role="group" aria-label={t("Which country the day and times are for", "Ngày giờ này là của nước nào")}>
          {CLOCKS.map((c) => <button key={c.id} type="button" className={clock === c.id ? "on" : ""} aria-pressed={clock === c.id} disabled={busy} onClick={() => { setClock(c.id); setDirty(true); }}>{c.name}</button>)}
        </div>
        <p className="muted small">{empty ? <span className="error">{t("The start and the end are the same.", "Giờ bắt đầu và kết thúc đang giống nhau.")}</span>
          : !time ? <>{t("Without a time it is an all-day plan.", "Không chọn giờ thì là việc cả ngày.")}{there && ` ${t("It shows as", "Bên kia hiện là")} ${there}.`}</>
          : <>{there && `${t("That is", "Lúc đó là")} ${there}.`}{overnight && ` ${t("Ends the next day.", "Kết thúc vào hôm sau.")}`}</>}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-end">
          {draft.id && <button type="button" className="button first" disabled={busy} onClick={remove}><Icon name="trash" />{t("Delete", "Xóa")}</button>}
          <button type="button" className="button outline" disabled={busy} onClick={close}>{t("Cancel", "Hủy")}</button>
          <button className="button primary" disabled={!ready || busy}>{busy ? t("Saving…", "Đang lưu…") : t("Save", "Lưu")}</button>
        </div>
      </form>
    </Dialog>
  );
}

const DAY_STARTS = 7, DAY_ENDS = 22; // hours on show; more when a plan is earlier or later
const hour = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** A day as in a calendar: a column for each of the two, both on the clock that was chosen. */
export function DayPlans({ library, date }: { library: Library; date: DateKey }) {
  useLibrary(library);
  const { clock, zone, zones, plans: all, on } = usePlans(library);
  const [draft, setDraft] = useState<Draft | null>(null);
  const plans = plansOn(all, date), clockNow = nowIn(zone), now = clockNow.date === date ? minutesOf(clockNow.time) : undefined;
  const columns = PEOPLE.map((person) => {
    const own = plans.filter((p) => p.person === person.id);
    return { person, wholeDay: own.filter((p) => !p.time), blocks: blocksOf(own, date) };
  });
  const blocks = columns.flatMap((c) => c.blocks);
  const first = Math.min(DAY_STARTS, ...blocks.map((b) => Math.floor(b.from / 60))), last = Math.max(DAY_ENDS, ...blocks.map((b) => Math.ceil(b.to / 60)));
  const calendar = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const { ghost, handlers, wasDrag } = usePlanDrag(calendar, first, last, (plan, spot) => {
    const next = movedTo(plan, spot, zone);
    if (next.person === plan.person && next.time === plan.time && next.end === plan.end) return;
    setError("");
    savePlan(library, next, plan.source, "Move plan", true).catch((e) => setError(toAppError(e).message));
  });
  const moved = ghost && on(movedTo(ghost.plan, ghost.spot, zone));
  const open = (plan: Shown) => { if (!wasDrag()) setDraft(plan); };
  const eventClass = (p: Plan) => `event of-${p.person} ${ghost?.plan.id === p.id ? "leaving" : ""}`;
  const hours = Array.from({ length: last - first }, (_, i) => first + i);
  const add = (person?: Person["id"], time?: string) => setDraft({ date, ...(person && { person }), ...(time && { time }) });
  return (
    <>
    <ClockSwitch />
    <div className={`day-calendar ${ghost ? "dragging" : ""}`} ref={calendar}>
      <div className="day-row day-names"><span>{clockOf(clock).short}</span>{columns.map(({ person }) => <b key={person.id}><Avatar library={library} name={person.name} />{person.name}</b>)}</div>
      <div className="day-row whole-day"><span>{t("All day", "Cả ngày")}</span>
        {columns.map(({ person, wholeDay }) => (
          <div key={person.id} onClick={(e) => e.target === e.currentTarget && add(person.id)}>
            {wholeDay.map((p) => <button key={p.id} className={eventClass(p)} title={p.text} onClick={() => open(p)} {...handlers(p)}>{p.text}</button>)}
            {moved?.person === person.id && !moved.time && <div className={`event ghost of-${person.id}`}>{moved.text}</div>}
          </div>
        ))}
      </div>
      <div className="day-row day-hours" style={{ "--hours": hours.length } as CSSProperties}>
        <div className="hour-names">{hours.map((h) => <span key={h}>{hour(h)}</span>)}</div>
        {columns.map(({ person, blocks }) => (
          <div key={person.id} className="day-column">
            {hours.map((h) => <i key={h} title={`${person.name}, ${hour(h)}`} onClick={() => add(person.id, hour(h))} />)}
            {blocks.map(({ plan, from, to, lane, lanes }) => {
              const there = otherTime(plan, clock, zones), late = fromLastNight(plan, date), // its start is on the day before, so it is moved there
                when = `${plan.time}${plan.end ? `–${plan.end}` : ""}`;
              return (
                <button key={plan.id} className={`${eventClass(plan)} ${to - from >= 90 ? "tall" : ""}`} title={[plan.text, when, there].filter(Boolean).join("\n")} onClick={() => (late ? setDraft(plan) : open(plan))} {...(!late && handlers(plan))}
                  style={{ "--from": from / 60 - first, "--long": (to - from) / 60, left: `${(lane / lanes) * 100}%`, width: `calc(${100 / lanes}% - 3px)` } as CSSProperties}>
                  <b>{plan.text}</b><small>{when}{there && ` · ${there}`}</small>{!late && <i className="edge" />}
                </button>
              );
            })}
            {moved?.person === person.id && blocksOf([moved], date).map(({ from, to }) => (
              <div key="ghost" className={`event ghost of-${person.id}`} style={{ "--from": from / 60 - first, "--long": (to - from) / 60 } as CSSProperties}>
                <b>{moved.text}</b><small>{moved.time}{moved.end && `–${moved.end}`}{otherTime(moved, clock, zones) && ` · ${otherTime(moved, clock, zones)}`}</small>
              </div>
            ))}
            {now !== undefined && now >= first * 60 && now <= last * 60 && <hr style={{ "--from": now / 60 - first } as CSSProperties} />}
          </div>
        ))}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button outline plan-add" onClick={() => add()}><Icon name="plus" />{t("Add a plan", "Thêm việc")}</button>
      {draft && <PlanDialog library={library} draft={draft} onClose={() => setDraft(null)} />}
    </div>
    </>
  );
}

const OPEN = "memories.day-plans";
/** The calendar of a day as a part that opens and closes. The browser remembers which. A past day without plans has none. */
export function PlansSection({ library, date }: { library: Library; date: DateKey }) {
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN) === "open");
  const { plans: all, today } = usePlans(library), plans = plansOn(all, date);
  const toggle = () => {
    localStorage.setItem(OPEN, open ? "closed" : "open");
    setOpen(!open);
  };
  if (date < today && !plans.length) return null;
  return (
    <section>
      <h3><button aria-expanded={open} onClick={toggle}>
        <span className="plans-title">{t("Plans of the day", "Lịch trong ngày")}{plans.length > 0 && <em>{plans.length}</em>}{PEOPLE.filter((p) => plans.some((x) => x.person === p.id)).map((p) => <Avatar key={p.id} library={library} name={p.name} />)}</span>
        <Icon name="down" />
      </button></h3>
      {open && <DayPlans library={library} date={date} />}
    </section>
  );
}

/** A day without photos: its calendar, and the way to add photos. */
export function DaySheet({ library, date, onAddPhotos, onClose }: { library: Library; date: DateKey; onAddPhotos: () => void; onClose: () => void }) {
  const lunar = toLunar(yearOf(date), monthOf(date), dayOf(date)), holidays = holidaysOn(date);
  return (
    <Dialog className="dialog day-sheet" label={`${weekday(date)}, ${formatDate(date)}`} onClose={onClose}>
      <h2>{weekday(date)}, {formatDate(date)}</h2>
      <p className="muted sheet-about">{t("Lunar ", "")}{lunar.day}/{lunar.month}{t("", " âm lịch")}{holidays.map((h) => <HolidayName key={h.name} holiday={h} />)}</p>
      <DayPlans library={library} date={date} />
      <div className="dialog-end sheet-end">
        <button type="button" className="button first" onClick={onAddPhotos}><Icon name="plus" />{t("Add photos", "Thêm hình")}</button>
        <button type="button" className="button" onClick={onClose}>{t("Close", "Đóng")}</button>
      </div>
    </Dialog>
  );
}
