import type { AppError } from "../storage/errors.ts";
import { repoForYear } from "../storage/github.ts";

export const newRepoUrl = (year: number) => `https://github.com/new?name=${repoForYear(year)}&visibility=private`;
export const newTokenUrl = "https://github.com/settings/personal-access-tokens/new?name=memories-calendar&expires_in=365&contents=write";
export const External = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

interface Props { error: AppError; onRetry: () => void; onForget?: () => void; onDismiss: () => void }

export function Problem({ error, onRetry, onForget, onDismiss }: Props) {
  return (
    <div className="notice" role="alert">
      <p>{error.message}</p>
      {error.kind === "no-write" && <External href="https://github.com/settings/personal-access-tokens">Mở trang token</External>}
      {error.kind === "auth" && onForget
        ? <button className="button primary" onClick={onForget}>Nhập token mới</button>
        : <button className="button outline" onClick={onRetry}>Thử lại</button>}
      <button className="button" onClick={onDismiss}>Ẩn</button>
    </div>
  );
}

export function MissingRepo({ year, onRetry }: { year: number; onRetry: () => void }) {
  return (
    <div className="notice column" role="status">
      <p><b>App chưa mở được repo {repoForYear(year)}.</b> Có thể repo chưa có, hoặc token chưa được cấp quyền. Muốn lưu hình của năm {year}:</p>
      <ol>
        <li><External href={newRepoUrl(year)}>Tạo repo {repoForYear(year)}</External>, giữ nguyên chế độ <b>Private</b>.</li>
        <li>Mở <External href="https://github.com/settings/personal-access-tokens">trang token</External>, chọn token đang dùng, bấm <b>Edit</b>, rồi thêm repo này ở mục <b>Repository access</b>.</li>
      </ol>
      <button className="button outline" onClick={onRetry}>Kiểm tra lại</button>
    </div>
  );
}
