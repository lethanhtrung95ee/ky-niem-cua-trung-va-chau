import { type FormEvent, useState } from "react";
import { convertOldVault, hasOldVault, saveToken, type Secrets, WrongPassword } from "../lib/vault.ts";
import { LanguageSwitch, sceneUrl } from "./Appearance.tsx";
import { background } from "./bits.tsx";
import { toAppError } from "../storage/errors.ts";
import { whoAmI } from "../storage/github.ts";
import { External, newRepoUrl, newTokenUrl } from "./Problem.tsx";
import { sceneOf } from "../lib/settings.ts";
import { APP_NAME, t } from "../lib/lang.ts";

interface Props { onOpen: (secrets: Secrets) => void; onForget: () => void }

export function Login({ onOpen, onForget }: Props) {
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
      setError(e instanceof WrongPassword ? t("Wrong password.", "Mật khẩu chưa đúng.") : toAppError(e).message);
      setBusy(false);
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget), text = (name: string) => String(form.get(name) ?? "");
    if (!text(old ? "password" : "token").trim()) return setError(old ? t("Enter the old password first.", "Bạn nhập mật khẩu cũ đã nhé.") : t("Paste the token first.", "Bạn dán token vào ô phía trên đã nhé."));
    if (old) return void run(() => convertOldVault(text("password")));
    const token = text("token").trim();
    if (!token.startsWith("github_pat_")) return setError(t("Use a fine-grained token, which starts with github_pat_. The older kind opens all your repositories, so it is not accepted.", "Hãy dùng fine-grained token, bắt đầu bằng github_pat_. Loại token cũ mở được mọi repo của bạn nên app không nhận."));
    void run(async () => saveToken(token, await whoAmI(token)));
  };

  return (
    <div className="login">
      <div className="wallpaper"><i style={background(sceneUrl(sceneOf(new Date().getMonth() + 1)))} /></div>
      <div className="veil" />
      <form noValidate className="login-card" onSubmit={submit}>
        <LanguageSwitch />
        <h1>{APP_NAME}</h1>
        {old ? (
          <>
            <p className="muted">{t("Passwords are no longer used. Enter the old one a last time to get the saved token back.", "App không còn dùng mật khẩu nữa. Bạn nhập mật khẩu cũ một lần cuối để lấy lại token đã lưu, từ lần sau sẽ vào thẳng lịch.")}</p>
            <label>{t("Old password", "Mật khẩu cũ")}<input name="password" type="password" autoComplete="current-password" autoFocus /></label>
          </>
        ) : (
          <>
            <p className="muted">{t("The first time in this browser, a token is needed to read and save photos in your private repository.", "Lần đầu trên trình duyệt này, app cần một token để đọc và lưu hình trong repo riêng của bạn.")}</p>
            <ol>
              <li>{t("If there is none yet, ", "Nếu chưa có, ")}<External href={newRepoUrl(year)}>{t("create the repository", "tạo repo")} memories-{year}</External>{t(" as Private.", " ở chế độ Private.")}</li>
              <li><External href={newTokenUrl}>{t("Create a token", "Tạo token")}</External>{t(": under Repository access choose Only select repositories and pick the memories-… ones; set Contents to Read and write.", ": mục Repository access chọn Only select repositories rồi chọn các repo memories-…; quyền Contents để Read and write.")}</li>
              <li>{t("Paste it here. From then on the calendar opens right away.", "Chép token vào đây. Từ lần sau, mở app là vào thẳng lịch.")}</li>
            </ol>
            <label>Token<input name="token" type="password" autoComplete="off" spellCheck={false} autoFocus /></label>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>{busy ? t("Opening…", "Đang mở…") : t("Save and open", "Lưu và mở")}</button>
        {old && <button type="button" className="link" onClick={onForget}>{t("Forgot it? Enter a new token", "Quên mật khẩu, nhập token mới")}</button>}
        {!old && <p className="muted small">{t("The token is kept in this browser and sent only to GitHub. Anyone using this browser can see and change the photos, so on a shared computer use “Sign out of this browser” when you are done.", "Token được lưu trong trình duyệt này và chỉ gửi tới GitHub. Ai dùng được trình duyệt này thì xem và sửa được hình, nên trên máy lạ nhớ bấm “Thoát khỏi trình duyệt này” khi xong.")}</p>}
      </form>
    </div>
  );
}
