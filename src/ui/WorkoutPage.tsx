import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { addDays, dayOf, type DateKey, formatDate, formatLong, formatShort, today as todayKey, weekday } from "../lib/dates.ts";
import { lang, t } from "../lib/lang.ts";
import { type Bar, barOf, type BarWeights, baseOf, bestOf, daysOfWeek, type Exercise, historyOf, isWarmUp, kindOf, KG_PER_LB, loadOf, setsOf, type TrainingLog, USUAL_BARS, weekOf, type Workout } from "../lib/workouts.ts";
import { muscleName } from "../lib/muscles.ts";
import type { Library } from "../library.ts";
import { Dialog, Icon } from "./bits.tsx";
import { External } from "./Problem.tsx";
import { formatNumber, inUnit, type Unit, useChoices, useWorkouts, type WorkoutView } from "./useWorkouts.ts";

const BodyPage = lazy(() => import("./BodyPage.tsx")); // its shapes are only loaded when asked for

const minutes = (seconds: number) => {
  const m = Math.round(seconds / 60);
  return m < 60 ? t(`${m} min`, `${m} phút`) : t(`${Math.floor(m / 60)} h ${m % 60} min`, `${Math.floor(m / 60)} giờ ${m % 60} phút`);
};
const sets = (n: number) => t(`${n} set${n === 1 ? "" : "s"}`, `${n} set`);
const BARS: [Bar, string][] = [
  ["straight", t("Straight barbell", "Đòn thẳng")], ["smith", t("Smith machine", "Đòn máy Smith")], ["trap", "Trap bar"], ["ez", t("EZ bar", "Đòn EZ")],
];

export function WorkoutPage({ library, view, onView }: { library: Library; view: WorkoutView; onView: (view: WorkoutView) => void }) {
  const { log, problem, busy, look } = useWorkouts(library);
  const [{ unit, bars, muscles, target }, choose] = useChoices();
  const today = todayKey();
  const latest = log?.workouts.at(-1);
  const [week, setWeek] = useState<DateKey>();
  const [day, setDay] = useState<DateKey>();
  const [exercise, setExercise] = useState<string>();
  const monday = week ?? weekOf(latest?.date ?? today), first = log?.workouts[0]?.date;
  const inWeek = log?.workouts.filter((w) => weekOf(w.date) === monday) ?? [];
  const shownDay = day && weekOf(day) === monday ? day : inWeek.at(-1)?.date;
  const shown = inWeek.filter((w) => w.date === shownDay);
  const goWeek = (to: DateKey) => {
    setWeek(to);
    setDay(undefined);
  };
  useEffect(() => void scrollTo(0, 0), [view]); // some browsers return a promise here, which is no clean-up

  return (
    <div className="workout">
      <header className="workout-top">
        <button className="button back" onClick={() => onView(view === "body" ? "workout" : "")}><Icon name="left" />{view === "body" ? "Workout" : t("Memories", "Kỷ niệm")}</button>
        <h1>{view === "body" ? t("Body", "Cơ thể") : "Workout"}</h1>
        <div className="workout-tools">
          {view === "workout" && latest && <button className="button outline" onClick={() => onView("body")}>{t("Body", "Cơ thể")}</button>}
          <div className="clocks" role="group" aria-label={t("Unit", "Đơn vị")}>
            {(["kg", "lb"] as const).map((u) => <button key={u} className={unit === u ? "on" : ""} aria-pressed={unit === u} onClick={() => choose({ unit: u })}>{u}</button>)}
          </div>
          {log && <BarPanel log={log} bars={bars} unit={unit} onChange={(next) => choose({ bars: next })} />}
        </div>
      </header>
      {problem && (problem.kind === "missing-repo" ? <NoAccess onRetry={look} /> : <div className="notice" role="alert"><p>{problem.message}</p><button className="button outline" onClick={look}>{t("Try again", "Thử lại")}</button></div>)}
      {!log && !problem && <p className="workout-empty">{t("Reading your training…", "Đang đọc dữ liệu tập…")}</p>}
      {log && !latest && !problem && !busy && <p className="workout-empty">{t("No workouts yet. Send an export from MacroFactor with the Shortcut and it shows up here.", "Chưa có buổi tập nào. Gửi file export từ MacroFactor bằng Shortcut là hiện ở đây.")}</p>}
      {log && latest && view === "body" && <Suspense fallback={<p className="workout-empty">{t("Opening…", "Đang mở…")}</p>}><BodyPage log={log} bars={bars} unit={unit} muscles={muscles} onMuscles={(next) => choose({ muscles: next })} target={target} onTarget={(next) => choose({ target: next })} onExercise={setExercise} /></Suspense>}
      {log && latest && view === "workout" && <>
        <WeekHead log={log} monday={monday} workouts={inWeek} onWeek={goWeek} last={weekOf(today > latest.date ? today : latest.date)} first={weekOf(first!)} />
        <div className="week-days">
          {daysOfWeek(monday).map((date) => <DayTile key={date} date={date} workouts={inWeek.filter((w) => w.date === date)} on={date === shownDay} today={today} onPick={() => setDay(date)} />)}
        </div>
        <div className="workout-body">
          <div>
            {shown.map((w, i) => <Session key={i} log={log} workout={w} bars={bars} unit={unit} onExercise={setExercise} />)}
            {!shown.length && <p className="workout-empty">{t("No workouts this week.", "Tuần này chưa có buổi tập nào.")}</p>}
          </div>
          <aside>
            <Weeks log={log} monday={monday} onWeek={goWeek} />
            <Muscles log={log} monday={monday} />
          </aside>
        </div>
        <p className="workout-source">{t("From the MacroFactor export of", "Theo file export MacroFactor lúc")} {exportTime(log.exportedAt)}{busy && ` · ${t("looking for a newer one…", "đang tìm file mới hơn…")}`}</p>
      </>}
      {log && exercise && <History log={log} name={exercise} bars={bars} unit={unit} onClose={() => setExercise(undefined)} />}
    </div>
  );
}

const exportTime = (name: string) => {
  const m = /^(\d{4}-\d\d-\d\d)_(\d\d)-(\d\d)/.exec(name);
  return m ? `${m[2]}:${m[3]}, ${formatDate(m[1])}` : name;
};

function NoAccess({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="notice column" role="status">
      <p>{t("The token in this browser cannot open fitness-data yet. To let it:", "Token trong trình duyệt này chưa mở được repo fitness-data. Cách cấp quyền:")}</p>
      <ol>
        <li>{t("Open the ", "Mở ")}<External href="https://github.com/settings/personal-access-tokens">{t("token page", "trang token")}</External>{t(", choose the token you use here and press Edit.", ", chọn token đang dùng ở đây rồi bấm Edit.")}</li>
        <li>{t("Under Repository access, add fitness-data, then press Update. The token itself stays the same.", "Ở mục Repository access, thêm fitness-data rồi bấm Update. Mã token giữ nguyên, không cần dán lại.")}</li>
      </ol>
      <button className="button outline" onClick={onRetry}>{t("Check again", "Kiểm tra lại")}</button>
    </div>
  );
}

// --- The week ---

function WeekHead({ log, monday, first, last, workouts, onWeek }: { log: TrainingLog; monday: DateKey; first: DateKey; last: DateKey; workouts: Workout[]; onWeek: (monday: DateKey) => void }) {
  const before = log.workouts.filter((w) => weekOf(w.date) === addDays(monday, -7));
  const total = (list: Workout[]) => ({ count: list.length, seconds: list.reduce((n, w) => n + w.seconds, 0), sets: list.reduce((n, w) => n + setsOf(w), 0) });
  const now = total(workouts), then = total(before), sunday = addDays(monday, 6);
  const fact = (name: string, value: string, old: string) => <div><dt>{name}</dt><dd>{value}</dd>{then.count > 0 && <small>{t("last week", "tuần trước")} {old}</small>}</div>;
  return (
    <section className="week-head">
      <div className="week-name">
        <button className="arrow" disabled={monday <= first} aria-label={t("Previous week", "Tuần trước")} title={t("Previous week", "Tuần trước")} onClick={() => onWeek(addDays(monday, -7))}><Icon name="left" /></button>
        <h2>{formatShort(monday)} – {formatShort(sunday)}</h2>
        <button className="arrow" disabled={monday >= last} aria-label={t("Next week", "Tuần sau")} title={t("Next week", "Tuần sau")} onClick={() => onWeek(addDays(monday, 7))}><Icon name="right" /></button>
      </div>
      <dl>
        {fact(t("Workouts", "Buổi tập"), `${now.count}`, `${then.count}`)}
        {fact(t("Time", "Thời gian"), minutes(now.seconds), minutes(then.seconds))}
        {fact("Set", `${now.sets}`, `${then.sets}`)}
      </dl>
    </section>
  );
}

function DayTile({ date, workouts, on, today, onPick }: { date: DateKey; workouts: Workout[]; on: boolean; today: DateKey; onPick: () => void }) {
  const head = <span className="week-date"><b>{dayOf(date)}</b>{weekday(date)}</span>;
  if (!workouts.length) return <div className={`week-day rest ${date === today ? "now" : ""}`}>{head}<small>{date < today ? t("Rest", "Nghỉ") : date === today ? t("Today", "Hôm nay") : ""}</small></div>;
  return (
    <button className={`week-day ${kindOf(workouts[0].name)} ${on ? "on" : ""} ${date === today ? "now" : ""}`} aria-pressed={on} onClick={onPick}>
      {head}
      <strong>{workouts.map((w) => w.name).join(" + ")}</strong>
      <small><span>{minutes(workouts.reduce((n, w) => n + w.seconds, 0))}</span><span>{sets(workouts.reduce((n, w) => n + setsOf(w), 0))}</span></small>
    </button>
  );
}

// --- One workout ---

function Session({ log, workout, bars, unit, onExercise }: { log: TrainingLog; workout: Workout; bars: BarWeights; unit: Unit; onExercise: (name: string) => void }) {
  const withBar = workout.exercises.some((e) => baseOf(e, bars) > 0);
  return (
    <section className={`session ${kindOf(workout.name)}`}>
      <div className="session-head">
        <h2>{workout.name}</h2>
        <p>{formatLong(workout.date)}</p>
        {withBar && <p className="ladder-key"><i /> {t("plates", "bánh tạ")} <i className="bar" /> {t("bar or machine", "thanh đòn, máy")}</p>}
      </div>
      <div className="exercises">{workout.exercises.map((e) => <ExerciseCard key={e.name} log={log} date={workout.date} exercise={e} bars={bars} unit={unit} onOpen={() => onExercise(e.name)} />)}</div>
    </section>
  );
}

const show = (kg: number, unit: Unit) => formatNumber(inUnit(kg, unit));
const inWords = (load: number | undefined, unit: Unit) => (load === undefined ? t("Body weight", "Tạ người") : `${show(load, unit)} ${unit}`);

function ExerciseCard({ log, date, exercise, bars, unit, onOpen }: { log: TrainingLog; date: DateKey; exercise: Exercise; bars: BarWeights; unit: Unit; onOpen: () => void }) {
  const base = baseOf(exercise, bars), best = bestOf(exercise, bars);
  const earlier = historyOf(log, exercise.name).filter((h) => h.date < date).at(-1), old = earlier && bestOf(earlier.exercise, bars);
  const body = exercise.sets.every((s) => s.weight === undefined);
  // Body weight is not known, so those sets are as high as their repetitions.
  const size = (i: number) => (body ? exercise.sets[i].reps : loadOf(exercise, exercise.sets[i], bars)) ?? 0;
  const top = Math.max(...exercise.sets.map((_, i) => size(i)), 1e-9);
  const change = old && (body ? best.reps - old.reps : inUnit((best.load ?? 0) - (old.load ?? 0), unit));
  return (
    <article className="exercise">
      <h3><button onClick={onOpen} title={t("See every time", "Xem các lần đã tập")}>{exercise.name}<Icon name="right" /></button></h3>
      <p>
        {body ? t("Body weight", "Tạ người") : base > 0 ? `${barOf(exercise.name) && exercise.base === undefined ? t("bar", "đòn") : t("machine", "máy")} ${show(base, unit)} ${unit}` : ""}
        {change !== undefined && Math.abs(change) >= 0.05 && <b className={change > 0 ? "up" : "down"}>{change > 0 ? "↑" : "↓"} {formatNumber(Math.abs(change))} {body ? "reps" : unit} {t("since", "so với")} {formatShort(earlier!.date)}</b>}
      </p>
      <ol className="ladder">
        {exercise.sets.map((s, i) => {
          const load = loadOf(exercise, s, bars), label = `${t("Set", "Set")} ${i + 1}: ${inWords(load, unit)}, ${formatNumber(s.reps ?? 0)} reps${s.rir === undefined ? "" : `, RIR ${s.rir}`}`;
          return (
            <li key={i} className={isWarmUp(s) ? "warm" : ""} title={label} aria-label={label}>
              <span className="ladder-space"><b>{load === undefined ? "" : show(load, unit)}</b>
                <span className="ladder-bar" style={{ height: `${(size(i) / top) * 100}%` }}>
                  {(body || (s.weight ?? 0) > 0) && <i style={{ flexGrow: body ? 1 : s.weight }} />}
                  {!body && base > 0 && <i className="bar" style={{ flexGrow: base }} />}
                </span>
              </span>
              <span className="reps">× {formatNumber(s.reps ?? 0)}</span>
              {s.rir !== undefined && <small>RIR {s.rir}</small>}
            </li>
          );
        })}
      </ol>
    </article>
  );
}

// --- Beside it ---

function Weeks({ log, monday, onWeek }: { log: TrainingLog; monday: DateKey; onWeek: (monday: DateKey) => void }) {
  const counts = new Map<DateKey, number>();
  for (const w of log.workouts) counts.set(weekOf(w.date), (counts.get(weekOf(w.date)) ?? 0) + setsOf(w));
  const first = [...counts.keys()][0], last = [...counts.keys()].at(-1)!, weeks: DateKey[] = [];
  for (let w = last; w >= first && weeks.length < 12; w = addDays(w, -7)) weeks.unshift(w);
  if (weeks.length < 3) return null; // the line above already says it all
  const top = Math.max(...weeks.map((w) => counts.get(w) ?? 0));
  return (
    <section>
      <h2>{t("Sets a week", "Số set mỗi tuần")}</h2>
      <div className="weeks">
        {weeks.map((w) => {
          const n = counts.get(w) ?? 0, label = `${formatShort(w)} – ${formatShort(addDays(w, 6))}: ${sets(n)}`;
          return <button key={w} className={w === monday ? "on" : ""} aria-pressed={w === monday} aria-label={label} title={label} onClick={() => onWeek(w)}>{(w === monday || n === top) && <b>{n}</b>}<i style={{ height: `${(n / top) * 100}%` }} /></button>;
        })}
      </div>
      <div className="weeks-ends"><span>{formatShort(weeks[0])}</span><span>{formatShort(weeks.at(-1)!)}</span></div>
    </section>
  );
}

function Muscles({ log, monday }: { log: TrainingLog; monday: DateKey }) {
  const [all, setAll] = useState(false);
  const sums = new Map<string, number>();
  for (const date of daysOfWeek(monday)) for (const [muscle, n] of log.muscles.get(date) ?? []) sums.set(muscle, (sums.get(muscle) ?? 0) + n);
  const list = [...sums].sort((a, b) => b[1] - a[1]), top = list[0]?.[1] ?? 1;
  if (!list.length) return null;
  return (
    <section>
      <h2>{t("Muscles this week", "Nhóm cơ trong tuần")}</h2>
      <p className="muted">{t("Sets for each, as MacroFactor counts them", "Số set mỗi nhóm, theo cách đếm của MacroFactor")}</p>
      <ul className="muscles">{(all ? list : list.slice(0, 10)).map(([name, n]) => <li key={name}><span>{muscleName(name)}</span><i><b style={{ width: `${(n / top) * 100}%` }} /></i><em>{formatNumber(n)}</em></li>)}</ul>
      {list.length > 10 && <button className="link" onClick={() => setAll(!all)}>{all ? t("Show fewer", "Thu gọn") : t(`Show all ${list.length}`, `Xem đủ ${list.length} nhóm`)}</button>}
    </section>
  );
}

function BarPanel({ log, bars, unit, onChange }: { log: TrainingLog; bars: BarWeights; unit: Unit; onChange: (bars: BarWeights) => void }) {
  const button = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  const place = () => {
    const at = button.current!.getBoundingClientRect(), width = Math.min(420, innerWidth * 0.94);
    panel.current!.style.top = `${at.bottom + 8}px`;
    panel.current!.style.left = `${Math.max(10, Math.min(at.right - width, innerWidth - width - 10))}px`;
  };
  const names = [...new Set(log.workouts.flatMap((w) => w.exercises.filter((e) => e.base === undefined).map((e) => e.name)))];
  return (
    <>
      <button ref={button} className="button outline" popoverTarget="bars" onClick={place}>{t("Bar weights", "Thanh đòn")}</button>
      <div id="bars" ref={panel} className="appearance bars" popover="auto">
        <h2>{t("Bar weights", "Trọng lượng thanh đòn")}</h2>
        <p className="muted">{t("MacroFactor writes down the plates only. The bar is added to every set.", "MacroFactor chỉ ghi bánh tạ. Số ở đây được cộng vào mọi set.")}</p>
        {BARS.map(([bar, name]) => {
          const used = names.filter((n) => barOf(n) === bar);
          return (
            <label key={bar}>
              <span><b>{name}</b><small>{used.join(", ") || t("Not used yet", "Chưa dùng")}</small></span>
              <input key={unit} className="field" type="number" min="0" max="200" step="any" inputMode="decimal" defaultValue={Number(inUnit(bars[bar], unit).toFixed(1))} onChange={(e) => {
                const n = e.target.valueAsNumber;
                if (n >= 0 && n <= 200) onChange({ ...bars, [bar]: unit === "lb" ? n * KG_PER_LB : n });
              }} />{unit}
            </label>
          );
        })}
        <p className="muted">{t("To begin with, the usual weights, not measured at your gym: 45 lb for a straight bar and a trap bar, 20 lb for a Smith machine. An EZ bar is not added, since fixed ones have the total written on them.", "Số ban đầu là mức phổ biến, chưa đo ở phòng tập của bạn: đòn thẳng và trap bar 45 lb, máy Smith 20 lb. Đòn EZ không cộng, vì loại cố định ghi sẵn tổng số ký.")}</p>
        <button className="link" onClick={() => { panel.current!.hidePopover(); onChange(USUAL_BARS); panel.current!.querySelectorAll("input").forEach((el, i) => { el.value = `${Number(inUnit(USUAL_BARS[BARS[i][0]], unit).toFixed(1))}`; }); }}>{t("Back to these", "Về số ban đầu")}</button>
      </div>
    </>
  );
}

// --- One exercise over time ---

function History({ log, name, bars, unit, onClose }: { log: TrainingLog; name: string; bars: BarWeights; unit: Unit; onClose: () => void }) {
  const times = historyOf(log, name).map((h) => ({ ...h, best: bestOf(h.exercise, bars) }));
  const body = times.every((h) => h.best.load === undefined);
  return (
    <Dialog className="dialog history" label={name} onClose={onClose}>
      <button className="close" aria-label={t("Close", "Đóng")} onClick={onClose}><Icon name="cross" /></button>
      <h2>{name}</h2>
      {times.length > 1 ? <Chart points={times.map((h) => ({ date: h.date, value: body ? h.best.reps : inUnit(h.best.load ?? 0, unit) }))} unit={body ? "reps" : unit} title={body ? t("Most repetitions in a set", "Số reps nhiều nhất trong một set") : t("Heaviest set", "Set nặng nhất")} />
        : <p className="muted">{t("Done once so far. From the second time on, a line here shows the progress.", "Mới tập một lần. Từ lần thứ hai, ở đây có đường tiến bộ.")}</p>}
      <table>
        <thead><tr><th>{t("Day", "Ngày")}</th><th>{t("Best set", "Set tốt nhất")}</th><th>{t("All sets", "Các set")}</th></tr></thead>
        <tbody>{times.toReversed().map((h) => (
          <tr key={h.date + h.workout}><td>{formatDate(h.date)}<small>{h.workout}</small></td><td>{h.best.load === undefined ? "" : `${show(h.best.load, unit)} ${unit} `}× {formatNumber(h.best.reps)}</td>
            <td>{h.exercise.sets.map((s) => { const load = loadOf(h.exercise, s, bars); return `${load === undefined ? "" : show(load, unit)}×${formatNumber(s.reps ?? 0)}`; }).join(lang === "vi" ? "; " : ", ")}</td></tr>
        ))}</tbody>
      </table>
    </Dialog>
  );
}

function Chart({ points, unit, title }: { points: { date: DateKey; value: number }[]; unit: string; title: string }) {
  const [at, setAt] = useState<number>();
  const W = 600, H = 200, L = 44, R = 56, T = 16, B = 28;
  const values = points.map((p) => p.value), low = Math.min(...values), high = Math.max(...values), room = Math.max((high - low) * 0.15, high * 0.05, 1);
  // Round steps, and not from zero: a line shows the change.
  const raw = (high - low + 2 * room) / 3, ten = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((n) => n * ten).find((n) => n >= raw)!;
  const from = Math.max(0, Math.floor((low - room) / step) * step), to = Math.ceil((high + room) / step) * step;
  const ticks = Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
  const start = Date.parse(points[0].date), span = Date.parse(points.at(-1)!.date) - start || 1;
  const x = (d: DateKey) => L + ((Date.parse(d) - start) / span) * (W - L - R), y = (v: number) => T + (1 - (v - from) / (to - from)) * (H - T - B);
  const last = points.length - 1, mark = at ?? last, spot = points[mark];
  const nearest = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - box.left) / box.width) * W;
    setAt(points.reduce((best, p, i) => (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px) ? i : best), 0));
  };
  return (
    <figure className="progress">
      <figcaption>{title}<b role="status">{formatNumber(spot.value)} {unit}<small>{formatDate(spot.date)}</small></b></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${points.map((p) => `${formatShort(p.date)} ${formatNumber(p.value)} ${unit}`).join(", ")}`} onPointerMove={nearest} onPointerDown={nearest} onPointerLeave={() => setAt(undefined)}>
        {ticks.map((v) => <g key={v}><line className="rule" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 8} y={y(v) + 4} textAnchor="end">{formatNumber(v)}</text></g>)}
        {at !== undefined && <line className="cross" x1={x(spot.date)} x2={x(spot.date)} y1={T} y2={H - B} />}
        <polyline points={points.map((p) => `${x(p.date)},${y(p.value)}`).join(" ")} />
        {points.map((p, i) => (points.length <= 20 || i === mark) && <circle key={i} cx={x(p.date)} cy={y(p.value)} r={i === mark ? 6 : 4} />)}
        <text x={L} y={H - 6}>{formatShort(points[0].date)}</text><text x={W - R} y={H - 6} textAnchor="end">{formatShort(points[last].date)}</text>
      </svg>
    </figure>
  );
}

