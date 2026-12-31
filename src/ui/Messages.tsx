import { type FormEvent, type KeyboardEvent, useState } from "react";
import type { Comment } from "../storage/types.ts";
import { Icon } from "./bits.tsx";
import { TextForm } from "./TextForm.tsx";
import { t } from "../lib/lang.ts";
import { useProfile } from "../lib/profile.ts";
import type { Library } from "../library.ts";
import { Avatar, ProfilePicker } from "./Profile.tsx";

interface Props {
  library: Library;
  messages: Comment[];
  names: string[];
  busy: boolean;
  onDirty: (box: string, dirty: boolean) => void;
  onEdit: (message: Comment, text: string) => Promise<void>;
  onDelete: (message: Comment) => void;
}

export function Messages({ library, messages, names, busy, onDirty, onEdit, onDelete }: Props) {
  const [editing, setEditing] = useState("");
  return messages.map((m) => (
    <div key={m.id} className="message">
      <Avatar library={library} name={m.author} names={names} />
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

/** The line at the bottom for writing a message. Asks once who is writing; the browser remembers it. */
export function Composer({ library, onDirty, onSend }: { library: Library; onDirty: (dirty: boolean) => void; onSend: (text: string, author: string) => Promise<void> }) {
  const profile = useProfile();
  const [text, setText] = useState("");
  const [asking, setAsking] = useState(false); // who is writing
  const [busy, setBusy] = useState(false);

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy || !text.trim() || !profile) return; // without a profile the question is on screen
    setAsking(false);
    setBusy(true);
    try {
      await onSend(text.trim(), profile.name);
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
      {(asking || !profile) && <div className="who"><b>{t("Who are you?", "Bạn là ai?")}</b><ProfilePicker library={library} onPick={() => setAsking(false)} /></div>}
      <div className="write">
        {profile && <button type="button" title={`${profile.name} – ${t("click to change", "bấm để đổi")}`} aria-label={t("Change who is writing", "Đổi người viết")} aria-expanded={asking} onClick={() => setAsking(!asking)}><Avatar library={library} name={profile.name} /></button>}
        <textarea value={text} rows={1} maxLength={10_000} disabled={busy} placeholder={t("Add a comment…", "Viết bình luận…")} aria-label={t("Comment", "Bình luận")} onChange={(e) => { setText(e.target.value); onDirty(!!e.target.value); }} />
        <button className="send" aria-label={t("Send", "Gửi")} title={t("Send", "Gửi")} disabled={busy || !text.trim() || !profile}><Icon name="send" /></button>
      </div>
    </form>
  );
}
