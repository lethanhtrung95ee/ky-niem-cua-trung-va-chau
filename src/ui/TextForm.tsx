import { type FormEvent, type KeyboardEvent, useState } from "react";
import { t } from "../lib/lang.ts";

const LEAVE = t("Discard what you wrote? It is not saved yet.", "Bỏ phần bạn đang viết? Nội dung chưa được lưu.");

interface FormProps {
  label: string;
  placeholder: string;
  hint?: string;
  initial: string;
  multiline?: boolean;
  required?: boolean;
  className?: string;
  onDirty: (dirty: boolean) => void;
  onSave: (text: string) => Promise<void>;
  onClose: () => void;
}

/** A box for changing one text. It closes once the text is saved and keeps what was typed when that fails. */
export function TextForm({ label, placeholder, hint, initial, multiline, required, className = "", onDirty, onSave, onClose }: FormProps) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const close = () => {
    onDirty(false);
    onClose();
  };
  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy || (required && !text.trim())) return;
    if (text.trim() === initial) return close();
    setBusy(true);
    try {
      await onSave(text.trim());
      close();
    } catch {
      setBusy(false); // the viewer shows why
    }
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      event.preventDefault(); // or the window around it would close too
      if (text === initial || confirm(LEAVE)) close();
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing && (!multiline || event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void submit();
    }
  };
  const common = {
    value: text, placeholder, "aria-label": label, autoFocus: true, disabled: busy,
    onFocus: (e: { target: HTMLTextAreaElement }) => e.target.setSelectionRange(text.length, text.length),
  };
  const type = (value: string) => {
    setText(value);
    onDirty(value !== initial);
  };
  return (
    <form noValidate className={`text-form ${className}`} onSubmit={submit} onKeyDown={keys}>
      {multiline
        ? <textarea {...common} onChange={(e) => type(e.target.value)} rows={3} maxLength={10_000} />
        : <textarea {...common} onChange={(e) => type(e.target.value.replace(/\n/g, " "))} rows={1} maxLength={200} />}
      <div className="text-form-end">
        {hint && <small>{hint}</small>}
        <button type="button" className="button" disabled={busy} onClick={close}>{t("Cancel", "Hủy")}</button>
        <button className="button primary" disabled={busy || (required && !text.trim())}>{busy ? t("Saving…", "Đang lưu…") : t("Save", "Lưu")}</button>
      </div>
    </form>
  );
}
