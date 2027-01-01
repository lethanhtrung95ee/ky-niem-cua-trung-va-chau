import type { ReactNode } from "react";
import { addDays, type DateKey, formatDate, formatShort } from "../lib/dates.ts";
import { t } from "../lib/lang.ts";
import { type Muscle, muscleName } from "../lib/muscles.ts";
import { adviceOf, directionOf, type ExerciseTrend, type Need, type State, type Trend, TREND_DAYS, TREND_TIMES, weeksOf } from "../lib/progress.ts";
import type { TrainingLog } from "../lib/workouts.ts";
import { formatNumber } from "./useWorkouts.ts";

export type Tone = "up" | "down" | "steady" | "short" | "rest" | "enough" | "";
const percent = (n: number) => `${["−", "", "+"][Math.sign(Math.round(n)) + 1]}${formatNumber(Math.abs(Math.round(n)))}%`;
const ARROWS = { up: "↑", down: "↓", steady: "→" };
const numberOfSets = (n: number) => t(`${formatNumber(n)} set${n === 1 ? "" : "s"}`, `${formatNumber(n)} set`);

interface PickProps { picked?: Muscle; onPick: (muscle: Muscle) => void; onOver: (muscle?: Muscle) => void }
/** The muscles in groups, which also explains the colours on the body. */
function Groups({ groups, picked, onPick, onOver }: PickProps & { groups: { tone: Tone; title: string; list: [Muscle, string][] }[] }) {
  return groups.filter((g) => g.list.length).map((g) => (
    <section key={g.title} className={`body-group ${g.tone}`}>
      <h3>{g.title}</h3>
      <div className="body-list">
        {g.list.map(([m, note]) => <button key={m} className={picked === m ? "on" : ""} aria-pressed={picked === m} onClick={() => onPick(m)} onPointerEnter={(e) => e.pointerType === "mouse" && onOver(m)} onPointerLeave={() => onOver(undefined)}>{muscleName(m)}{note && <small>{note}</small>}</button>)}
      </div>
    </section>
  ));
}

// --- Up or down ---

export function TrendGroups({ trends, ...pick }: PickProps & { trends: Map<Muscle, Trend> }) {
  const all = [...trends], of = (d: Trend["direction"]) => all.filter(([, x]) => x.exercises.length && x.direction === d).sort((a, b) => Math.abs(b[1].change ?? 0) - Math.abs(a[1].change ?? 0)).map(([m, x]): [Muscle, string] => [m, x.change === undefined ? "" : percent(x.change)]);
  return (
    <>
      <p className="muted">{t("How much stronger or weaker in four weeks, from the best set of each exercise (weight, reps and RIR together).", "Mạnh lên hay yếu đi bao nhiêu trong 4 tuần, tính từ set tốt nhất của mỗi bài (gộp số ký, reps và RIR).")}</p>
      <Groups {...pick} groups={[
        { tone: "up", title: t("↑ Going up", "↑ Đang tăng"), list: of("up") }, { tone: "down", title: t("↓ Going down", "↓ Đang giảm"), list: of("down") }, { tone: "steady", title: t("→ Holding", "→ Giữ nguyên"), list: of("steady") },
        { tone: "", title: t("Too early to tell", "Chưa đủ dữ liệu"), list: of(undefined) },
      ]} />
      {all.every(([, x]) => !x.direction) && <p>{t(`An exercise needs ${TREND_TIMES} times over at least ${TREND_DAYS} days. A longer export from MacroFactor fills this at once.`, `Mỗi bài cần tập ít nhất ${TREND_TIMES} lần, cách nhau từ ${TREND_DAYS} ngày. Export khoảng thời gian dài hơn từ MacroFactor là có ngay.`)}</p>}
    </>
  );
}

export function TrendFacts({ muscle, trend, onExercise }: { muscle: Muscle; trend: Trend; onExercise: (name: string) => void }) {
  return (
    <section className="body-facts" aria-live="polite">
      <h2>{muscleName(muscle)}</h2>
      {trend.change !== undefined && trend.direction && <p className={`body-change ${trend.direction}`}><b>{ARROWS[trend.direction]} {percent(trend.change)}</b> {t("in four weeks", "trong 4 tuần")}</p>}
      {!trend.exercises.length ? <p>{t("No exercise was mainly for this muscle in the last eight weeks.", "8 tuần qua chưa có bài nào tập chính cho cơ này.")}</p>
        : <ul className="body-trends">{trend.exercises.map((e) => (
          <li key={e.name}><button className="link" onClick={() => onExercise(e.name)}>{e.name}</button><Spark trend={e} />
            <span>{e.change === undefined ? t(`${e.points.length} of ${TREND_TIMES}`, `${Math.min(e.points.length, TREND_TIMES)}/${TREND_TIMES} lần`) : percent(e.change)}</span></li>
        ))}</ul>}
    </section>
  );
}

function Spark({ trend: { points, change } }: { trend: ExerciseTrend }) {
  if (points.length < 2) return <i />;
  const values = points.map((p) => p.value), low = Math.min(...values), high = Math.max(...values), start = Date.parse(points[0].date), span = Date.parse(points.at(-1)!.date) - start || 1;
  const at = points.map((p) => [4 + ((Date.parse(p.date) - start) / span) * 82, high === low ? 14 : 24 - ((p.value - low) / (high - low)) * 20]);
  return <svg className={change === undefined ? "" : directionOf(change)} viewBox="0 0 90 28" aria-hidden="true"><polyline points={at.map((p) => p.join()).join(" ")} /><circle cx={at.at(-1)![0]} cy={at.at(-1)![1]} r="3.5" /></svg>;
}

// --- What next ---

const STATES: [State, string][] = [
  ["short", t("Not enough yet, rested", "Chưa đủ, tập được rồi")], ["rest", t("Just trained, let it rest", "Mới tập, để nghỉ")], ["enough", t("Enough for this week", "Đủ cho 7 ngày")], ["minor", t("Small muscles, not counted as missing", "Cơ nhỏ, không tính là thiếu")],
];

export function NeedGroups({ log, needs, target, onTarget, today, ...pick }: PickProps & { log: TrainingLog; needs: Need[]; target: number; onTarget: (sets: number) => void; today: DateKey }) {
  const advice = adviceOf(log, needs, target), last = log.workouts.at(-1)!.date, names = (list: Muscle[]) => list.map(muscleName).join(", ");
  return (
    <>
      {advice && <div className="body-advice"><p>{t("Fits best now", "Hợp nhất lúc này")}</p><h2>{advice.workout}</h2><p>{t("gives to", "bù được")} {names(advice.covers)}</p></div>}
      <Groups {...pick} groups={STATES.map(([state, title]) => ({ tone: state === "minor" ? "" : state, title, list: needs.filter((n) => n.state === state).sort((a, b) => a.sets - b.sets).map((n): [Muscle, string] => [n.muscle, formatNumber(n.sets)]) }))} />
      <label className="body-target">{t("Sets wanted for each muscle in 7 days", "Số set muốn đạt mỗi cơ trong 7 ngày")}
        <input className="field" type="number" min="1" max="40" inputMode="numeric" defaultValue={target} onChange={(e) => { const n = e.target.valueAsNumber; if (n >= 1 && n <= 40) onTarget(n); }} /></label>
      <p className="muted">{t("Sets of the last 7 days as MacroFactor counts them: half a set where a muscle only helps. Trained today or yesterday means rest. Go by how you feel, too.", "Số set 7 ngày qua theo cách đếm của MacroFactor: cơ chỉ tập phụ tính nửa set. Mới tập hôm nay hoặc hôm qua thì để nghỉ. Vẫn nên nghe cơ thể mình.")} {t("Last workout in the files:", "Buổi tập mới nhất trong file:")} {formatDate(last)}{last < addDays(today, -1) && t(". Send a new export if you have trained since.", ". Nếu sau đó có tập thì gửi file mới.")}</p>
    </>
  );
}

export function NeedFacts({ log, need, target, today }: { log: TrainingLog; need: Need; target: number; today: DateKey }) {
  const weeks = weeksOf(log, need.muscle, today), before = weeks.slice(0, -1), top = Math.max(target, ...weeks), missing = target - need.sets;
  const row = (title: string, value: ReactNode, note: ReactNode) => <div><dt>{title}</dt><dd>{value}</dd><p>{note}</p></div>;
  return (
    <section className="body-facts" aria-live="polite">
      <h2>{muscleName(need.muscle)}</h2>
      <dl>
        {row(t("Last 7 days", "7 ngày qua"), <>{formatNumber(need.sets)} <small>/ {numberOfSets(target)}</small></>, missing > 0 ? need.state === "minor" ? "" : t(`${formatNumber(missing)} more to go`, `còn thiếu ${formatNumber(missing)}`) : t("enough", "đủ rồi"))}
        {row(t("Last worked (2 sets or more)", "Lần gần nhất (từ 2 set)"), need.ago === undefined ? t("Never", "Chưa có") : need.ago === 0 ? t("Today", "Hôm nay") : need.ago === 1 ? t("Yesterday", "Hôm qua") : t(`${need.ago} days ago`, `${need.ago} ngày trước`), need.state === "rest" ? t("still resting", "đang nghỉ") : t("rested", "đã nghỉ đủ"))}
      </dl>
      {before.length > 0 && <div className="body-weeks" role="img" aria-label={`${t("Sets by week", "Số set từng tuần")}: ${weeks.map((n) => formatNumber(n)).join(", ")}`}>
        <i style={{ bottom: `${22 + (target / top) * 80}px` }} />
        {weeks.map((n, i) => <span key={i} title={`${formatShort(addDays(today, -7 * (weeks.length - 1 - i) - 6))} – ${formatShort(addDays(today, -7 * (weeks.length - 1 - i)))}: ${numberOfSets(n)}`}><b style={{ height: `${(n / top) * 80}px` }} /><em>{formatNumber(n)}</em></span>)}
      </div>}
      {before.length > 0 && <p className="muted">{t(`Sets by week, this one last. Mean before: ${formatNumber(before.reduce((a, b) => a + b) / before.length)}. The line is the goal.`, `Số set từng tuần, tuần này ở cuối. Trung bình trước đó: ${formatNumber(before.reduce((a, b) => a + b) / before.length)}. Đường ngang là mục tiêu.`)}</p>}
    </section>
  );
}
