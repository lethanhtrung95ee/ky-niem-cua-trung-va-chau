import { type FormEvent, type KeyboardEvent, useEffect, useId, useState } from "react";

const LAST_AUTHOR = "memories.author";

interface Props {
  label: string;
  placeholder: string;
  initial?: string;
  multiline?: boolean;
  required?: boolean;
  saveLabel?: string;
  /** When given, also asks who said it and offers these names. */
  authors?: string[];
  author?: string;
  /** Empties the box after saving, for writing one comment after another. */
  clears?: boolean;
  autoFocus?: boolean;
  className?: string;
  onDirty: (dirty: boolean) => void;
  onSave: (text: string, author: string) => Promise<void>;
  /** When given, there is always a button to leave; otherwise only once something was typed. */
  onCancel?: () => void;
}

/** A framed box that is always ready to type in. Its buttons appear once there is something to save. */
export function TextForm({ label, placeholder, initial = "", multiline, required, saveLabel = "Lưu", authors, author, clears, autoFocus, className = "", onDirty, onSave, onCancel }: Props) {
  const [text, setText] = useState(initial);
  const [base, setBase] = useState(initial);
  const [who, setWho] = useState(() => author ?? (authors ? localStorage.getItem(LAST_AUTHOR) ?? "" : ""));
  const [busy, setBusy] = useState(false);
  const names = useId();
  const dirty = text !== base;

  // A newer version from another computer replaces the text, but never what is being typed.
  useEffect(() => {
    if (initial === base) return;
    if (!dirty) setText(initial);
    setBase(initial);
  }, [initial, base, dirty]);

  const type = (value: string) => {
    setText(value);
    onDirty(value !== base);
  };
  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy || (required && !text.trim()) || (authors && !who.trim())) return;
    setBusy(true);
    try {
      await onSave(text.trim(), who.trim());
      if (authors) localStorage.setItem(LAST_AUTHOR, who.trim());
      const next = clears ? "" : text.trim();
      setText(next);
      setBase(next);
      onDirty(false);
    } catch {
      // The viewer shows why. What was typed stays.
    } finally {
      setBusy(false);
    }
  };
  const cancel = () => {
    setText(base);
    onDirty(false);
    onCancel?.();
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape" && (dirty || onCancel)) {
      event.stopPropagation();
      event.preventDefault(); // or the window around it would close too
      if (!dirty || confirm("Bỏ phần bạn đang viết? Nội dung chưa được lưu.")) cancel();
    } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) void submit();
  };
  const common = { value: text, placeholder, "aria-label": label, autoFocus, disabled: busy };
  return (
    <form className={`text-form ${className}`} onSubmit={submit} onKeyDown={keys}>
      {multiline
        ? <textarea {...common} onChange={(e) => type(e.target.value)} rows={2} required={required} maxLength={10_000} />
        : <input {...common} onChange={(e) => type(e.target.value)} maxLength={200} />}
      {(dirty || onCancel) && (
        <div className="text-form-end">
          {authors && <><input className="who" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Tên bạn" aria-label="Tên người viết" list={names} required maxLength={60} /><datalist id={names}>{authors.map((a) => <option key={a} value={a} />)}</datalist></>}
          <button type="button" className="button" disabled={busy} onClick={cancel}>Hủy</button>
          <button className="button primary" disabled={busy}>{busy ? "Đang lưu…" : saveLabel}</button>
        </div>
      )}
    </form>
  );
}
