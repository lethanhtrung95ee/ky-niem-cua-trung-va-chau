import { type FormEvent, useState } from "react";
import { createVault, hasVault, openVault, type Secrets, WrongPassword } from "../lib/vault.ts";
import { sceneUrl } from "./Appearance.tsx";
import { background } from "./bits.tsx";
import { toAppError } from "../storage/errors.ts";
import { whoAmI } from "../storage/github.ts";
import { External, newRepoUrl, newTokenUrl } from "./Problem.tsx";
import { useSettings, useTheme } from "../lib/settings.ts";

interface Props { onOpen: (secrets: Secrets) => void; onDemo: () => void; onForget: () => void }

export function Login({ onOpen, onDemo, onForget }: Props) {
  const [settings] = useSettings();
  useTheme(settings.theme);
  const [known] = useState(hasVault);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const year = new Date().getFullYear();

  const run = async (work: () => Promise<Secrets>) => {
    setBusy(true);
    setError("");
    try {
      onOpen(await work());
    } catch (e) {
      setError(e instanceof WrongPassword ? "Mật khẩu chưa đúng." : toAppError(e).message);
      setBusy(false);
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget), text = (name: string) => String(form.get(name) ?? "");
    const password = text("password");
    if (known) return void run(() => openVault(password));
    const token = text("token").trim();
    if (!token.startsWith("github_pat_")) return setError("Hãy dùng fine-grained token, bắt đầu bằng github_pat_. Loại token cũ mở được mọi repo của bạn nên app không nhận.");
    if (password.length < 10) return setError("Mật khẩu cần ít nhất 10 ký tự.");
    if (password !== text("again")) return setError("Hai lần nhập mật khẩu chưa giống nhau.");
    void run(async () => createVault(token, await whoAmI(token), password));
  };

  return (
    <div className="login">
      <div className="wallpaper"><i style={background(sceneUrl(settings.fallback))} /></div>
      <div className="veil" />
      <form className="login-card" onSubmit={submit}>
        <h1>Memories Calendar</h1>
        {known ? (
          <p className="muted">Nhập mật khẩu để mở khóa.</p>
        ) : (
          <>
            <p className="muted">Lần đầu trên máy này, app cần một token để đọc và lưu hình trong repo riêng của bạn.</p>
            <ol>
              <li>Nếu chưa có, <External href={newRepoUrl(year)}>tạo repo memories-{year}</External> ở chế độ Private.</li>
              <li><External href={newTokenUrl}>Tạo token</External>: mục <b>Repository access</b> chọn <b>Only select repositories</b> rồi chọn các repo memories-…; quyền <b>Contents</b> để <b>Read and write</b>.</li>
              <li>Chép token vào đây và đặt mật khẩu mở khóa.</li>
            </ol>
            <label>Token<input name="token" type="password" autoComplete="off" spellCheck={false} required autoFocus /></label>
          </>
        )}
        <label>Mật khẩu mở khóa<input name="password" type="password" autoComplete={known ? "current-password" : "new-password"} required autoFocus={known} /></label>
        {!known && <label>Nhập lại mật khẩu<input name="again" type="password" autoComplete="new-password" required /></label>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>{busy ? "Đang mở…" : known ? "Mở khóa" : "Lưu và mở"}</button>
        <div className="login-links">
          <button type="button" className="link" onClick={onDemo}>Xem thử với hình mẫu</button>
          {known && <button type="button" className="link" onClick={onForget}>Quên mật khẩu, nhập token lại</button>}
        </div>
        {!known && <p className="muted small">Token được mã hóa bằng mật khẩu này rồi mới lưu trong trình duyệt. App không gửi token đi đâu ngoài GitHub.</p>}
      </form>
    </div>
  );
}
