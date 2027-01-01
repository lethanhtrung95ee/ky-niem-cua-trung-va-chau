import { t } from "../lib/lang.ts";
import { fromUtf8, gitBlobSha, toBase64, utf8 } from "../lib/bytes.ts";
import { type DateKey, dateKey, pad, yearOf } from "../lib/dates.ts";
import { mergeDay, mergePlans } from "../lib/merge.ts";
import { isPlan, type Plan, type PlansEdit, sortPlans } from "../lib/plans.ts";
import { petPath } from "../lib/pets.ts";
import type { OurDay } from "../lib/holidays.ts";
import type { ExportedFile } from "../lib/workouts.ts";
import type { Cache } from "./cache.ts";
import { AppError } from "./errors.ts";
import { avatarPath, type Day, type DayEdit, dayFolder, type DaySummary, type ExportFile, type MonthIndex, type NewFile, type PhotoRef, type PhotoSize, type SaveProgress, type StorageProvider, summarize, upgradeDay } from "./types.ts";

export const API = import.meta.env?.VITE_API_BASE ?? "https://api.github.com";

/** Each year lives in its own repository. */
export const repoForYear = (year: number) => `memories-${year}`;
/** Training is in a repository of its own, and only read here. A Shortcut on the phone puts the files there. */
export const FITNESS_REPO = "fitness-data";
export const repoForDate = (date: DateKey) => repoForYear(yearOf(date));

interface Entry { sha: string; size: number }
const isAvatar = (path: string) => path.startsWith("avatars/");
const isPhotoFile = (path: string) => isAvatar(path) || /\/(originals|thumbs|previews)\//.test(path);
interface Repo { year: number; branch: string; commit: string | null; files: Map<string, Entry>; etag: string | null; isPrivate: boolean }
interface TreeItem { path: string; mode: "100644"; type: "blob"; sha?: string | null; content?: string }
interface Options {
  token: string;
  owner: string;
  cache: Cache;
  fetch?: typeof fetch;
  sleep?: (seconds: number) => Promise<void>;
}

const MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic" };
const clock = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;
const offlineError = () => new AppError("network", t("Can't reach GitHub. Check your connection and try again.", "Không kết nối được tới GitHub. Bạn kiểm tra lại mạng rồi thử lại."));

/** GitHub asks clients that write quickly to pause; this carries how long. */
class SlowDown extends Error {
  readonly seconds: number;
  constructor(seconds: number) {
    super("slow down");
    this.seconds = seconds;
  }
}

async function toError(response: Response): Promise<Error> {
  const { status, headers } = response;
  const message: string = await response.json().then((b) => b.message ?? "", () => "");
  if (status === 401) return new AppError("auth", t("GitHub does not accept this token. It may have expired or been revoked.", "GitHub không nhận token này. Token có thể đã hết hạn hoặc bị thu hồi."));
  if (status === 403 || status === 429) {
    if (headers.get("x-ratelimit-remaining") === "0") {
      const reset = new Date(Number(headers.get("x-ratelimit-reset")) * 1000);
      return new AppError("rate", t(`GitHub allows 5,000 requests an hour, and they are used up. Try again after ${clock(reset)}.`, `Đã chạm giới hạn 5.000 lượt mỗi giờ của GitHub. Dùng lại được từ ${clock(reset)}.`));
    }
    if (headers.has("retry-after") || /secondary rate limit/i.test(message)) return new SlowDown(Number(headers.get("retry-after")) || 60);
    return new AppError("no-write", t("The token is not allowed to do this. It needs Contents: Read and write on that year's repository.", "Token chưa được cấp quyền cho việc này. Token cần quyền Contents: Read and write trên repo của năm đó."));
  }
  return new AppError("other", `${t("GitHub answered with error", "GitHub báo lỗi")} ${status}${message ? `: ${message}` : ""}`);
}

export async function whoAmI(token: string, call: typeof fetch = (...a) => fetch(...a)): Promise<string> {
  let response: Response;
  try {
    response = await call(`${API}/user`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" }, cache: "no-store" });
  } catch {
    throw offlineError();
  }
  if (!response.ok) throw await toError(response);
  return (await response.json()).login;
}

const OUR_DAYS = "special-days.json";
const PLANS = "plans.json";

export class GitHubStorageProvider implements StorageProvider {
  onWarning?: (error: AppError) => void;
  onChange?: (year: number) => void;
  private checks = new Map<number, Promise<void>>();
  private repos = new Map<number, Promise<Repo>>();
  private uploaded = new WeakMap<Blob, Entry>(); // lets a retry skip what already went up
  private options: Required<Options>;

  constructor(options: Options) {
    this.options = { fetch: (...a) => fetch(...a), sleep: (s) => new Promise((r) => setTimeout(r, s * 1000)), ...options };
  }

  // --- Requests ---

  /** Statuses listed in `expect` are returned to the caller; other failures throw. */
  private async request(year: number, path: string, init: { method?: string; body?: unknown; raw?: boolean; etag?: string | null; expect?: number[]; graphql?: boolean; repo?: string } = {}): Promise<Response> {
    const { method = "GET", body, raw, etag, expect = [], graphql, repo = repoForYear(year) } = init;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.options.token}`,
      Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (etag) headers["If-None-Match"] = etag;
    if (body) headers["Content-Type"] = "application/json";
    let response: Response;
    try {
      // no-store: the browser would otherwise reuse an answer for a minute and hide new commits
      response = await this.options.fetch(graphql ? `${API}/graphql` : `${API}/repos/${this.options.owner}/${repo}${path}`, {
        method, headers, cache: "no-store", body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(body ? 300_000 : 60_000),
      });
    } catch {
      throw offlineError();
    }
    if (!response.ok && !expect.includes(response.status)) throw await toError(response);
    return response;
  }

  /** Runs a write, waiting when GitHub asks to slow down. */
  private async patiently<T>(work: () => Promise<T>, progress?: SaveProgress): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await work();
      } catch (e) {
        if (!(e instanceof SlowDown)) throw e;
        if (attempt === 5) throw new AppError("rate", t("GitHub asks to slow down. Wait a few minutes and try again.", "GitHub đang yêu cầu ghi chậm lại. Bạn chờ vài phút rồi thử lại."));
        progress?.status?.(t(`GitHub asks for a ${e.seconds} second pause. Saving goes on by itself…`, `GitHub yêu cầu tạm nghỉ ${e.seconds} giây, app sẽ tự làm tiếp…`));
        await this.options.sleep(e.seconds);
        progress?.status?.("");
      }
    }
  }

  // --- Repositories ---

  private repo(year: number): Promise<Repo> {
    let repo = this.repos.get(year);
    if (!repo) {
      repo = this.open(year);
      repo.catch(() => this.repos.delete(year));
      this.repos.set(year, repo);
    }
    return repo;
  }

  /** The first time, answers with what this computer already has and checks GitHub in the background. */
  private async open(year: number): Promise<Repo> {
    if (this.checks.has(year)) return this.openLatest(year);
    const saved = await this.options.cache.get(`repo:${year}`);
    if (!saved) return this.openLatest(year);
    const { files, ...rest } = JSON.parse(fromUtf8(saved));
    const repo: Repo = { ...rest, files: new Map(files), etag: null };
    this.checks.set(year, this.check(year, repo));
    return repo;
  }

  private async check(year: number, shown: Repo) {
    let latest: Repo | undefined;
    try {
      latest = await this.openLatest(year);
    } catch (e) {
      // Offline: keep showing what is here. Otherwise ask again, so that the screens get the error.
      if (e instanceof AppError && e.kind === "network") return this.onWarning?.(e);
    }
    if ((await this.repos.get(year)?.catch(() => undefined)) !== shown) return; // saved or refreshed meanwhile
    if (latest) this.repos.set(year, Promise.resolve(latest));
    else this.repos.delete(year);
    if (latest?.commit !== shown.commit) this.onChange?.(year);
  }

  private async openLatest(year: number): Promise<Repo> {
    const response = await this.request(year, "", { expect: [404] });
    if (response.status === 404) throw new AppError("missing-repo", t(`There is no repository ${repoForYear(year)}, or the token has no access to it.`, `Chưa có repo ${repoForYear(year)}, hoặc token chưa được cấp quyền vào repo đó.`), year);
    const info = await response.json();
    return this.sync({ year, branch: info.default_branch, commit: null, files: new Map(), etag: null, isPrivate: info.private === true });
  }

  /** Returns the same object when nothing changed, or a new one matching the latest commit. */
  private async sync(repo: Repo): Promise<Repo> {
    const ref = await this.request(repo.year, `/git/ref/heads/${repo.branch}`, { etag: repo.etag, expect: [304, 404, 409] });
    if (ref.status === 304) return repo;
    if (ref.status !== 200) return repo.commit === null ? repo : { ...repo, commit: null, files: new Map(), etag: null }; // empty repository
    const commit: string = (await ref.json()).object.sha, etag = ref.headers.get("etag");
    if (commit === repo.commit) return Object.assign(repo, { etag });
    const saved = await this.options.cache.get(`repo:${repo.year}`);
    const old: { commit: string; files: [string, Entry][] } | null = saved && JSON.parse(fromUtf8(saved));
    if (old) {
      if (old.commit === commit) return { ...repo, commit, etag, files: new Map(old.files) };
    }
    const tree = await (await this.request(repo.year, `/git/trees/${commit}?recursive=1`)).json();
    if (tree.truncated) throw new AppError("other", t(`Repository ${repoForYear(repo.year)} has more files than GitHub can list.`, `Repo ${repoForYear(repo.year)} có quá nhiều file nên GitHub không trả về đủ danh sách.`));
    const files = new Map<string, Entry>();
    for (const item of tree.tree) if (item.type === "blob") files.set(item.path, { sha: item.sha, size: item.size });
    const next = { ...repo, commit, etag, files };
    await this.dropDeleted([...repo.files, ...(old?.files ?? [])], files);
    await this.remember(next);
    return next;
  }

  private remember({ year, branch, commit, isPrivate, files }: Repo) {
    return this.options.cache.put(`repo:${year}`, utf8(JSON.stringify({ year, branch, commit, isPrivate, files: [...files] })));
  }

  /** Photos deleted here or on another computer must not stay in this computer's cache. */
  private async dropDeleted(before: Iterable<[string, Entry]>, now: Map<string, Entry>) {
    const used = new Set([...now.values()].map((e) => e.sha));
    const gone = new Set([...before].filter(([path, e]) => isPhotoFile(path) && !used.has(e.sha)).map(([, e]) => e.sha));
    await Promise.all([...gone].map((sha) => this.options.cache.delete(sha)));
  }

  async refresh(year: number): Promise<boolean> {
    const known = await this.repos.get(year)?.catch(() => undefined);
    if (!known) return true; // it failed to open before, so let the screens try again
    const next = await this.sync(known);
    this.repos.set(year, Promise.resolve(next));
    return next !== known;
  }

  // --- Reading ---

  private async read(repo: Repo, path: string, keep = true): Promise<Uint8Array<ArrayBuffer> | null> {
    const entry = repo.files.get(path);
    if (!entry) return null;
    // A Git id describes the content, so a cached copy can never be out of date.
    const cached = await this.options.cache.get(entry.sha);
    if (cached) return cached;
    const response = await this.patiently(() => this.request(repo.year, `/git/blobs/${entry.sha}`, { raw: true }));
    const bytes = new Uint8Array(await response.arrayBuffer().catch(() => { throw offlineError(); }));
    if (keep) await this.options.cache.put(entry.sha, bytes);
    return bytes;
  }
  private async readJson<T>(repo: Repo, path: string): Promise<T | null> {
    const bytes = await this.read(repo, path);
    if (!bytes) return null;
    try {
      return JSON.parse(fromUtf8(bytes));
    } catch {
      throw new AppError("other", t(`File ${path} in ${repoForYear(repo.year)} is damaged and cannot be read.`, `File ${path} trong repo ${repoForYear(repo.year)} bị hỏng, không đọc được.`));
    }
  }

  private async readDay(repo: Repo, date: DateKey): Promise<Day | null> {
    const day = await this.readJson<Day>(repo, `${dayFolder(date)}/day.json`);
    return day && upgradeDay(day);
  }

  private async readMonth(repo: Repo, month: string): Promise<DaySummary[]> {
    const index = await this.readJson<MonthIndex>(repo, `${month}/index.json`);
    if (index) return index.days;
    // No summary: rebuild it from the days themselves.
    const dates = [...repo.files.keys()].map((p) => /^(\d\d)\/(\d\d)\/day\.json$/.exec(p)).filter((m) => m?.[1] === month).map((m) => dateKey(repo.year, Number(m![1]), Number(m![2])));
    const days = await Promise.all(dates.map((d) => this.readDay(repo, d)));
    return days.filter((d) => d !== null).map(summarize);
  }

  async getMonth(y: number, m: number): Promise<MonthIndex> {
    return { days: await this.readMonth(await this.repo(y), pad(m)) };
  }

  async getDay(date: DateKey): Promise<Day | null> {
    return this.readDay(await this.repo(yearOf(date)), date);
  }

  async getDayVersions(year: number): Promise<Map<DateKey, string>> {
    const versions = new Map<DateKey, string>();
    for (const [path, { sha }] of (await this.repo(year)).files) {
      const m = /^(\d\d)\/(\d\d)\/day\.json$/.exec(path);
      if (m) versions.set(`${year}-${m[1]}-${m[2]}`, sha);
    }
    return versions;
  }

  async getOurDays(year: number): Promise<OurDay[] | null> {
    const days = await this.readJson<OurDay[]>(await this.repo(year), OUR_DAYS);
    return Array.isArray(days) ? days.filter((d) => typeof d?.date === "string" && !!d.en && !!d.vi) : null;
  }

  private async readPlans(repo: Repo): Promise<Plan[]> {
    const plans = await this.readJson<Plan[]>(repo, PLANS);
    return Array.isArray(plans) ? plans.filter(isPlan) : [];
  }
  async getPlans(year: number): Promise<Plan[]> {
    return this.readPlans(await this.repo(year));
  }

  async getAvatar(year: number, id: string): Promise<Blob | null> {
    const bytes = await this.read(await this.repo(year), avatarPath(id));
    return bytes && new Blob([bytes], { type: "image/jpeg" });
  }

  async getPet(year: number, id: string): Promise<Blob | null> {
    const bytes = await this.read(await this.repo(year), petPath(id));
    return bytes && new Blob([bytes], { type: "image/png" });
  }

  async getImage(date: DateKey, photo: PhotoRef, size: PhotoSize): Promise<Blob> {
    const repo = await this.repo(yearOf(date));
    const file = size === "thumb" ? photo.thumb : size === "preview" ? (photo.preview ?? photo.original) : photo.original;
    const bytes = await this.read(repo, `${dayFolder(date)}/${file}`, size !== "original");
    if (!bytes) throw new AppError("other", t(`File ${file} of ${date} was not found.`, `Không tìm thấy file ${file} của ngày ${date}.`));
    return new Blob([bytes], { type: MIME[file.split(".").pop()!] ?? "application/octet-stream" });
  }

  async findPhoto(year: number, id: string): Promise<DateKey | null> {
    await this.repo(year);
    await this.checks.get(year);
    for (const path of (await this.repo(year)).files.keys()) {
      const m = /^(\d\d)\/(\d\d)\/originals\/([0-9a-f]+)\./.exec(path);
      if (m?.[3] === id) return `${year}-${m[1]}-${m[2]}`;
    }
    return null;
  }

  async listForExport(year: number): Promise<ExportFile[]> {
    await this.repo(year);
    await this.checks.get(year);
    const repo = await this.repo(year);
    return [...repo.files].filter(([path]) => !/^pets\/|\/(thumbs|previews)\//.test(path)).map(([path, { size }]) => ({
      path, size, read: async () => new Blob([(await this.read(repo, path, false))!]),
    }));
  }

  // --- Training ---

  async getWorkoutFiles(saved = false): Promise<ExportedFile[] | null> {
    const LIST = "fitness:files", { cache } = this.options;
    const from = (path: string, more: { raw?: boolean; expect?: number[] } = {}) => this.patiently(() => this.request(0, path, { repo: FITNESS_REPO, ...more }));
    let files: { name: string; sha: string }[];
    if (saved) {
      const list = await cache.get(LIST);
      if (!list) return null;
      files = JSON.parse(fromUtf8(list));
    } else {
      const answer = await from("/git/trees/HEAD?recursive=1", { expect: [404, 409] });
      if (answer.status === 404) throw new AppError("missing-repo", t(`The token has no access to ${FITNESS_REPO}.`, `Token chưa được cấp quyền vào repo ${FITNESS_REPO}.`));
      const items: { path: string; type: string; sha: string; size: number }[] = answer.status === 409 ? [] : (await answer.json()).tree;
      files = items.filter((i) => i.type === "blob" && i.size > 0 && /^inbox\/[^/]+\.xlsx$/i.test(i.path)).map((i) => ({ name: i.path.slice(6), sha: i.sha }));
    }
    const out: ExportedFile[] = [], todo = [...files];
    const worker = async () => {
      for (let file = todo.pop(); file; file = todo.pop()) {
        const { name, sha } = file;
        let bytes = await cache.get(sha);
        if (!bytes && saved) continue;
        if (!bytes) {
          bytes = new Uint8Array(await (await from(`/git/blobs/${sha}`, { raw: true })).arrayBuffer().catch(() => { throw offlineError(); }));
          await cache.put(sha, bytes);
        }
        out.push({ name, bytes });
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (!saved) await cache.put(LIST, utf8(JSON.stringify(files)));
    return out;
  }

  // --- Saving ---

  private async upload(year: number, file: NewFile, progress?: SaveProgress): Promise<Entry> {
    const known = this.uploaded.get(file.blob);
    if (known) return known;
    const bytes = new Uint8Array(await file.blob.arrayBuffer());
    const response = await this.patiently(() => this.request(year, "/git/blobs", { method: "POST", body: { content: toBase64(bytes), encoding: "base64" } }), progress);
    const entry = { sha: (await response.json()).sha, size: bytes.length };
    this.uploaded.set(file.blob, entry);
    if (!file.path.includes("/originals/")) await this.options.cache.put(entry.sha, bytes);
    return entry;
  }

  /** Uploads photo by photo, two at a time. One bad photo does not stop the others. */
  private async uploadAll(year: number, files: NewFile[], progress?: SaveProgress): Promise<Map<string, Entry>> {
    const byPhoto = Object.entries(Object.groupBy(files, (f) => f.photoId));
    const out = new Map<string, Entry>();
    const failed: unknown[] = [];
    const worker = async () => {
      for (let next = byPhoto.shift(); next; next = byPhoto.shift()) {
        const [id, group] = next;
        progress?.photo?.(id, "uploading");
        try {
          for (const file of group!) out.set(file.path, await this.upload(year, file, progress));
          progress?.photo?.(id, "done");
        } catch (e) {
          failed.push(e);
          progress?.photo?.(id, "failed");
        }
      }
    };
    await Promise.all([worker(), worker()]);
    if (failed.length) {
      const reason = failed[0] instanceof AppError && failed[0].kind !== "other" ? `${failed[0].message} ` : "";
      throw new AppError("upload", reason + t(`${failed.length} could not be uploaded, so nothing was saved yet. Press "Try again": the ones already up are not sent twice.`, `Có ${failed.length} hình chưa tải lên được nên chưa lưu gì. Bấm "Thử lại": những hình đã lên rồi không phải tải lại.`));
    }
    return out;
  }

  async save(year: number, edits: DayEdit[], files: NewFile[], message: string, progress?: SaveProgress, plans?: PlansEdit): Promise<Day[]> {
    // Checked every time: photos must never reach a repository that was made public.
    const response = await this.request(year, "", { expect: [404] });
    if (response.status === 404) throw new AppError("missing-repo", t(`There is no repository ${repoForYear(year)}, or the token has no access to it.`, `Chưa có repo ${repoForYear(year)}, hoặc token chưa được cấp quyền vào repo đó.`), year);
    if ((await response.json()).private !== true) throw new AppError("public-repo", t(`Repository ${repoForYear(year)} is public, so nothing is saved there. Make it Private in its GitHub settings.`, `Repo ${repoForYear(year)} đang để công khai nên app không lưu vào đó. Hãy đổi repo sang Private trong Settings của GitHub.`));

    let repo = await this.repo(year);
    if (repo.commit === null) {
      // The Git Data API needs a first commit; the Contents API can create one.
      await this.patiently(() => this.request(year, "/contents/README.md", { method: "PUT", expect: [409, 422], body: { message: "Start the year", content: toBase64(utf8(`# ${repoForYear(year)}\n\nPhotos and notes saved by Memories Calendar. Keep this repository private.\n`)) } }));
      repo = await this.sync(repo);
      this.repos.set(year, Promise.resolve(repo));
    }
    const uploads = await this.uploadAll(year, files, progress);

    for (let attempt = 0; attempt < 6; attempt++) {
      repo = await this.sync(repo);
      const result = await this.commit(repo, edits, uploads, message, progress, plans);
      if (result) {
        this.repos.set(year, Promise.resolve(result.repo));
        await this.remember(result.repo);
        return result.days;
      }
      // Another computer saved first: read its version, merge again, retry.
      repo.etag = null;
      await this.options.sleep(attempt * 0.5);
    }
    throw new AppError("other", t("Another computer keeps writing to this repository. Try again in a few minutes.", "Repo đang được máy khác ghi liên tục nên chưa lưu được. Bạn thử lại sau ít phút."));
  }

  /** Writes everything as one commit. Returns null when someone else committed in between. */
  private async commit(repo: Repo, edits: DayEdit[], uploads: Map<string, Entry>, message: string, progress?: SaveProgress, plans?: PlansEdit) {
    const { year } = repo;
    const items = new Map<string, TreeItem>();
    const changed = new Map<string, Entry | null>();
    const write = async (path: string, value: unknown) => {
      const content = `${JSON.stringify(value, null, 2)}\n`, bytes = utf8(content), sha = await gitBlobSha(bytes);
      if (repo.files.get(path)?.sha === sha) return;
      items.set(path, { path, mode: "100644", type: "blob", content });
      changed.set(path, { sha, size: bytes.length });
      await this.options.cache.put(sha, bytes);
    };
    const remove = (path: string) => {
      if (!repo.files.has(path)) return;
      items.set(path, { path, mode: "100644", type: "blob", sha: null });
      changed.set(path, null);
    };

    for (const [path, entry] of uploads) if (isAvatar(path) && repo.files.get(path)?.sha !== entry.sha) {
      items.set(path, { path, mode: "100644", type: "blob", sha: entry.sha });
      changed.set(path, entry);
    }
    if (plans) {
      const merged = mergePlans(plans, await this.readPlans(repo));
      if (merged.length) await write(PLANS, sortPlans(merged));
      else remove(PLANS);
    }
    const days: Day[] = [];
    for (const { base, mine } of edits) {
      const folder = dayFolder(mine.date), theirs = await this.readDay(repo, mine.date);
      const day = mergeDay(base, mine, theirs);
      // A photo moved here from another day of the year: its files are in the repository already.
      const files = new Map(uploads);
      for (const p of day.photos) if (!base?.photos.some((x) => x.id === p.id)) for (const file of [p.original, p.thumb, p.preview]) {
        const path = `${folder}/${file}`, held = file && !files.has(path) && !repo.files.has(path) && [...repo.files].find(([other]) => other.slice(6) === file);
        if (held) files.set(path, held[1]);
      }
      // A photo whose file was deleted elsewhere cannot be kept.
      day.photos = day.photos.filter((p) => files.has(`${folder}/${p.original}`) || repo.files.has(`${folder}/${p.original}`));
      days.push(day);

      const kept = new Set(day.photos.map((p) => p.id));
      for (const p of day.photos) for (const file of [p.original, p.thumb, p.preview]) {
        const path = `${folder}/${file}`, entry = file && files.get(path);
        if (!entry || repo.files.get(path)?.sha === entry.sha) continue;
        items.set(path, { path, mode: "100644", type: "blob", sha: entry.sha });
        changed.set(path, entry);
      }
      for (const p of [...(base?.photos ?? []), ...(theirs?.photos ?? [])]) {
        if (!kept.has(p.id)) for (const file of [p.original, p.thumb, p.preview]) if (file) remove(`${folder}/${file}`);
      }
      if (day.photos.length) await write(`${folder}/day.json`, day);
      else remove(`${folder}/day.json`);
    }
    for (const month of new Set(days.map((d) => d.date.slice(5, 7)))) {
      const mine = days.filter((d) => d.date.slice(5, 7) === month);
      const others = (await this.readMonth(repo, month)).filter((s) => !mine.some((d) => d.date === s.date));
      const summaries = [...others, ...mine.filter((d) => d.photos.length).map(summarize)].sort((a, b) => a.date.localeCompare(b.date));
      if (summaries.length) await write(`${month}/index.json`, { days: summaries });
      else remove(`${month}/index.json`);
    }
    if (!items.size) return { repo, days };

    // Git keeps every file of every earlier commit. To really delete a photo, the year starts over from
    // one commit with today's content, and the commits that still held the photo are dropped.
    // The same goes for a picture of a person that was replaced.
    // A photo that only moved to another day is still there, so it is no reason for that.
    const next = new Map(repo.files);
    for (const [path, entry] of changed) if (entry) next.set(path, entry); else next.delete(path);
    const used = new Set([...next.values()].map((e) => e.sha));
    const purge = [...changed].some(([path, entry]) => (!entry || isAvatar(path)) && isPhotoFile(path) && repo.files.has(path) && !used.has(repo.files.get(path)!.sha));

    const post = async (path: string, body: unknown) => (await this.patiently(() => this.request(year, path, { method: "POST", body }), progress)).json();
    const parent = await (await this.request(year, `/git/commits/${repo.commit}`)).json();
    const tree = await post("/git/trees", { base_tree: parent.tree.sha, tree: [...items.values()] });
    const commit = await post("/git/commits", { message, tree: tree.sha, parents: purge ? [] : [repo.commit] });
    // force: false makes GitHub refuse if the branch moved, which is how conflicts are noticed.
    const moved = purge ? { ok: await this.replaceHistory(repo, commit.sha, progress) } : await this.patiently(() => this.request(year, `/git/refs/heads/${repo.branch}`, { method: "PATCH", body: { sha: commit.sha, force: false }, expect: [409, 422] }), progress);
    if (!moved.ok) return null;

    if (purge) await this.dropDeleted(repo.files, next);
    return { repo: { ...repo, commit: commit.sha as string, etag: null, files: next }, days };
  }

  /** Points the branch at a commit without a past. Returns false when someone else saved in between. */
  private async replaceHistory(repo: Repo, sha: string, progress?: SaveProgress): Promise<boolean> {
    const { year, branch } = repo;
    // The REST API cannot replace history and check for other people's commits in one step; GraphQL can.
    const { node_id } = await (await this.request(year, "")).json();
    const query = "mutation($id: ID!, $ref: GitRefname!, $from: GitObjectID!, $to: GitObjectID!) { updateRefs(input: { repositoryId: $id, refUpdates: [{ name: $ref, beforeOid: $from, afterOid: $to, force: true }] }) { clientMutationId } }";
    const reply = await this.patiently(() => this.request(year, "", { method: "POST", graphql: true, expect: [400, 401, 403, 404, 422], body: { query, variables: { id: node_id, ref: `refs/heads/${branch}`, from: repo.commit, to: sha } } }), progress);
    if (reply.ok && !(await reply.json()).errors) return true;
    // GraphQL does not say why it refused, so look.
    const now = (await (await this.request(year, `/git/ref/heads/${branch}`)).json()).object.sha;
    if (now !== repo.commit) return now === sha;
    await this.patiently(() => this.request(year, `/git/refs/heads/${branch}`, { method: "PATCH", body: { sha, force: true } }), progress);
    return true;
  }
}
