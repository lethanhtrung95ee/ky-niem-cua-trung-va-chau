import { useMemo, useState } from "react";
import back from "../assets/body-back.webp";
import front from "../assets/body-front.webp";
import shapes from "../assets/body-shapes.json";
import { type DateKey, formatDate, today as todayKey } from "../lib/dates.ts";
import { t } from "../lib/lang.ts";
import { type Choices, factsOf, isMuscle, type Muscle, MUSCLES, muscleName, unknownIn } from "../lib/muscles.ts";
import { needsOf, trendOf } from "../lib/progress.ts";
import { type BarWeights, type TrainingLog } from "../lib/workouts.ts";
import { NeedFacts, NeedGroups, type Tone, TrendFacts, TrendGroups } from "./BodyModes.tsx";
import { formatNumber, inUnit, type Unit } from "./useWorkouts.ts";

interface Props {
  log: TrainingLog;
  bars: BarWeights;
  unit: Unit;
  muscles: Choices;
  onMuscles: (muscles: Choices) => void;
  onExercise: (name: string) => void;
}
type Mode = "numbers" | "trend" | "next";
const MODES: [Mode, string][] = [["numbers", t("Weights", "Mức tạ")], ["trend", t("Trend", "Xu hướng")], ["next", t("What next", "Nên tập gì")]];

const ago = (days: number) => (days <= 0 ? t("today", "hôm nay") : days === 1 ? t("yesterday", "hôm qua") : t(`${days} days ago`, `cách đây ${days} ngày`));
const reps = (n: number) => `${formatNumber(n)} reps`;

/** The body from the front and from the back. A muscle that is picked tells what it has lifted. */
export default function BodyPage({ target, onTarget, ...props }: Props & { target: number; onTarget: (sets: number) => void }) {
  const { log, bars, muscles, onMuscles, onExercise } = props, today: DateKey = todayKey();
  const [mode, setMode] = useState<Mode>("numbers");
  const [picked, setPicked] = useState<Muscle>();
  const [over, setOver] = useState<Muscle>();
  const trends = useMemo(() => new Map(MUSCLES.map((m) => [m, trendOf(log, m, bars, today, muscles)])), [log, bars, today, muscles]);
  const needs = useMemo(() => needsOf(log, today, target), [log, today, target]);
  const need = (m: Muscle) => needs.find((n) => n.muscle === m)!;
  const toneOf = (m: Muscle): Tone => {
    const state = need(m).state;
    return mode === "trend" ? trends.get(m)!.direction ?? "" : mode === "next" && state !== "minor" ? state : "";
  };
  const pick = { picked, onPick: setPicked, onOver: setOver };
  const figure = (name: string, picture: string, parts: Partial<Record<Muscle, string>>) => (
    <figure>
      <svg className={mode} viewBox="0 0 720 1560" role="group" aria-label={name}>
        <image href={picture} width="720" height="1560" />
        {(Object.entries(parts) as [string, string][]).map(([muscle, shape]) => isMuscle(muscle) && (
          <path key={muscle} d={shape} className={`${toneOf(muscle)} ${picked === muscle ? "on" : ""} ${over === muscle ? "over" : ""}`}
            onClick={() => setPicked(muscle)} onPointerEnter={(e) => e.pointerType === "mouse" && setOver(muscle)} onPointerLeave={() => setOver(undefined)} />
        ))}
        {mode !== "numbers" && picked && parts[picked] && <path className="outline" d={parts[picked]} />}
      </svg>
      <figcaption>{name}</figcaption>
    </figure>
  );
  const shown = over ?? picked, unknown = unknownIn(log, muscles);
  return (
    <div className="body-page">
      <div className="body-figures">
        <div className="clocks body-modes" role="group" aria-label={t("Show", "Xem")}>
          {MODES.map(([m, name]) => <button key={m} className={mode === m ? "on" : ""} aria-pressed={mode === m} onClick={() => setMode(m)}>{name}</button>)}
        </div>
        <p className="body-name" aria-hidden="true">{shown ? muscleName(shown) : t("Pick a muscle", "Bấm vào một nhóm cơ")}</p>
        {figure(t("Front", "Mặt trước"), front, shapes.front)}
        {figure(t("Back", "Mặt sau"), back, shapes.back)}
      </div>
      <div className="body-side">
        {picked && (mode === "numbers" ? <Facts key={picked} muscle={picked} {...props} /> : mode === "trend" ? <TrendFacts muscle={picked} trend={trends.get(picked)!} onExercise={onExercise} /> : <NeedFacts log={log} need={need(picked)} target={target} today={today} />)}
        {mode === "trend" && <TrendGroups trends={trends} {...pick} />}
        {mode === "next" && <NeedGroups log={log} needs={needs} target={target} onTarget={onTarget} today={today} {...pick} />}
        {mode === "numbers" && <div className="body-list" role="group" aria-label={t("Muscles", "Các nhóm cơ")}>
          {MUSCLES.map((m) => <button key={m} className={picked === m ? "on" : ""} aria-pressed={picked === m} onClick={() => setPicked(m)} onPointerEnter={(e) => e.pointerType === "mouse" && setOver(m)} onPointerLeave={() => setOver(undefined)}>{muscleName(m)}</button>)}
        </div>}
        {mode !== "next" && unknown.length > 0 && <div className="body-facts">
          <p className="muted">{t("Exercises without a muscle yet:", "Bài chưa biết tập cơ nào:")}</p>
          <Exercises names={unknown} muscles={muscles} onMuscles={onMuscles} />
        </div>}
        <p className="credit">{t("Body: human-muscle-rig by Robin Neubauer, from BodyParts3D © DBCLS, ", "Hình cơ thể: human-muscle-rig của Robin Neubauer, từ BodyParts3D © DBCLS, ")}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></p>
      </div>
    </div>
  );
}

function Facts({ log, muscle, bars, unit, muscles, onMuscles, onExercise }: Props & { muscle: Muscle }) {
  const today: DateKey = todayKey();
  const { best, recent, last, helped, exercises } = factsOf(log, muscle, bars, today, muscles);
  const weight = (kg: number) => <>{formatNumber(inUnit(kg, unit))} <small>{unit}</small></>;
  return (
    <section className="body-facts" aria-live="polite">
      <h2>{muscleName(muscle)}</h2>
      {!best || !last ? <p>{t("No exercise here is mainly for this muscle yet.", "Chưa có bài nào tập chính cho cơ này.")}{helped && ` ${t("It last helped in another exercise on", "Lần gần nhất có tập phụ qua bài khác:")} ${formatDate(helped)}.`}</p> : <>
        <dl>
          <div><dt>{t("Heaviest ever", "Nặng nhất từng tập")}</dt>
            <dd>{best.load === undefined ? reps(best.reps) : weight(best.load)}</dd>
            <p>{best.load === undefined ? t("body weight", "tạ người") : `× ${reps(best.reps)}`}, {formatDate(best.date)}<br /><button className="link" onClick={() => onExercise(best.exercise)}>{best.exercise}</button></p></div>
          <div><dt>{t("Mean of a set, last 7 days", "Trung bình mỗi set, 7 ngày qua")}</dt>
            <dd className={recent.sets ? "" : "none"}>{recent.load !== undefined ? weight(recent.load) : recent.reps !== undefined ? reps(recent.reps) : t("Not trained", "Không tập")}</dd>
            {recent.sets > 0 && <p>{t(`over ${recent.sets} sets`, `tính trên ${recent.sets} set`)}{recent.load === undefined && `, ${t("body weight", "tạ người")}`}{recent.free > 0 && t(`, without ${recent.free} body weight sets`, `, không gồm ${recent.free} set tạ người`)}</p>}</div>
          <div><dt>{t("Last trained", "Lần tập gần nhất")}</dt>
            <dd>{formatDate(last.date)}</dd>
            <p>{ago(last.ago)}, {last.workouts.join(" + ")}</p></div>
        </dl>
        <details>
          <summary>{t(`Counted from ${exercises.length} exercise${exercises.length === 1 ? "" : "s"}`, `Tính từ ${exercises.length} bài`)}</summary>
          <p className="muted">{t("Each exercise counts for its main muscle only. Change it here if it is wrong.", "Mỗi bài chỉ tính cho cơ chính. Thấy sai thì đổi ở đây.")}</p>
          <Exercises names={exercises} muscle={muscle} muscles={muscles} onMuscles={onMuscles} />
        </details>
      </>}
    </section>
  );
}

function Exercises({ names, muscle, muscles, onMuscles }: { names: string[]; muscle?: Muscle } & Pick<Props, "muscles" | "onMuscles">) {
  return (
    <ul>
      {names.map((name) => (
        <li key={name}>
          <span>{name}</span>
          <select className="field" aria-label={t(`Main muscle of ${name}`, `Cơ chính của ${name}`)} value={muscle ?? ""} onChange={(e) => isMuscle(e.target.value) && onMuscles({ ...muscles, [name]: e.target.value })}>
            {!muscle && <option value="">{t("Choose", "Chọn")}</option>}
            {MUSCLES.map((m) => <option key={m} value={m}>{muscleName(m)}</option>)}
          </select>
        </li>
      ))}
    </ul>
  );
}
