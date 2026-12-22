import { type FormEvent, type KeyboardEvent, useRef, useState } from "react";
import type { Comment } from "../storage/types.ts";
import { Icon } from "./bits.tsx";
import { TextForm } from "./TextForm.tsx";
import { t } from "../lib/lang.ts";

const LAST_AUTHOR = "memories.author";
const COLOURS = ["#b3463c", "#2f6f8f", "#7a5c1e", "#4c7a45", "#7b4a8c", "#a34e72"];

/** `names` is everyone who has written in the calendar, so that each gets a colour of their own. */
function Avatar({ name, names }: { name: string; names: string[] }) {
  const at = names.indexOf(name.trim());
  const colour = COLOURS[(at < 0 ? names.length : at) % COLOURS.length];
  return <i className="avatar" style={{ background: colour }} aria-hidden="true">{name.trim().slice(0, 1).toUpperCase()}</i>;
}

interface Props {
  messages: Comment[];
  names: string[];
  busy: boolean;
  onDirty: (box: string, dirty: boolean) => void;
  onEdit: (message: Comment, text: string) => Promise<void>;
  onDelete: (message: Comment) => void;
}

export function Messages({ messages, names, busy, onDirty, onEdit, onDelete }: Props) {
  const [editing, setEditing] = useState("");
  return messages.map((m) => (
    <div key={m.id} className="message">
      <Avatar name={m.author} names={names} />
      <div>
        {editing === m.id
          ? <TextForm className="message-form" label={t("Edit comment", "Sửa bình luận")} placeholder={t("Comment", "Bình luận")} initial={m.text} multiline required onDirty={(d) => onDirty(m.id, d)} onSave={(text) => onEdit(m, text)} onClose={() => setEditing("")} />
          : <p><b>{m.author}</b> {m.text}</p>}
      </div>
      {editing !== m.id && <span>
        <button aria-label={t("Edit comment", "Sửa bình luận")} title={t("Edit", "Sửa")} onClick={() => setEditing(m.id)}><Icon name="pencil" /></button>
        <button aria-label={t("Delete comment", "Xóa bình luận")} title={t("Delete", "Xóa")} disabled={busy} onClick={() => onDelete(m)}><Icon name="trash" /></button>
      </span>}
    </div>
  ));
}

/** The line at the bottom for writing a message. Asks for a name once and remembers it on this computer. */
export function Composer({ names, onDirty, onSend }: { names: string[]; onDirty: (dirty: boolean) => void; onSend: (text: string, author: string) => Promise<void> }) {
  const [text, setText] = useState("");
  const [author, setAuthor] = useState(() => localStorage.getItem(LAST_AUTHOR) ?? "");
  const [asking, setAsking] = useState(false); // for the name
  const [busy, setBusy] = useState(false);
  const nameBox = useRef<HTMLInputElement>(null);
  const showName = asking || (!author.trim() && !!text.trim());

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    const name = author.trim();
    if (!name) return nameBox.current?.focus();
    localStorage.setItem(LAST_AUTHOR, name);
    setAsking(false);
    if (!text.trim()) return;
    setBusy(true);
    try {
      await onSend(text.trim(), name);
      setText("");
      onDirty(false);
    } catch {
      // The viewer shows why. What was typed stays.
    } finally {
      setBusy(false);
    }
  };
  const keys = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    // On a phone, Enter starts a new line, as in other chat apps
    if (event.key === "Enter" && !event.shiftKey && !matchMedia("(pointer: coarse)").matches) {
      event.preventDefault();
      void send();
    } else if (event.key === "Escape" && text) {
      event.stopPropagation();
      event.preventDefault();
      if (!confirm(t("Discard this comment?", "Bỏ bình luận đang viết?"))) return;
      setText("");
      onDirty(false);
    }
  };
  return (
    <form noValidate className="composer" onSubmit={send} onKeyDown={keys}>
      {showName && <label>{t("Your name", "Bạn tên gì?")} <input ref={nameBox} value={author} onChange={(e) => { setAsking(true); setAuthor(e.target.value); }} placeholder={t("e.g. Trung", "Ví dụ: Trung")} list="message-names" maxLength={60} autoFocus={asking && !text} /></label>}
      <datalist id="message-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
      <div>
        {author.trim() && <button type="button" title={`${author.trim()} – ${t("click to change the name", "bấm để đổi tên")}`} aria-label={t("Change the name", "Đổi tên người viết")} onClick={() => setAsking(!asking)}><Avatar name={author} names={names} /></button>}
        <textarea value={text} rows={1} maxLength={10_000} disabled={busy} placeholder={t("Add a comment…", "Viết bình luận…")} aria-label={t("Comment", "Bình luận")} onChange={(e) => { setText(e.target.value); onDirty(!!e.target.value); }} />
        <button className="send" aria-label={t("Send", "Gửi")} title={t("Send", "Gửi")} disabled={busy || !text.trim()}><Icon name="send" /></button>
      </div>
    </form>
  );
}
