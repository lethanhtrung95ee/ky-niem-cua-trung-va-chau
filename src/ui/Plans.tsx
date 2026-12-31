import { type FormEvent, useRef, useState } from "react";
import { type DateKey, dayOf, formatDate, isDateKey, monthOf, weekday, yearOf } from "../lib/dates.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { t } from "../lib/lang.ts";
import { toLunar } from "../lib/lunar.ts";
import { dayShift, elsewhere, type Plan, zoneOf } from "../lib/plans.ts";
import { PEOPLE, type Person, useProfile } from "../lib/profile.ts";
import { type Library, useLibrary } from "../library.ts";
import { toAppError } from "../storage/errors.ts";
import { Dialog, HolidayName, Icon, Ticker } from "./bits.tsx";
import { Avatar } from "./Profile.tsx";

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
  const first = [...plans.filter((p) => !p.done), ...plans.filter((p) => p.done)];
  const lines = first.slice(0, room), more = plans.length - lines.length;
  const people = PEOPLE.filter((p) => plans.some((x) => x.person === p.id));
  const hidden = people.filter((p) => !lines.some((x) => x.person === p.id)); // so that nobody's plans go unseen
  return <>
    <span className={`cell-faces ${room > 0 ? "small-only" : ""}`} title={plans.map(planLabel).join("\n")}>{people.map((p) => <Avatar key={p.id} library={library} name={p.name} />)}</span>
    {lines.map((p, i) => (
      <span key={p.id} className={`cell-plan ${p.done ? "done" : ""}`}>
        <Avatar library={library} name={nameOf(p.person)} /><Ticker title={planLabel(p)}>{p.time && <b>{p.time} </b>}{p.text}</Ticker>{more > 0 && i === lines.length - 1 && <>{hidden.map((x) => <Avatar key={x.id} library={library} name={x.name} />)}<em>+{more}</em></>}
      </span>
    ))}
  </>;
}

interface FormProps { library: Library; date: DateKey; plan?: Plan; onDirty: (dirty: boolean) => void; onClose: () => void }

function PlanForm({ library, date, plan, onDirty, onClose }: FormProps) {
  const profile = useProfile();
  const [person, setPerson] = useState(plan?.person ?? profile?.id);
  const [text, setText] = useState(plan?.text ?? "");
  const [time, setTime] = useState(plan?.time ?? "");
  const [day, setDay] = useState<string>(date);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = !!text.trim() && !!person && isDateKey(day);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    const zone = plan?.person === person && plan.zone ? plan.zone : zoneOf(person, profile?.id, library.allPlans());
    const next: Plan = { id: plan?.id ?? crypto.randomUUID(), person, date: day, ...(time && { time }), ...(zone && { zone }), text: text.trim(), ...(plan?.done && { done: true }), createdAt: plan?.createdAt ?? new Date().toISOString() };
    setBusy(true);
    setError("");
    try {
      await library.changePlans(yearOf(day), plan ? "Edit plan" : "Add plan", (all) => [...all.filter((p) => p.id !== next.id), next]);
      // Another year is another repository: it is only taken away here once it is safe there.
      if (yearOf(day) !== yearOf(date)) await library.changePlans(yearOf(date), "Move plan to another year", (all) => all.filter((p) => p.id !== next.id));
      onDirty(false);
      onClose();
    } catch (x) {
      setError(toAppError(x).message);
      setBusy(false);
    }
  };
  return (
    <form noValidate className="plan-form" onSubmit={save}>
      <input className="field" value={text} maxLength={300} disabled={busy} autoFocus={!matchMedia("(pointer: coarse)").matches} placeholder={t("What is there to do?", "Cần làm gì?")} aria-label={t("What is there to do?", "Cần làm gì?")} onChange={(e) => { setText(e.target.value); onDirty(true); }} />
      <div className="plan-options">
        <div className="people" role="group" aria-label={t("Who has to do it", "Ai làm việc này")}>
          {PEOPLE.map((p) => <button key={p.id} type="button" className={`person ${p.id === person ? "on" : ""}`} aria-pressed={p.id === person} disabled={busy} onClick={() => setPerson(p.id)}><Avatar library={library} name={p.name} />{p.name}</button>)}
        </div>
        <label>{person ? t(`Time where ${nameOf(person)} is`, `Giờ bên ${nameOf(person)}`) : t("Time", "Giờ")}<input className="field" type="time" value={time} disabled={busy} onChange={(e) => { setTime(e.target.value); onDirty(true); }} /></label>
        {plan && <label>{t("Day", "Ngày")}<input className="field" type="date" min="2026-01-01" value={day} disabled={busy} onChange={(e) => { setDay(e.target.value); onDirty(true); }} /></label>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-end">
        <button type="button" className="button outline" disabled={busy} onClick={() => { onDirty(false); onClose(); }}>{t("Cancel", "Hủy")}</button>
        <button className="button primary" disabled={!ready || busy}>{busy ? t("Saving…", "Đang lưu…") : t("Save", "Lưu")}</button>
      </div>
    </form>
  );
}

/** What each of the two has to do on a day, one under the other. */
export function DayPlans({ library, date, writing = false, onDirty }: { library: Library; date: DateKey; writing?: boolean; onDirty: (dirty: boolean) => void }) {
  useLibrary(library);
  const me = useProfile()?.id;
  const [open, setOpen] = useState(writing ? "new" : ""); // the plan being written, by id
  const [error, setError] = useState("");
  const all = library.allPlans(), plans = all.filter((p) => p.date === date);
  const change = (message: string, edit: (plans: Plan[]) => Plan[]) => {
    setError("");
    library.changePlans(yearOf(date), message, edit, true).catch((e) => setError(toAppError(e).message));
  };
  const tick = (plan: Plan) => change(plan.done ? "Reopen plan" : "Finish plan", (list) => list.map((p) => {
    if (p.id !== plan.id) return p;
    const { done, ...rest } = p;
    return plan.done ? rest : { ...rest, done: true };
  }));
  const remove = (plan: Plan) => {
    if (confirm(`${t("Delete this plan?", "Xóa việc này?")}\n\n${plan.text}`)) change("Delete plan", (list) => list.filter((p) => p.id !== plan.id));
  };
  /** The same moment for the other one of the two. */
  const otherTime = (plan: Plan) => {
    const other = PEOPLE.find((p) => p.id !== plan.person)!, there = elsewhere(plan, zoneOf(other.id, me, all));
    return there && `${t(`${there.time}${dayShift(there.days)} for ${other.name}`, `bên ${other.name} là ${there.time}${dayShift(there.days)}`)}`;
  };
  return (
    <div className="day-plans">
      {PEOPLE.map((person) => {
        const own = plans.filter((p) => p.person === person.id);
        return (
          <section key={person.id} aria-label={person.name}>
            <h4><Avatar library={library} name={person.name} />{person.name}{!own.length && <span>{t("nothing planned", "chưa có việc gì")}</span>}</h4>
            {own.map((p) => open === p.id
              ? <PlanForm key={p.id} library={library} date={date} plan={p} onDirty={onDirty} onClose={() => setOpen("")} />
              : <div key={p.id} className={`plan ${p.done ? "done" : ""}`}>
                <button className="tick" role="checkbox" aria-checked={!!p.done} aria-label={`${t("Done", "Xong")}: ${p.text}`} title={p.done ? t("Not done yet", "Chưa xong") : t("Done", "Đánh dấu xong")} onClick={() => tick(p)}>{p.done && <Icon name="check" />}</button>
                <div><p>{p.text}</p>{p.time && <small><b>{p.time}</b>{otherTime(p) && ` · ${otherTime(p)}`}</small>}</div>
                <span>
                  <button aria-label={t("Edit plan", "Sửa việc")} title={t("Edit", "Sửa")} disabled={!!open} onClick={() => setOpen(p.id)}><Icon name="pencil" /></button>
                  <button aria-label={t("Delete plan", "Xóa việc")} title={t("Delete", "Xóa")} onClick={() => remove(p)}><Icon name="trash" /></button>
                </span>
              </div>)}
          </section>
        );
      })}
      {error && <p className="error" role="alert">{error}</p>}
      {open === "new" ? <PlanForm library={library} date={date} onDirty={onDirty} onClose={() => setOpen("")} />
        : !open && <button className="button outline plan-add" onClick={() => setOpen("new")}><Icon name="plus" />{t("Add a plan", "Thêm việc")}</button>}
    </div>
  );
}

/** A day without photos: what there is to do, and the way to add photos. */
export function DaySheet({ library, date, onAddPhotos, onClose }: { library: Library; date: DateKey; onAddPhotos: () => void; onClose: () => void }) {
  const dirty = useRef(false);
  const leave = (then: () => void) => {
    if (!dirty.current || confirm(t("Discard what you wrote? It is not saved yet.", "Bỏ phần bạn đang viết? Nội dung chưa được lưu."))) then();
  };
  const lunar = toLunar(yearOf(date), monthOf(date), dayOf(date)), holidays = holidaysOn(date);
  const [empty] = useState(() => !library.allPlans().some((p) => p.date === date));
  return (
    <Dialog className="dialog day-sheet" label={`${weekday(date)}, ${formatDate(date)}`} onClose={() => leave(onClose)}>
      <h2>{weekday(date)}, {formatDate(date)}</h2>
      <p className="muted">{t("Lunar ", "")}{lunar.day}/{lunar.month}{t("", " âm lịch")}</p>
      {holidays.length > 0 && <p className="date-holidays">{holidays.map((h) => <HolidayName key={h.name} holiday={h} />)}</p>}
      <DayPlans library={library} date={date} writing={empty} onDirty={(d) => { dirty.current = d; }} />
      <div className="dialog-end sheet-end">
        <button type="button" className="button first" onClick={() => leave(onAddPhotos)}><Icon name="plus" />{t("Add photos", "Thêm hình")}</button>
        <button type="button" className="button" onClick={() => leave(onClose)}>{t("Close", "Đóng")}</button>
      </div>
    </Dialog>
  );
}
