import { type FormEvent, useState } from "react";
import { convertOldVault, hasOldVault, saveToken, type Secrets, WrongPassword } from "../lib/vault.ts";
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
  const [old] = useState(hasOldVault);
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
    if (old) return void run(() => convertOldVault(text("password")));
    const token = text("token").trim();
    if (!token.startsWith("github_pat_")) return setError("Hãy dùng fine-grained token, bắt đầu bằng github_pat_. Loại token cũ mở được mọi repo của bạn nên app không nhận.");
    void run(async () => saveToken(token, await whoAmI(token)));
  };

  return (
    <div className="login">
      <div className="wallpaper"><i style={background(sceneUrl(settings.fallback))} /></div>
      <div className="veil" />
      <form className="login-card" onSubmit={submit}>
        <h1>Memories Calendar</h1>
        {old ? (
          <>
            <p className="muted">App không còn dùng mật khẩu nữa. Bạn nhập mật khẩu cũ một lần cuối để lấy lại token đã lưu, từ lần sau sẽ vào thẳng lịch.</p>
            <label>Mật khẩu cũ<input name="password" type="password" autoComplete="current-password" required autoFocus /></label>
          </>
        ) : (
          <>
            <p className="muted">Lần đầu trên máy này, app cần một token để đọc và lưu hình trong repo riêng của bạn.</p>
            <ol>
              <li>Nếu chưa có, <External href={newRepoUrl(year)}>tạo repo memories-{year}</External> ở chế độ Private.</li>
              <li><External href={newTokenUrl}>Tạo token</External>: mục <b>Repository access</b> chọn <b>Only select repositories</b> rồi chọn các repo memories-…; quyền <b>Contents</b> để <b>Read and write</b>.</li>
              <li>Chép token vào đây. Từ lần sau, mở app là vào thẳng lịch.</li>
            </ol>
            <label>Token<input name="token" type="password" autoComplete="off" spellCheck={false} required autoFocus /></label>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>{busy ? "Đang mở…" : "Lưu và mở"}</button>
        <div className="login-links">
          <button type="button" className="link" onClick={onDemo}>Xem thử với hình mẫu</button>
          {old && <button type="button" className="link" onClick={onForget}>Quên mật khẩu, nhập token mới</button>}
        </div>
        {!old && <p className="muted small">Token được lưu trong trình duyệt này và chỉ gửi tới GitHub. Ai dùng được trình duyệt này thì xem và sửa được hình, nên trên máy lạ nhớ bấm “Xóa token khỏi máy này” khi xong.</p>}
      </form>
    </div>
  );
}
