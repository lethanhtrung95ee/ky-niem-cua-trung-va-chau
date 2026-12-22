import { useEffect, useRef, useState } from "react";
import { type DateKey, formatLong, formatShort, isDateKey, yearOf } from "../lib/dates.ts";
import { type Draft, draftFrom, planSaves } from "../lib/drafts.ts";
import { preparePhoto, UnusablePhoto } from "../lib/images.ts";
import { placeLabel } from "../lib/places.ts";
import { useCities } from "./useCities.ts";
import type { Library } from "../library.ts";
import { type AppError, toAppError } from "../storage/errors.ts";
import { background, Dialog, Icon } from "./bits.tsx";
import { LocationDialog } from "./LocationDialog.tsx";
import { MissingRepo } from "./Problem.tsx";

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
  const [asked, setAsked] = useState(false); // tried to save with a date missing
  const [over, setOver] = useState(false);
  const known = useRef(new Set<string>());
  const list = useRef<HTMLDivElement>(null);
  const saved = useRef<{ dates: DateKey[]; count: number }>({ dates: [], count: 0 });

  const take = async (files: File[]) => {
    if (!files.length) return;
    setSkipped([]);
    setReading((n) => n + files.length);
    for (const file of files) {
      try {
        const photo = await preparePhoto(file);
        const draft = draftFrom(photo, URL.createObjectURL(photo.thumb), day);
        const already = known.current.has(photo.id) ? "đã chọn rồi" : await alreadySaved(library, draft);
        if (already) throw new UnusablePhoto(already);
        known.current.add(photo.id);
        setDrafts((d) => [...d, draft]);
      } catch (e) {
        const reason = e instanceof UnusablePhoto ? e.message : "không đọc được";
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
    if (drafts.length && !confirm(`Bỏ ${drafts.length} hình đang chọn? Hình chưa được lưu.`)) return;
    onClose();
  };

  const save = async () => {
    if (drafts.some((d) => !d.date)) {
      setAsked(true);
      const input = list.current?.querySelector<HTMLInputElement>(".missing input[type=date]");
      input?.scrollIntoView({ block: "center" });
      input?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      for (const draft of drafts) {
        const already = await alreadySaved(library, draft);
        if (already) {
          remove(draft);
          throw new Error(`${draft.photo.name} ${already} nên app đã bỏ ra. Bấm Lưu để lưu các hình còn lại.`);
        }
      }
      for (const { year, edits, files, drafts: group } of await planSaves(drafts, (d) => library.provider.getDay(d))) {
        const mark = (id: string, state: Draft["state"]) => setDrafts((all) => all.map((d) => (d.photo.id === id ? { ...d, state } : d)));
        const count = group.length;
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
  const undated = drafts.filter((d) => !d.date).length;
  const summary = reading ? `Đang đọc ${reading} hình…`
    : saving ? status || `Đang tải lên ${drafts.filter((d) => d.state === "done").length}/${drafts.length} hình…`
    : undated ? `Còn ${undated} hình chưa có ngày`
    : `${drafts.length} hình vào ${new Set(drafts.map((d) => d.date)).size} ngày`;
  const picker = (label: React.ReactNode, className: string) => (
    <label className={className}>{label}<input className="hidden-input" type="file" multiple accept={ACCEPT} onChange={(e) => { void take([...e.target.files!]); e.target.value = ""; }} /></label>
  );
  const placed = placing === null ? [] : drafts.filter((d) => d.group === placing);
  const failed = drafts.some((d) => d.state === "failed");

  return (
    <Dialog className={`dialog add ${over ? "over" : ""}`} label="Thêm hình" onClose={close}>
      <div className="add-drop" onDragEnter={() => setOver(true)} onDragOver={() => setOver(true)} onDragLeave={(e) => e.currentTarget.contains(e.relatedTarget as Node) || setOver(false)} onDrop={() => setOver(false)}>
        <div className="dialog-top">
          <h2>{drafts.length ? `Thêm ${drafts.length} hình` : day ? `Thêm hình vào ${formatLong(day)}` : "Thêm hình"}</h2>
          {skipped.length > 0 && <p className="error">Không thêm: {skipped.join(", ")}</p>}
          {error && error.kind !== "missing-repo" && <p className="error" role="alert">{error.message}</p>}
          {error?.kind === "missing-repo" && <MissingRepo year={error.year!} onRetry={save} />}
        </div>
        <div className="dialog-body" ref={list}>
          {!drafts.length && !reading && (
            <>
              <div className="drop-zone"><strong>Kéo hình vào đây</strong>{picker("Chọn hình từ máy", "button primary")}<span className="muted">hoặc bấm Ctrl+V để dán hình</span></div>
              <p className="muted">{day ? "Mọi hình bạn chọn sẽ nằm ở ngày này." : "App đọc ngày chụp trong từng hình và xếp vào đúng ngày. Bạn xem lại trước khi lưu."}</p>
            </>
          )}
          {groups.map(([group, items]) => {
            const { date } = items[0], places = new Set(items.map((d) => placeLabel(d.location)));
            return (
              <section key={group} className={`draft-group ${date ? "" : "missing"}`}>
                <b>{date ? formatLong(date) : "Hình không ghi ngày chụp, hãy chọn ngày"}</b>
                <div className="draft-fields">
                  <DateInput value={date} disabled={saving} onChange={(d) => change(group, { date: d })} />
                  <button className="field place" disabled={saving} onClick={() => setPlacing(group)}><Icon name="pin" /><span>{places.size > 1 ? "Nhiều vị trí khác nhau" : [...places][0] || "Thêm vị trí"}</span></button>
                  {items.length > 1 && !saving && <button className="link" onClick={() => setDrafts((all) => all.map((d) => (d.group === group ? { ...d, group: `${group}~${String(++splits).padStart(4, "0")}` } : d)))}>Tách riêng từng hình</button>}
                </div>
                <div className="draft-photos">
                  {items.map((d) => (
                    <div key={d.photo.id} className={d.state} style={background(d.url)} title={d.photo.name}>
                      {!saving && <button aria-label={`Bỏ hình ${d.photo.name}`} title="Bỏ hình này" onClick={() => remove(d)}><Icon name="cross" /></button>}
                      {d.state && <span>{{ uploading: "Đang tải", done: "Đã tải", failed: "Lỗi" }[d.state]}</span>}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
          {drafts.length > 0 && !saving && picker(<><Icon name="plus" />Thêm hình khác</>, "add-more")}
        </div>
        <div className="dialog-end">
          <span className={`first ${asked && undated ? "error" : ""}`} role="status">{(drafts.length > 0 || reading > 0) && summary}</span>
          <button className="button outline" disabled={saving} onClick={close}>Hủy</button>
          {drafts.length > 0 && <button className="button primary" disabled={saving || reading > 0} onClick={save}>{failed && !saving ? "Thử lại" : "Lưu"}</button>}
        </div>
      </div>
      {placing !== null && <LocationDialog current={placed.find((d) => d.location)?.location} count={placed.length} onClose={() => setPlacing(null)} onPick={(location) => { change(placing, { location }); setPlacing(null); }} />}
    </Dialog>
  );
}

/** Why a photo should not be added again, or an empty string. */
async function alreadySaved(library: Library, draft: Draft): Promise<string> {
  if (!draft.date) return "";
  const found = await library.provider.findPhoto(yearOf(draft.date), draft.photo.id).catch(() => null);
  return found ? `đã có ở ngày ${formatShort(found)}` : "";
}

/** Typing a year passes through values like 0002, which must not be taken as a date. */
function DateInput({ value, disabled, onChange }: { value: string; disabled: boolean; onChange: (date: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return <input className="field" type="date" aria-label="Ngày chụp" min="1900-01-01" value={text} disabled={disabled} onChange={(e) => { setText(e.target.value); if (isDateKey(e.target.value)) onChange(e.target.value); }} />;
}
