import { useState } from "react";
import { type DateKey, formatLong, isDateKey } from "../lib/dates.ts";
import { t } from "../lib/lang.ts";
import { toAppError } from "../storage/errors.ts";
import { Dialog } from "./bits.tsx";

interface Props { date: DateKey; count: number; hasTexts: boolean; onMove: (to: DateKey, all: boolean) => Promise<void>; onClose: () => void }

export function MoveDialog({ date, count, hasTexts, onMove, onClose }: Props) {
  const [to, setTo] = useState<string>(date);
  const [all, setAll] = useState(count === 1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = isDateKey(to) && to !== date;
  const move = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      await onMove(to as DateKey, all);
    } catch (e) {
      setError(toAppError(e).message);
      setBusy(false);
    }
  };
  const close = () => { if (!busy) onClose(); };
  return (
    <Dialog className="dialog move" label={t("Move to another day", "Chuyển sang ngày khác")} onClose={close}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); void move(); }}>
        <h2>{t("Move to another day", "Chuyển sang ngày khác")}</h2>
        {count > 1 && <div className="frame segments">
          <button type="button" className={all ? "" : "on"} aria-pressed={!all} disabled={busy} onClick={() => setAll(false)}>{t("This photo", "Hình này")}</button>
          <button type="button" className={all ? "on" : ""} aria-pressed={all} disabled={busy} onClick={() => setAll(true)}>{t(`All ${count} photos`, `Cả ${count} hình`)}</button>
        </div>}
        <label>{t("New date", "Ngày mới")}<input className="field" type="date" min="1900-01-01" value={to} disabled={busy} autoFocus onChange={(e) => setTo(e.target.value)} /></label>
        <p className="muted">{ready ? formatLong(to as DateKey) : t("Now on", "Đang ở") + ` ${formatLong(date)}`}{all && hasTexts && <><br />{t("The title, diary and comments go along.", "Tiêu đề, nhật ký và bình luận đi theo.")}</>}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-end">
          <button type="button" className="button outline" disabled={busy} onClick={close}>{t("Cancel", "Hủy")}</button>
          <button className="button primary" disabled={!ready || busy}>{busy ? t("Moving…", "Đang chuyển…") : t("Move", "Chuyển")}</button>
        </div>
      </form>
    </Dialog>
  );
}
