import { beforeEach, describe, expect, it } from "vitest";
import { holidaysOn, setOurDays } from "../src/lib/holidays.ts";
import { Library } from "../src/library.ts";
import { memoryCache } from "../src/storage/cache.ts";
import { GitHubStorageProvider, repoForDate, whoAmI } from "../src/storage/github.ts";
import type { Day, DayEdit, NewFile, Photo } from "../src/storage/types.ts";
import { FakeGitHub } from "./fake-github.ts";

let hub: FakeGitHub;
const slept: number[] = [];
const computer = (cache = memoryCache()) => new GitHubStorageProvider({ token: hub.token, owner: "tester", cache, fetch: hub.fetch, sleep: async (s) => void slept.push(s) });

const photo = (id: string, more: Partial<Photo> = {}): Photo => ({ id, original: `originals/${id}.jpg`, thumb: `thumbs/${id}.jpg`, ...more });
function added(date: string, ids: string[], title = ""): { edit: DayEdit; files: NewFile[] } {
  const folder = date.slice(5).replace("-", "/");
  return {
    edit: { base: null, mine: { date, title, photos: ids.map((i) => photo(i)), comments: [] } },
    files: ids.flatMap((id) => ["originals", "thumbs"].map((kind) => ({ path: `${folder}/${kind}/${id}.jpg`, blob: new Blob([kind + id]), photoId: id }))),
  };
}
const add = (p: GitHubStorageProvider, date: string, ids: string[], title = "") => {
  const { edit, files } = added(date, ids, title);
  return p.save(Number(date.slice(0, 4)), [edit], files, "Add photos");
};
const change = (day: Day, more: Partial<Day>): DayEdit => ({ base: day, mine: { ...structuredClone(day), ...more } });

beforeEach(() => {
  hub = new FakeGitHub();
  hub.create("memories-2026");
  slept.length = 0;
});

describe("choosing the repository", () => {
  it("follows the year of the day", () => {
    expect(repoForDate("2026-12-31")).toBe("memories-2026");
    expect(repoForDate("2027-01-01")).toBe("memories-2027");
  });
  it("reads and writes only that year's repository", async () => {
    hub.create("memories-2027");
    const app = computer();
    await add(app, "2026-12-31", ["aa"]);
    await add(app, "2027-01-01", ["bb"]);
    expect([...hub.files("memories-2026").keys()].sort()).toEqual(["12/31/day.json", "12/31/originals/aa.jpg", "12/31/thumbs/aa.jpg", "12/index.json", "README.md"]);
    expect(hub.files("memories-2027").has("01/01/originals/bb.jpg")).toBe(true);
    expect((await computer().getMonth(2027, 1)).days[0].count).toBe(1);
  });
});

describe("saving", () => {
  it("puts photos and JSON in one commit that another computer can read", async () => {
    await add(computer(), "2026-12-21", ["aa", "bb"], "Tiệc cuối năm");
    expect(hub.history("memories-2026")).toEqual(["Add photos", "init"]);
    const other = computer();
    expect((await other.getMonth(2026, 12)).days).toMatchObject([{ date: "2026-12-21", title: "Tiệc cuối năm", count: 2 }]);
    expect(await (await other.getImage("2026-12-21", photo("bb"), "thumb")).text()).toBe("thumbsbb");
    expect(await other.findPhoto(2026, "aa")).toBe("2026-12-21");
    expect(await other.findPhoto(2026, "zz")).toBeNull();
  });
  it("starts an empty repository", async () => {
    hub.create("memories-2025", { empty: true });
    const app = computer();
    expect((await app.getMonth(2025, 3)).days).toEqual([]);
    hub.intercept = (c) => (c.path.endsWith("/git/blobs") ? { status: 502 } : undefined);
    await expect(add(app, "2025-03-02", ["aa"])).rejects.toMatchObject({ kind: "upload" });
    hub.intercept = undefined;
    await add(app, "2025-03-02", ["aa"]);
    expect(hub.history("memories-2025")).toEqual(["Add photos", "Start the year"]);
    expect(hub.files("memories-2025").has("03/02/day.json")).toBe(true);
  });
  it("refuses a public repository", async () => {
    hub.create("memories-2024", { isPrivate: false });
    await expect(add(computer(), "2024-01-01", ["aa"])).rejects.toMatchObject({ kind: "public-repo" });
    expect(hub.calls.some((c) => c.method === "POST")).toBe(false);
  });
  it("removes files of a deleted photo, and the whole day with the last one", async () => {
    const app = computer();
    const [day] = await add(app, "2026-12-21", ["aa", "bb"]);
    const [left] = await app.save(2026, [change(day, { photos: [photo("aa")] })], [], "Delete");
    expect(hub.files("memories-2026").has("12/21/originals/bb.jpg")).toBe(false);
    await app.save(2026, [change(left, { photos: [] })], [], "Delete");
    expect([...hub.files("memories-2026").keys()]).toEqual(["README.md"]);
  });
  it("commits nothing when a photo fails, then retries only that photo", async () => {
    const app = computer(), { edit, files } = added("2026-12-21", ["aa", "bb"]), states: string[] = [];
    let broken = true;
    hub.intercept = (c) => (broken && c.path.endsWith("/git/blobs") && Buffer.from(c.body.content, "base64").toString() === "originalsbb" ? { status: 502 } : undefined);
    await expect(app.save(2026, [edit], files, "Add", { photo: (id, s) => states.push(`${id} ${s}`) })).rejects.toMatchObject({ kind: "upload" });
    expect(states).toContain("aa done");
    expect(states).toContain("bb failed");
    expect(hub.history("memories-2026")).toEqual(["init"]);
    broken = false;
    hub.calls = [];
    await app.save(2026, [edit], files, "Add");
    expect(hub.calls.filter((c) => c.path.endsWith("/git/blobs"))).toHaveLength(2);
  });
  it("waits when GitHub asks it to slow down", async () => {
    let times = 2;
    hub.intercept = (c) => (c.method === "POST" && times-- > 0 ? { status: 403, headers: { "retry-after": "30" }, body: { message: "You have exceeded a secondary rate limit" } } : undefined);
    await add(computer(), "2026-12-21", ["aa"]);
    expect(slept.filter((s) => s === 30)).toHaveLength(2);
  });
});

describe("two computers", () => {
  it("keeps both sides when they save at the same moment", async () => {
    const a = computer(), b = computer();
    const [day] = await add(a, "2026-12-21", ["aa"], "Cũ");
    await b.getDay("2026-12-21");
    // b saves just before a moves the branch, so a is refused once and has to merge
    let raced = false;
    const saved: Promise<unknown>[] = [];
    hub.intercept = (c) => {
      if (raced || c.method !== "PATCH") return;
      raced = true;
      saved.push(b.save(2026, [change(day, { note: "Từ máy B" })], [], "B"));
      return { status: 422, body: { message: "Update is not a fast forward" } };
    };
    const [result] = await a.save(2026, [change(day, { title: "Mới" })], [], "A");
    await Promise.all(saved);
    const final = (await computer().getDay("2026-12-21"))!;
    expect(final.title).toBe("Mới");
    expect(final.note).toBe("Từ máy B");
    expect(result.title).toBe("Mới");
  });
  it("merges with a version it had not seen yet, and updates the month", async () => {
    const a = computer(), b = computer();
    await b.getMonth(2026, 12);
    await add(a, "2026-12-21", ["aa"]);
    await add(b, "2026-12-21", ["bb"]);
    await add(a, "2026-12-22", ["cc"]);
    expect((await computer().getMonth(2026, 12)).days.map((d) => [d.date, d.count])).toEqual([["2026-12-21", 2], ["2026-12-22", 1]]);
  });
  it("drops a photo whose files were deleted on the other computer", async () => {
    const a = computer(), b = computer();
    const [day] = await add(a, "2026-12-21", ["aa", "bb"]);
    await b.save(2026, [change(day, { photos: [photo("aa")] })], [], "Delete bb");
    const [result] = await a.save(2026, [change(day, { photos: [photo("aa"), photo("bb", { name: "x" })] })], [], "Note");
    expect(result.photos.map((p) => p.id)).toEqual(["aa"]);
  });
  it("notices new commits on refresh", async () => {
    const a = computer(), b = computer();
    await b.getMonth(2026, 12);
    expect(await b.refresh(2026)).toBe(false);
    await add(a, "2026-12-21", ["aa"]);
    expect(await b.refresh(2026)).toBe(true);
    expect((await b.getMonth(2026, 12)).days).toHaveLength(1);
  });
});

describe("opening again on the same computer", () => {
  it("shows the saved version without waiting, then reports what changed", async () => {
    const cache = memoryCache();
    await add(computer(cache), "2026-12-21", ["aa"]);
    await computer(cache).getMonth(2026, 12);
    const app = computer(cache), changed: number[] = [];
    await add(computer(), "2026-12-22", ["bb"]);
    const change = new Promise<void>((resolve) => { app.onChange = (year) => { changed.push(year); resolve(); }; });
    expect((await app.getMonth(2026, 12)).days.map((d) => d.date)).toEqual(["2026-12-21"]);
    await change;
    expect((await app.getMonth(2026, 12)).days.map((d) => d.date)).toEqual(["2026-12-21", "2026-12-22"]);
    expect(changed).toEqual([2026]);
  });
  it("says nothing when nothing changed", async () => {
    const cache = memoryCache();
    await add(computer(cache), "2026-12-21", ["aa"]);
    const app = computer(cache);
    app.onChange = () => { throw new Error("nothing changed"); };
    await app.getMonth(2026, 12);
    expect(await app.findPhoto(2026, "aa")).toBe("2026-12-21"); // waits for the check
  });
  it("reports an expired token instead of showing old photos silently", async () => {
    const cache = memoryCache();
    await add(computer(cache), "2026-12-21", ["aa"]);
    const app = computer(cache);
    hub.intercept = () => ({ status: 401, body: { message: "Bad credentials" } });
    const change = new Promise<void>((resolve) => { app.onChange = () => resolve(); });
    await app.getMonth(2026, 12);
    await change;
    await expect(app.getMonth(2026, 12)).rejects.toMatchObject({ kind: "auth" });
  });
});

describe("days saved by an early version", () => {
  it("moves the notes and comments of photos to the day", async () => {
    const app = computer(), old = { id: "c1", photoId: "aa", author: "Mẹ", text: "Đẹp", createdAt: "2026-12-21T00:00:00Z" };
    const [day] = await add(app, "2026-12-21", ["aa", "bb", "cc"]);
    const { photos } = day;
    await app.save(2026, [change(day, { photos: [{ ...photos[0], note: "Một" } as Photo, photos[1], { ...photos[2], note: "Ba" } as Photo], comments: [old] })], [], "Old");
    const read = (await computer().getDay("2026-12-21"))!;
    expect(read.note).toBe("Một\n\nBa");
    expect(read.photos.some((p) => "note" in p)).toBe(false);
    expect(read.comments).toEqual([{ id: "c1", author: "Mẹ", text: "Đẹp", createdAt: old.createdAt }]);
    // The next save stores it the new way, once
    const [saved] = await app.save(2026, [change(read, { title: "Mới" })], [], "Edit title");
    expect([saved.title, saved.note]).toEqual(["Mới", "Một\n\nBa"]);
    expect(hub.text("memories-2026", "12/21/day.json").match(/Một/g)).toHaveLength(1);
  });
});

describe("deleting a photo", () => {
  const drop = (app: GitHubStorageProvider, day: Day, id: string) => app.save(2026, [change(day, { photos: day.photos.filter((p) => p.id !== id) })], [], "Delete photo");
  const file = "12/21/originals/aa.jpg";

  it("removes it from every commit and keeps the rest", async () => {
    const app = computer();
    const [day] = await add(app, "2026-12-21", ["aa", "bb"], "Tiệc");
    await add(app, "2026-12-22", ["cc"]);
    await drop(app, day, "aa");
    expect(hub.holds("memories-2026", file)).toBe(false);
    expect(hub.history("memories-2026")).toEqual(["Delete photo"]);
    expect((await computer().getMonth(2026, 12)).days.map((d) => [d.date, d.title, d.count])).toEqual([["2026-12-21", "Tiệc", 1], ["2026-12-22", "", 1]]);
    await add(app, "2026-12-23", ["dd"]); // saving goes on as usual
    expect(hub.history("memories-2026")).toEqual(["Add photos", "Delete photo"]);
  });
  it("keeps what another computer saves at the same moment", async () => {
    const app = computer();
    const [day] = await add(app, "2026-12-21", ["aa", "bb"]);
    let raced = false;
    const plain = hub.fetch;
    const slow = new GitHubStorageProvider({ token: hub.token, owner: "tester", cache: memoryCache(), sleep: async () => {}, fetch: async (url, init) => {
      if (String(url).endsWith("/graphql") && !raced) { raced = true; await add(computer(), "2026-12-24", ["ee"]); }
      return plain(url, init);
    } });
    await drop(slow, day, "aa");
    expect(hub.holds("memories-2026", file)).toBe(false);
    expect((await computer().getMonth(2026, 12)).days.map((d) => d.date)).toEqual(["2026-12-21", "2026-12-24"]);
  });
  it("lets a computer that was behind save again without bringing the photo back", async () => {
    const a = computer(), b = computer();
    const [day] = await add(a, "2026-12-21", ["aa", "bb"]);
    const seen = (await b.getDay("2026-12-21"))!;
    await drop(a, day, "aa");
    const [merged] = await b.save(2026, [change(seen, { title: "Mới" })], [], "Edit title");
    expect([merged.title, merged.photos.map((p) => p.id)]).toEqual(["Mới", ["bb"]]);
    expect(hub.holds("memories-2026", file)).toBe(false);
  });
  it("still works when the token may not use GraphQL", async () => {
    const app = computer();
    const [day] = await add(app, "2026-12-21", ["aa", "bb"]);
    hub.intercept = (call) => (call.path === "/graphql" ? { status: 403, body: { message: "Resource not accessible by personal access token" } } : undefined);
    await drop(app, day, "aa");
    expect(hub.holds("memories-2026", file)).toBe(false);
  });
  it("clears the photo from the cache of every computer", async () => {
    const here = memoryCache(), there = memoryCache();
    const a = computer(here), b = computer(there);
    const [day] = await add(a, "2026-12-21", ["aa", "bb"]);
    const sha = hub.files("memories-2026").get("12/21/thumbs/aa.jpg")!;
    await b.getImage("2026-12-21", photo("aa"), "thumb");
    expect([await here.get(sha), await there.get(sha)].every(Boolean)).toBe(true);
    await drop(a, day, "aa");
    await b.refresh(2026);
    expect([await here.get(sha), await there.get(sha)]).toEqual([null, null]);
  });
});

describe("moving photos to another day", () => {
  const open = async (dates: string[]) => {
    const library = new Library(computer());
    dates.forEach((d) => library.loadDay(d));
    await expect.poll(() => dates.every((d) => library.day(d) !== undefined)).toBe(true);
    return library;
  };
  it("moves one photo in one commit, without uploading it again or dropping the past", async () => {
    await add(computer(), "2026-12-19", ["aa", "bb"], "Tiệc");
    const library = await open(["2026-12-19"]);
    hub.calls.length = 0;
    await library.movePhotos("2026-12-19", ["aa"], "2026-11-03");
    expect(hub.calls.some((c) => c.path.endsWith("/git/blobs"))).toBe(false);
    expect(hub.history("memories-2026")).toEqual(["Move photo to another day", "Add photos", "init"]);
    const other = computer();
    expect((await other.getMonth(2026, 12)).days).toMatchObject([{ date: "2026-12-19", title: "Tiệc", count: 1 }]);
    expect((await other.getMonth(2026, 11)).days).toMatchObject([{ date: "2026-11-03", title: "", count: 1 }]);
    expect(await (await other.getImage("2026-11-03", photo("aa"), "original")).text()).toBe("originalsaa");
    expect(hub.files("memories-2026").has("12/19/originals/aa.jpg")).toBe(false);
  });
  it("takes the texts along with the last photo and keeps those already there", async () => {
    const app = computer(), comments = [{ id: "c", author: "T", text: "hi", createdAt: "2026-12-19T01:00:00Z" }];
    const [day] = await add(app, "2026-12-19", ["aa"], "Sai ngày");
    await app.save(2026, [change(day, { note: "Đi chơi", comments })], [], "Edit");
    await add(app, "2026-12-20", ["bb"], "Đúng ngày");
    await (await open(["2026-12-19"])).movePhotos("2026-12-19", ["aa"], "2026-12-20");
    expect(await computer().getDay("2026-12-19")).toBeNull();
    expect(await computer().getDay("2026-12-20")).toMatchObject({ title: "Đúng ngày", note: "Sai ngày\n\nĐi chơi", comments, photos: [{ id: "bb" }, { id: "aa" }] });
  });
  it("moves to another year, and changes nothing when that year has no repository", async () => {
    await add(computer(), "2026-01-02", ["aa"], "Năm mới");
    const library = await open(["2026-01-02"]);
    await expect(library.movePhotos("2026-01-02", ["aa"], "2025-01-02")).rejects.toMatchObject({ kind: "missing-repo" });
    expect(hub.files("memories-2026").has("01/02/originals/aa.jpg")).toBe(true);
    hub.create("memories-2025");
    await (await open(["2026-01-02"])).movePhotos("2026-01-02", ["aa"], "2025-01-02");
    expect(await computer().getDay("2025-01-02")).toMatchObject({ title: "Năm mới", photos: [{ id: "aa" }] });
    expect(await (await computer().getImage("2025-01-02", photo("aa"), "original")).text()).toBe("originalsaa");
    expect(hub.holds("memories-2026", "01/02/originals/aa.jpg")).toBe(false);
  });
});

describe("deleting many photos in the background", () => {
  const ids = (l: Library, date: string) => l.day(date)?.photos.map((p) => p.id);
  const start = async () => {
    await add(computer(), "2026-12-19", ["aa", "bb", "cc"], "Tiệc");
    await add(computer(), "2026-12-20", ["dd"]);
    const library = new Library(computer());
    library.loadDay("2026-12-19");
    library.loadMonth(2026, 12);
    await expect.poll(() => !!library.day("2026-12-19") && !!library.month(2026, 12)).toBe(true);
    return library;
  };
  it("takes them off the screen at once, and deletes later ones with them in one commit", async () => {
    const library = await start();
    const first = library.removePhotos([{ date: "2026-12-19", id: "aa" }, { date: "2026-12-20", id: "dd" }]);
    expect(ids(library, "2026-12-19")).toEqual(["bb", "cc"]);
    expect(library.month(2026, 12)!.days.map((d) => [d.date, d.count])).toEqual([["2026-12-19", 2]]);
    await Promise.all([first, library.removePhotos([{ date: "2026-12-19", id: "bb" }])]);
    expect(hub.history("memories-2026")).toEqual(["Delete 3 photos"]);
    expect(library.deletingCount).toBe(0);
    expect((await computer().getMonth(2026, 12)).days).toMatchObject([{ date: "2026-12-19", title: "Tiệc", count: 1 }]);
    expect(hub.holds("memories-2026", "12/20/originals/dd.jpg")).toBe(false);
  });
  it("never shows a photo again while a second deletion waits, and keeps what is written meanwhile", async () => {
    const library = await start(), seen: string[] = [];
    const first = library.removePhotos([{ date: "2026-12-19", id: "aa" }]);
    await Promise.resolve();
    const second = library.removePhotos([{ date: "2026-12-19", id: "bb" }]);
    library.subscribe(() => seen.push(ids(library, "2026-12-19")!.join()));
    const day = library.day("2026-12-19")!;
    await Promise.all([first, second, library.save(2026, [{ base: day, mine: { ...day, title: "Mới" } }], [], "Edit title")]);
    expect(new Set(seen)).toEqual(new Set(["cc"]));
    expect(await computer().getDay("2026-12-19")).toMatchObject({ title: "Mới", photos: [{ id: "cc" }] });
  });
  it("brings them back when GitHub refuses", async () => {
    const library = await start();
    hub.intercept = (c) => (c.path.endsWith("/git/trees") && c.method === "POST" ? { status: 403 } : undefined);
    await expect(library.removePhotos([{ date: "2026-12-19", id: "aa" }])).rejects.toBeTruthy();
    expect(ids(library, "2026-12-19")).toEqual(["aa", "bb", "cc"]);
    expect(library.month(2026, 12)!.days[0].count).toBe(3);
    expect(library.problem).not.toBeNull();
  });
});

describe("the days of the two of us", () => {
  it("come from the newest year that lists them, and survive deleting photos", async () => {
    const days = [{ date: "06-01", en: "Our day", vi: "Ngày của mình" }], app = computer();
    await hub.fetch(`https://api.github.com/repos/tester/memories-2026/contents/special-days.json`, { method: "PUT", headers: { Authorization: `Bearer ${hub.token}` }, body: JSON.stringify({ message: "Days", content: btoa(unescape(encodeURIComponent(JSON.stringify(days)))) }) });
    hub.create("memories-2027", { empty: true });
    expect(await app.getOurDays(2027)).toBeNull();
    expect(await app.getOurDays(2026)).toEqual(days);
    const library = new Library(app);
    await library.loadOurDays(2028); // 2028 has no repository, 2027 is empty
    expect(holidaysOn("2030-06-01").map((h) => h.name)).toEqual(["Our day"]);
    const [day] = await add(app, "2026-12-21", ["aa"]);
    await app.save(2026, [change(day, { photos: [] })], [], "Delete");
    expect(await computer().getOurDays(2026)).toEqual(days);
    setOurDays([]);
  });
});

describe("problems", () => {
  it("names each one", async () => {
    await expect(computer().getMonth(2019, 1)).rejects.toMatchObject({ kind: "missing-repo", year: 2019 });
    hub.intercept = () => "offline";
    await expect(computer().getMonth(2026, 1)).rejects.toMatchObject({ kind: "network" });
    hub.intercept = () => ({ status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1798000000" } });
    await expect(computer().getMonth(2026, 1)).rejects.toMatchObject({ kind: "rate" });
    hub.intercept = () => ({ status: 403, body: { message: "Resource not accessible by personal access token" } });
    await expect(computer().getMonth(2026, 1)).rejects.toMatchObject({ kind: "no-write" });
    hub.intercept = undefined;
    await expect(whoAmI("wrong", hub.fetch)).rejects.toMatchObject({ kind: "auth" });
    expect(await whoAmI(hub.token, hub.fetch)).toBe("tester");
  });
  it("shows saved data while offline and says so", async () => {
    const cache = memoryCache();
    const first = computer(cache);
    await add(first, "2026-12-21", ["aa"], "Tiệc");
    await first.getMonth(2026, 12);
    hub.intercept = () => "offline";
    const later = computer(cache), warnings: string[] = [];
    later.onWarning = (e) => warnings.push(e.kind);
    expect((await later.getMonth(2026, 12)).days[0].title).toBe("Tiệc");
    expect(warnings).toEqual(["network"]);
  });
});

describe("pictures of the two people", () => {
  const save = (p: GitHubStorageProvider, id: string, text: string) => p.save(2026, [], [{ path: `avatars/${id}.jpg`, blob: new Blob([text]), photoId: id }], "Change profile picture");
  it("shows on the other computer and leaves the days alone", async () => {
    const app = computer();
    await add(app, "2026-12-21", ["aa"]);
    expect(await app.getAvatar(2026, "trung")).toBeNull();
    await save(app, "trung", "one");
    const other = computer();
    expect(await (await other.getAvatar(2026, "trung"))!.text()).toBe("one");
    expect(await other.getAvatar(2026, "chau")).toBeNull();
    expect((await other.getMonth(2026, 12)).days[0].count).toBe(1);
    expect(hub.history("memories-2026")).toEqual(["Change profile picture", "Add photos", "init"]);
  });
  it("really removes a picture that was replaced", async () => {
    const app = computer();
    await add(app, "2026-12-21", ["aa"]);
    await save(app, "trung", "one");
    await save(app, "chau", "her");
    await save(app, "trung", "two");
    expect(hub.history("memories-2026")).toEqual(["Change profile picture"]);
    const other = computer();
    expect(await (await other.getAvatar(2026, "trung"))!.text()).toBe("two");
    expect(await (await other.getAvatar(2026, "chau"))!.text()).toBe("her");
    expect((await other.getMonth(2026, 12)).days[0].count).toBe(1);
  });
});
