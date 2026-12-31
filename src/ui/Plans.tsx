import { type CSSProperties, type FormEvent, useEffect, useRef, useState } from "react";
import { type DateKey, dayOf, formatDate, isDateKey, monthOf, weekday, yearOf } from "../lib/dates.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { t } from "../lib/lang.ts";
import { toLunar } from "../lib/lunar.ts";
import { blocksOf, dayShift, elsewhere, movedTo, nowIn, type Plan, zoneOf } from "../lib/plans.ts";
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

export function WhoseFilter({ library, whose, onChange }: { library: Library; whose: Whose; onChange: (whose: Whose) => void }) {
  return (
    <div className="whose" role="group" aria-label={t("Whose plans to show", "Xem việc của ai")}>
      <span>{t("Plans of", "Việc của")}</span>
      <div className="frame segments">
        <button className={whose ? "" : "on"} aria-pressed={!whose} onClick={() => onChange("")}>{t("Both", "Cả hai")}</button>
        {PEOPLE.map((p) => <button key={p.id} className={whose === p.id ? "on" : ""} aria-pressed={whose === p.id} aria-label={p.name} title={p.name} onClick={() => onChange(p.id)}><Avatar library={library} name={p.name} /><b>{p.name}</b></button>)}
      </div>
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

/** The same moment for the other one of the two, such as "Châu 02:30 hôm sau". */
function otherTime(library: Library, plan: Plan, me: Person["id"] | undefined): string {
  const other = PEOPLE.find((p) => p.id !== plan.person)!, there = elsewhere(plan, zoneOf(other.id, me, library.allPlans()));
  return there ? `${other.name} ${there.time}${dayShift(there.days)}` : "";
}

type Draft = Pick<Plan, "date"> & Partial<Plan>;

function PlanDialog({ library, draft, onClose }: { library: Library; draft: Draft; onClose: () => void }) {
  const me = useProfile()?.id;
  const [plan, setPlan] = useState<Draft>({ person: me, text: "", ...draft });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (change: Partial<Draft>) => { setPlan({ ...plan, ...change }); setDirty(true); };
  const { person, date, time, end } = plan, text = plan.text!.trim();
  const backwards = !!time && !!end && end <= time;
  const ready = !!text && !!person && isDateKey(date) && !backwards;
  const zone = person && (draft.person === person && draft.zone ? draft.zone : zoneOf(person, me, library.allPlans()));
  const there = ready || time && person ? otherTime(library, { ...plan, zone } as Plan, me) : "";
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
    const next: Plan = { id: draft.id ?? crypto.randomUUID(), person, date, ...(time && { time }), ...(time && end && { end }), ...(zone && { zone }), text, createdAt: draft.createdAt ?? new Date().toISOString() };
    void run(async () => {
      await library.changePlans(yearOf(date), draft.id ? "Edit plan" : "Add plan", (all) => [...all.filter((p) => p.id !== next.id), next]);
      // Another year is another repository: it is only taken away here once it is safe there.
      if (yearOf(date) !== yearOf(draft.date)) await library.changePlans(yearOf(draft.date), "Move plan to another year", (all) => all.filter((p) => p.id !== next.id));
    });
  };
  const remove = () => {
    if (confirm(`${t("Delete this plan?", "Xóa việc này?")}\n\n${draft.text}`)) void run(() => library.changePlans(yearOf(draft.date), "Delete plan", (all) => all.filter((p) => p.id !== draft.id)));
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
        <p className="muted small">{backwards ? <span className="error">{t("The end has to be after the start.", "Giờ kết thúc phải sau giờ bắt đầu.")}</span>
          : !time ? t("Without a time it is an all-day plan.", "Không chọn giờ thì là việc cả ngày.")
          : <>{person && t(`Time where ${nameOf(person)} is.`, `Theo giờ bên ${nameOf(person)}.`)}{there && ` ${t("That is", "Lúc đó bên")} ${there}.`}</>}</p>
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

/** A day as in a calendar: a column for each of the two, in the time of where that person is. */
export function DayPlans({ library, date }: { library: Library; date: DateKey }) {
  useLibrary(library);
  const me = useProfile()?.id;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 60_000); // moves the line of now
    return () => clearInterval(timer);
  }, []);
  const all = library.allPlans(), plans = all.filter((p) => p.date === date);
  const columns = PEOPLE.map((person) => {
    const own = plans.filter((p) => p.person === person.id), now = nowIn(zoneOf(person.id, me, all));
    return { person, wholeDay: own.filter((p) => !p.time), blocks: blocksOf(own), now: now?.date === date ? now.minutes : undefined };
  });
  const blocks = columns.flatMap((c) => c.blocks);
  const first = Math.min(DAY_STARTS, ...blocks.map((b) => Math.floor(b.from / 60))), last = Math.max(DAY_ENDS, ...blocks.map((b) => Math.ceil(b.to / 60)));
  const calendar = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const { ghost, handlers, wasDrag } = usePlanDrag(calendar, first, last, (plan, spot) => {
    const next = movedTo(plan, spot, zoneOf(spot.person, me, all));
    if (next.person === plan.person && next.time === plan.time && next.end === plan.end) return;
    setError("");
    library.changePlans(yearOf(date), "Move plan", (list) => list.map((p) => (p.id === plan.id ? next : p)), true).catch((e) => setError(toAppError(e).message));
  });
  const moved = ghost && movedTo(ghost.plan, ghost.spot, zoneOf(ghost.spot.person, me, all));
  const open = (plan: Plan) => { if (!wasDrag()) setDraft(plan); };
  const eventClass = (p: Plan) => `event of-${p.person} ${ghost?.plan.id === p.id ? "leaving" : ""}`;
  const hours = Array.from({ length: last - first }, (_, i) => first + i);
  const add = (person?: Person["id"], time?: string) => setDraft({ date, ...(person && { person }), ...(time && { time }) });
  return (
    <div className={`day-calendar ${ghost ? "dragging" : ""}`} ref={calendar}>
      <div className="day-row day-names"><span />{columns.map(({ person }) => <b key={person.id}><Avatar library={library} name={person.name} />{person.name}</b>)}</div>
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
        {columns.map(({ person, blocks, now }) => (
          <div key={person.id} className="day-column">
            {hours.map((h) => <i key={h} title={`${person.name}, ${hour(h)}`} onClick={() => add(person.id, hour(h))} />)}
            {blocks.map(({ plan, from, to, lane, lanes }) => {
              const there = otherTime(library, plan, me), when = `${plan.time}${plan.end ? `–${plan.end}` : ""}`;
              return (
                <button key={plan.id} className={`${eventClass(plan)} ${to - from >= 90 ? "tall" : ""}`} title={[plan.text, when, there].filter(Boolean).join("\n")} onClick={() => open(plan)} {...handlers(plan)}
                  style={{ "--from": from / 60 - first, "--long": (to - from) / 60, left: `${(lane / lanes) * 100}%`, width: `calc(${100 / lanes}% - 3px)` } as CSSProperties}>
                  <b>{plan.text}</b><small>{when}{there && ` · ${there}`}</small><i className="edge" />
                </button>
              );
            })}
            {moved?.person === person.id && blocksOf([moved]).map(({ from, to }) => (
              <div key="ghost" className={`event ghost of-${person.id}`} style={{ "--from": from / 60 - first, "--long": (to - from) / 60 } as CSSProperties}>
                <b>{moved.text}</b><small>{moved.time}{moved.end && `–${moved.end}`}{otherTime(library, moved, me) && ` · ${otherTime(library, moved, me)}`}</small>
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
  );
}

const OPEN = "memories.day-plans";
/** The calendar of a day as a part that opens and closes. The browser remembers which. */
export function PlansSection({ library, date }: { library: Library; date: DateKey }) {
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN) === "open");
  const plans = library.allPlans().filter((p) => p.date === date);
  const toggle = () => {
    localStorage.setItem(OPEN, open ? "closed" : "open");
    setOpen(!open);
  };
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
