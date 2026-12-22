import type { AppError } from "../storage/errors.ts";
import { repoForYear } from "../storage/github.ts";
import { t } from "../lib/lang.ts";

export const newRepoUrl = (year: number) => `https://github.com/new?name=${repoForYear(year)}&visibility=private`;
export const newTokenUrl = "https://github.com/settings/personal-access-tokens/new?name=memories-calendar&expires_in=365&contents=write";
export const External = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

interface Props { error: AppError; onRetry: () => void; onForget?: () => void; onDismiss: () => void }

export function Problem({ error, onRetry, onForget, onDismiss }: Props) {
  return (
    <div className="notice" role="alert">
      <p>{error.message}</p>
      {error.kind === "no-write" && <External href="https://github.com/settings/personal-access-tokens">{t("Open the token page", "Mở trang token")}</External>}
      {error.kind === "auth" && onForget
        ? <button className="button primary" onClick={onForget}>{t("Enter a new token", "Nhập token mới")}</button>
        : <button className="button outline" onClick={onRetry}>{t("Try again", "Thử lại")}</button>}
      <button className="button" onClick={onDismiss}>{t("Hide", "Ẩn")}</button>
    </div>
  );
}

export function MissingRepo({ year, onRetry }: { year: number; onRetry: () => void }) {
  return (
    <div className="notice column" role="status">
      <p>{t(`Repository ${repoForYear(year)} cannot be opened. It may not exist yet, or the token has no access to it. To keep photos of ${year}:`, `App chưa mở được repo ${repoForYear(year)}. Có thể repo chưa có, hoặc token chưa được cấp quyền. Muốn lưu hình của năm ${year}:`)}</p>
      <ol>
        <li><External href={newRepoUrl(year)}>{t("Create the repository", "Tạo repo")} {repoForYear(year)}</External>{t(" and leave it Private.", ", giữ nguyên chế độ Private.")}</li>
        <li>{t("Open the ", "Mở ")}<External href="https://github.com/settings/personal-access-tokens">{t("token page", "trang token")}</External>{t(", choose the token you use, press Edit, and add this repository under Repository access.", ", chọn token đang dùng, bấm Edit, rồi thêm repo này ở mục Repository access.")}</li>
      </ol>
      <button className="button outline" onClick={onRetry}>{t("Check again", "Kiểm tra lại")}</button>
    </div>
  );
}
