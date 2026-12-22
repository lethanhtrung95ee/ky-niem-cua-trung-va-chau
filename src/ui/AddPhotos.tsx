import { useEffect, useRef, useState } from "react";
import { type DateKey, formatLong, formatShort, isDateKey, today as todayKey, yearOf } from "../lib/dates.ts";
import { type DayTexts, type Draft, draftFrom, planSaves } from "../lib/drafts.ts";
import { preparePhoto, UnusablePhoto } from "../lib/images.ts";
import { currentPlace } from "../lib/here.ts";
import { placeLabel } from "../lib/places.ts";
import { useCities } from "./useCities.ts";
import type { Library } from "../library.ts";
import type { PhotoLocation } from "../storage/types.ts";
import { type AppError, toAppError } from "../storage/errors.ts";
import { background, Dialog, Icon } from "./bits.tsx";
import { LocationDialog } from "./LocationDialog.tsx";
import { MissingRepo } from "./Problem.tsx";
import { dayCount, photoCount, t } from "../lib/lang.ts";

export const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";
/** A new object each time files arrive from outside the dialog (drop or paste). */
export interface Incoming { files: File[] }

interface Props { library: Library; day: DateKey | ""; incoming: Incoming; onClose: () => void; onSaved: (dates: DateKey[], count: number) => void }

let splits = 0;

export function AddPhotos({ library, day, incoming, onClose, onSaved }: Props) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  useCities(drafts.some((d) => d.location && !d.location.placeName));
  const [skipped, setSkipped] = useState<string[]>([]);
  const [reading, setReading] = useState(0);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<AppError | null>(null);
  const [placing, setPlacing] = useState<string | null>(null);
  const [here, setHere] = useState<PhotoLocation>(); // where this computer is, once allowed
  const [texts, setTexts] = useState<Record<DateKey, DayTexts>>({});
  const write = (date: DateKey, change: DayTexts) => setTexts((all) => ({ ...all, [date]: { ...all[date], ...change } }));
  const today = todayKey();
  useEffect(() => library.loadPlaces(), [library]);
  useEffect(() => new Set(drafts.map((d) => d.date)).forEach((date) => library.loadDay(date))); // for its title and diary
  const needsPlace = drafts.some((d) => !d.location && !d.placed);
  useEffect(() => {
    if (needsPlace) currentPlace().then(setHere, () => {}); // the place can still be typed
  }, [needsPlace]);
  /** Photos of today were most likely taken here. For older ones it is only offered. */
  const placeOf = (d: Draft) => d.location ?? (d.placed || d.date !== today ? undefined : here);
  /** Quick choices: here, then the places used lately. */
  const offers = [...(here ? [here] : []), ...library.places.filter((p) => p.placeName !== here?.placeName)].slice(0, 3);
  const [over, setOver] = useState(false);
  const known = useRef(new Set<string>());
  const tried = useRef(new Set<string>()); // sent to GitHub at least once
  const saved = useRef<{ dates: DateKey[]; count: number }>({ dates: [], count: 0 });

  const take = async (files: File[]) => {
    if (!files.length) return;
    setSkipped([]);
    setReading((n) => n + files.length);
    for (const file of files) {
      try {
        const photo = await preparePhoto(file);
        const draft = draftFrom(photo, URL.createObjectURL(photo.thumb), day, today);
        const saved = await savedOn(library, draft);
        if (saved || known.current.has(photo.id)) {
          draft.twin = saved ? `${t("Same as on", "Giống hình ngày")} ${formatShort(saved)}` : t("Chosen already", "Giống hình vừa chọn");
          photo.id = newId();
        }
        known.current.add(photo.id);
        setDrafts((d) => [...d, draft]);
      } catch (e) {
        const reason = e instanceof UnusablePhoto ? e.message : t("cannot be read", "không đọc được");
        setSkipped((s) => [...s, `${file.name} (${reason})`]);
      }
      setReading((n) => n - 1);
    }
  };
  const last = useRef<Incoming | null>(null);
  useEffect(() => {
    if (last.current === incoming || saving) return;
    last.current = incoming;
    void take(incoming.files);
  });
  useEffect(() => {
    if (!drafts.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [drafts.length]);

  const change = (group: string, values: Partial<Draft>) => setDrafts((all) => all.map((d) => (d.group === group ? { ...d, ...values } : d)));
  const remove = (draft: Draft) => {
    known.current.delete(draft.photo.id);
    URL.revokeObjectURL(draft.url);
    setDrafts((all) => all.filter((d) => d !== draft));
  };
  const close = () => {
    if (saving) return;
    if (saved.current.count) return onSaved(saved.current.dates, saved.current.count);
    if (drafts.length && !confirm(t(`Discard ${photoCount(drafts.length)}? Nothing is saved yet.`, `Bỏ ${drafts.length} hình đang chọn? Hình chưa được lưu.`))) return;
    onClose();
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const left: Draft[] = [];
      for (const draft of drafts) {
        const found = await savedOn(library, draft);
        if (found && tried.current.has(draft.photo.id)) { // an earlier try did arrive, only its answer was lost
          saved.current = { dates: [...saved.current.dates, found], count: saved.current.count + 1 };
          remove(draft);
          continue;
        }
        if (found) draft.photo.id = newId(); // the same picture on another day
        tried.current.add(draft.photo.id);
        left.push({ ...draft, location: placeOf(draft) });
      }
      for (const { year, edits, files, drafts: group } of await planSaves(left, (d) => library.provider.getDay(d), texts)) {
        const mark = (id: string, state: Draft["state"]) => setDrafts((all) => all.map((d) => (d.photo.id === id ? { ...d, state } : d)));
        const count = group.length;
        for (const d of group) if (d.location) library.rememberPlace(d.location);
        await library.save(year, edits, files, `Add ${count} photo${count > 1 ? "s" : ""}`, { photo: mark, status: setStatus });
        saved.current = { dates: [...saved.current.dates, ...edits.map((e) => e.mine.date)], count: saved.current.count + count };
        setDrafts((all) => all.filter((d) => yearOf(d.date) !== year));
      }
      onSaved(saved.current.dates, saved.current.count);
    } catch (e) {
      setError(toAppError(e));
      setStatus("");
      setSaving(false);
    }
  };

  const groups = [...Map.groupBy(drafts, (d) => d.group)].sort(([a], [b]) => (a < b ? -1 : 1));
  const summary = reading ? `${t("Reading", "Đang đọc")} ${photoCount(reading)}…`
    : saving ? status || `${t("Uploading", "Đang tải lên")} ${drafts.filter((d) => d.state === "done").length}/${drafts.length}…`
    : `${photoCount(drafts.length)} ${t("on", "vào")} ${dayCount(new Set(drafts.map((d) => d.date)).size)}`;
  const picker = (label: React.ReactNode, className: string) => (
    <label className={className}>{label}<input className="hidden-input" type="file" multiple accept={ACCEPT} onChange={(e) => { void take([...e.target.files!]); e.target.value = ""; }} /></label>
  );
  const placed = placing === null ? [] : drafts.filter((d) => d.group === placing);
  const failed = drafts.some((d) => d.state === "failed");

  return (
    <Dialog className={`dialog add ${over ? "over" : ""}`} label={t("Add photos", "Thêm hình")} onClose={close}>
      <div className="add-drop" onDragEnter={() => setOver(true)} onDragOver={() => setOver(true)} onDragLeave={(e) => e.currentTarget.contains(e.relatedTarget as Node) || setOver(false)} onDrop={() => setOver(false)}>
        <div className="dialog-top">
          <h2>{drafts.length ? `${t("Add", "Thêm")} ${photoCount(drafts.length)}` : day ? `${t("Add photos to", "Thêm hình vào")} ${formatLong(day)}` : t("Add photos", "Thêm hình")}</h2>
          {skipped.length > 0 && <p className="error">{t("Not added", "Không thêm")}: {skipped.join(", ")}</p>}
          {error && error.kind !== "missing-repo" && <p className="error" role="alert">{error.message}</p>}
          {error?.kind === "missing-repo" && <MissingRepo year={error.year!} onRetry={save} />}
        </div>
        <div className="dialog-body">
          {!drafts.length && !reading && (
            <>
              <div className="drop-zone"><strong>{t("Drop photos here", "Kéo hình vào đây")}</strong>{picker(t("Choose from this computer", "Chọn hình từ máy"), "button primary")}<span className="muted">{t("or press Ctrl+V to paste", "hoặc bấm Ctrl+V để dán hình")}</span></div>
              <p className="muted">{day ? t("Every photo you choose goes to this day.", "Mọi hình bạn chọn sẽ nằm ở ngày này.") : t("Photos go to the day they were taken, or to today when the file does not say. You can change it before saving.", "Hình nào có ghi ngày chụp thì vào đúng ngày đó, không có thì vào hôm nay. Bạn đổi được trước khi lưu.")}</p>
            </>
          )}
          {groups.map(([group, items], at) => {
            const { date } = items[0], places = new Set(items.map((d) => placeLabel(placeOf(d))));
            return (
              <section key={group} className="draft-group">
                <b>{date === today && t("Today, ", "Hôm nay, ")}{formatLong(date)}</b>
                {date === today && items.some((d) => d.guessed) && <p className="muted small">{t("The file does not say when it was taken, so it is set to today. Change the date here if needed.", "Hình không ghi ngày chụp nên app để hôm nay. Nếu chụp hôm khác, bạn đổi ngày ở đây.")}</p>}
                <div className="draft-fields">
                  <DateInput value={date} disabled={saving} onChange={(d) => change(group, { date: d })} />
                  <button className="field place" disabled={saving} onClick={() => setPlacing(group)}><Icon name="pin" /><span>{places.size > 1 ? t("Several places", "Nhiều vị trí khác nhau") : [...places][0] || t("Add a place", "Thêm vị trí")}</span></button>
                  {!saving && items.every((d) => !placeOf(d)) && offers.map((place) => <button key={placeLabel(place)} className="chip" onClick={() => change(group, { location: place, placed: true })}>{placeLabel(place)}</button>)}
                  {items.length > 1 && !saving && <button className="link" onClick={() => setDrafts((all) => all.map((d) => (d.group === group ? { ...d, group: `${group}~${String(++splits).padStart(4, "0")}` } : d)))}>{t("Split into single photos", "Tách riêng từng hình")}</button>}
                </div>
                {at === groups.findIndex(([, g]) => g[0].date === date) && <div className="draft-texts">
                  <input className="field" value={texts[date]?.title ?? library.day(date)?.title ?? ""} maxLength={200} disabled={saving} aria-label={t("Title", "Tiêu đề")} placeholder={t("Title of the day", "Tiêu đề của ngày")} onChange={(e) => write(date, { title: e.target.value })} />
                  <textarea className="field" value={texts[date]?.note ?? library.day(date)?.note ?? ""} rows={1} maxLength={10_000} disabled={saving} aria-label={t("Diary", "Nhật ký")} placeholder={t("Diary: where, with whom, what was fun?", "Nhật ký: đi đâu, với ai, có gì vui?")} onChange={(e) => write(date, { note: e.target.value })} />
                </div>}
                <div className="draft-photos">
                  {items.map((d) => (
                    <div key={d.photo.id} className={d.state} style={background(d.url)} title={d.photo.name}>
                      {!saving && <button aria-label={`${t("Leave out", "Bỏ hình")} ${d.photo.name}`} title={t("Leave this one out", "Bỏ hình này")} onClick={() => remove(d)}><Icon name="cross" /></button>}
                      {d.state && <span>{{ uploading: t("Uploading", "Đang tải"), done: t("Uploaded", "Đã tải"), failed: t("Failed", "Lỗi") }[d.state]}</span>}
                      {!d.state && d.twin && <span title={t("You can still save it. Press X to leave it out.", "Bạn vẫn lưu được. Nếu không cần thì bấm X để bỏ.")}>{d.twin}</span>}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
          {drafts.length > 0 && !saving && picker(<><Icon name="plus" />{t("Add more", "Thêm hình khác")}</>, "add-more")}
        </div>
        <div className="dialog-end">
          <span className="first" role="status">{(drafts.length > 0 || reading > 0) && summary}</span>
          <button className="button outline" disabled={saving} onClick={close}>{t("Cancel", "Hủy")}</button>
          {drafts.length > 0 && <button className="button primary" disabled={saving || reading > 0} onClick={save}>{failed && !saving ? t("Try again", "Thử lại") : t("Save", "Lưu")}</button>}
        </div>
      </div>
      {placing !== null && <LocationDialog library={library} current={placed.map(placeOf).find(Boolean)} count={placed.length} onClose={() => setPlacing(null)} onPick={(location) => { change(placing, { location, placed: true }); setPlacing(null); }} />}
    </Dialog>
  );
}

/** The day on which this very picture is already in the calendar, if any. */
const savedOn = (library: Library, draft: Draft) => library.provider.findPhoto(yearOf(draft.date), draft.photo.id).catch(() => null);

/** The id normally comes from the content. A second copy of the same picture needs one of its own. */
const newId = () => crypto.randomUUID().replaceAll("-", "").slice(0, 16);

/** Typing a year passes through values like 0002, which must not be taken as a date. */
function DateInput({ value, disabled, onChange }: { value: string; disabled: boolean; onChange: (date: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return <input className="field" type="date" aria-label={t("Date taken", "Ngày chụp")} min="1900-01-01" value={text} disabled={disabled} onChange={(e) => { setText(e.target.value); if (isDateKey(e.target.value)) onChange(e.target.value); }} />;
}
