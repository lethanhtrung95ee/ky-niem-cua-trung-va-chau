import { type FormEvent, type KeyboardEvent, useId, useState } from "react";

interface Props {
  label: string;
  initial?: string;
  multiline?: boolean;
  required?: boolean;
  /** When given, also asks who said it and offers these names. */
  authors?: string[];
  author?: string;
  onDirty: (dirty: boolean) => void;
  onSave: (text: string, author: string) => Promise<void>;
  onCancel: () => void;
}

/** A small form that keeps what was typed when saving fails. */
export function TextForm({ label, initial = "", multiline, required, authors, author = "", onDirty, onSave, onCancel }: Props) {
  const [text, setText] = useState(initial);
  const [who, setWho] = useState(author);
  const [busy, setBusy] = useState(false);
  const names = useId();
  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy || (required && !text.trim()) || (authors && !who.trim())) return;
    setBusy(true);
    try {
      await onSave(text.trim(), who.trim());
      onDirty(false);
    } catch {
      setBusy(false); // the pane shows why
    }
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      event.preventDefault(); // or the window around it would close too
      if (text === initial || confirm("Bỏ phần bạn đang viết? Nội dung chưa được lưu.")) onCancel();
    } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) void submit();
  };
  const type = (value: string) => {
    setText(value);
    onDirty(value !== initial);
  };
  return (
    <form className="text-form" onSubmit={submit} onKeyDown={keys}>
      {authors && <><input className="field" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Ai nói? Ví dụ: Mẹ" aria-label="Tên người nói" list={names} required maxLength={60} autoFocus={!who} /><datalist id={names}>{authors.map((a) => <option key={a} value={a} />)}</datalist></>}
      {multiline
        ? <textarea className="field" value={text} onChange={(e) => type(e.target.value)} placeholder={label} aria-label={label} rows={4} required={required} maxLength={10_000} autoFocus={!authors || !!who} />
        : <input className="field" value={text} onChange={(e) => type(e.target.value)} placeholder={label} aria-label={label} maxLength={200} autoFocus />}
      <div className="dialog-end">
        <button type="button" className="button outline" disabled={busy} onClick={onCancel}>Hủy</button>
        <button className="button primary" disabled={busy}>{busy ? "Đang lưu…" : "Lưu"}</button>
      </div>
    </form>
  );
}
