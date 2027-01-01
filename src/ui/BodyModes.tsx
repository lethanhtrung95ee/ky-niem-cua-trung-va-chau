import { addDays, type DateKey, formatDate } from "../lib/dates.ts";
import { t } from "../lib/lang.ts";
import { type Muscle, muscleName } from "../lib/muscles.ts";
import { adviceOf, directionOf, type ExerciseTrend, type Need, type State, type Trend, TREND_DAYS, TREND_TIMES } from "../lib/progress.ts";
import type { TrainingLog } from "../lib/workouts.ts";
import { formatNumber } from "./useWorkouts.ts";

export type Tone = "up" | "down" | "steady" | "short" | "";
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

// --- What to train today ---

const names = (list: Muscle[]) => list.map(muscleName).join(", ");

/** One answer first, then why. Only the muscles that lack sets are lit on the body. */
export function NeedGroups({ log, needs, target, onTarget, today, picked, onPick, onOver }: PickProps & { log: TrainingLog; needs: Need[]; target: number; onTarget: (sets: number) => void; today: DateKey }) {
  const advice = adviceOf(log, needs, target), last = log.workouts.at(-1)!.date;
  const of = (state: State) => needs.filter((n) => n.state === state), short = of("short").sort((a, b) => a.sets - b.sets), left = short.filter((n) => advice && !advice.covers.includes(n.muscle));
  const resting = of("rest").map((n) => n.muscle), enough = of("enough").map((n) => n.muscle);
  return (
    <div className="body-next">
      <p>{t("Train today", "Hôm nay nên tập")}</p>
      <h2>{advice?.workout ?? (short.length ? names(short.slice(0, 3).map((n) => n.muscle)) : t("Nothing, take a rest", "Nghỉ cũng được"))}</h2>
      {short.length > 0 && <>
        <p>{t("The lit muscles have not had enough in the last 7 days:", "Cơ sáng lên là cơ tập chưa đủ trong 7 ngày qua:")}</p>
        <ul>
          {short.map((n) => (
            <li key={n.muscle}><button className={picked === n.muscle ? "on" : ""} aria-pressed={picked === n.muscle} onClick={() => onPick(n.muscle)} onPointerEnter={(e) => e.pointerType === "mouse" && onOver(n.muscle)} onPointerLeave={() => onOver(undefined)}>
              <span>{muscleName(n.muscle)}</span><i><b style={{ width: `${(n.sets / target) * 100}%` }} /></i><em>{formatNumber(n.sets)}/{numberOfSets(target)}</em>
            </button></li>
          ))}
        </ul>
      </>}
      {left.length > 0 && <p>{t(`${advice!.workout} does little for ${names(left.map((n) => n.muscle))}. Add an exercise if you have time.`, `${advice!.workout} ít tập ${names(left.map((n) => n.muscle))}. Còn thời gian thì thêm một bài.`)}</p>}
      {resting.length > 0 && <p><strong>{t("Let rest, just trained:", "Để nghỉ, vì mới tập:")}</strong> {names(resting)}</p>}
      {enough.length > 0 && <p><strong>{t("Had enough:", "Đã đủ:")}</strong> {names(enough)}</p>}
      {last < addDays(today, -1) && <p>{t(`The newest workout in the files is from ${formatDate(last)}. Send a new export if you have trained since.`, `Buổi mới nhất trong file là ${formatDate(last)}. Nếu sau đó có tập thì gửi file mới.`)}</p>}
      <details>
        <summary>{t("How this is worked out", "Cách tính")}</summary>
        <p className="muted">{t("Sets of the last 7 days as MacroFactor counts them: half a set where a muscle only helps. Trained today or yesterday means rest. Go by how you feel, too.", "Số set 7 ngày qua theo cách đếm của MacroFactor: cơ chỉ tập phụ tính nửa set. Mới tập hôm nay hoặc hôm qua thì để nghỉ. Vẫn nên nghe cơ thể mình.")}</p>
        <label className="body-target">{t("Enough means this many sets", "Bao nhiêu set thì gọi là đủ")}
          <input className="field" type="number" min="1" max="40" inputMode="numeric" defaultValue={target} onChange={(e) => { const n = e.target.valueAsNumber; if (n >= 1 && n <= 40) onTarget(n); }} /></label>
      </details>
    </div>
  );
}

export function NeedFacts({ need: { muscle, sets, ago, state }, target }: { need: Need; target: number }) {
  const when = ago === undefined ? t("Not trained yet.", "Chưa tập lần nào.") : ago === 0 ? t("Last trained today.", "Mới tập hôm nay.") : ago === 1 ? t("Last trained yesterday.", "Mới tập hôm qua.") : t(`Last trained ${ago} days ago.`, `Lần cuối tập cách đây ${ago} ngày.`);
  const verdict = { short: t("Train it", "Nên tập"), rest: t("Let it rest", "Để nghỉ"), enough: t("Had enough", "Đã đủ"), minor: t("Optional", "Không bắt buộc") }[state];
  return (
    <section className="body-facts body-verdict" aria-live="polite">
      <h2>{muscleName(muscle)}: {verdict}</h2>
      <p>{t(`${numberOfSets(sets)} in the last 7 days, ${target} is enough.`, `${numberOfSets(sets)} trong 7 ngày qua, đủ là ${target}.`)} {when}</p>
    </section>
  );
}
