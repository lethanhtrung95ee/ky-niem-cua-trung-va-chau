import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Library } from "../src/library.ts";
import { memoryCache } from "../src/storage/cache.ts";
import { GitHubStorageProvider } from "../src/storage/github.ts";
import type { Day } from "../src/storage/types.ts";
import { FakeGitHub } from "./fake-github.ts";

let hub: FakeGitHub, who = "";
const YEAR = new Date().getFullYear() === 2026 ? 2026 : 2027, DATE = `${YEAR}-01-05`;
beforeEach(() => {
  hub = new FakeGitHub();
  hub.create("memories-2026");
  if (YEAR !== 2026) hub.create(`memories-${YEAR}`);
  vi.stubGlobal("localStorage", { getItem: (key: string) => (key === "memories.author" ? who : null), setItem: () => {} });
});
afterEach(() => vi.unstubAllGlobals());

const computer = (personal = memoryCache()) => new Library(new GitHubStorageProvider({ token: hub.token, owner: "tester", cache: memoryCache(), fetch: hub.fetch, sleep: async () => {} }), personal);
const as = async (name: string, work: () => Promise<unknown>) => {
  who = name;
  await work();
};
/** Changes a day the way the screens do. */
const change = async (library: Library, date: string, edit: (day: Day) => void, photo?: string) => {
  const base = await library.provider.getDay(date), mine: Day = structuredClone(base ?? { date, title: "", photos: [], comments: [] });
  if (photo) mine.photos.push({ id: photo, original: `originals/${photo}.jpg`, thumb: `thumbs/${photo}.jpg` });
  edit(mine);
  const files = photo ? ["originals", "thumbs"].map((f) => ({ path: `${date.slice(5, 7)}/${date.slice(8)}/${f}/${photo}.jpg`, blob: new Blob([photo + f]), photoId: photo })) : [];
  await library.save(YEAR, [{ base, mine }], files, "test");
};
const look = async (library: Library) => {
  await library.provider.refresh(YEAR);
  await library.checkNews();
  return library.news.map((n) => [n.date, n.photos.map((p) => p.id), n.title, n.note, n.comments.map((c) => c.text), n.who]);
};
const nothing = () => {};

it("tells what the other one added, and not what I did myself", async () => {
  const trung = computer(), chau = computer();
  await as("Châu", () => change(chau, DATE, nothing, "aaaaaaaaaaaaaaaa"));
  who = "Trung";
  expect(await look(trung)).toEqual([]); // the first time everything counts as seen
  await as("Châu", () => look(chau));
  await as("Châu", () => change(chau, DATE, (d) => { d.note = "Em đi bơi"; }, "bbbbbbbbbbbbbbbb"));
  await as("Châu", async () => expect(await look(chau)).toEqual([]));
  who = "Trung";
  expect(await look(trung)).toEqual([[DATE, ["bbbbbbbbbbbbbbbb"], undefined, "Em đi bơi", [], ["chau"]]]);
  await trung.markSeen([DATE]);
  expect(await look(trung)).toEqual([]);
});

it("keeps the other one's photo new when I write on the same day before looking", async () => {
  const trung = computer(), chau = computer();
  await as("Trung", () => change(trung, DATE, nothing, "aaaaaaaaaaaaaaaa"));
  await as("Trung", () => look(trung));
  await as("Châu", () => look(chau));
  const before = await trung.provider.getDay(DATE);
  await as("Châu", () => change(chau, DATE, nothing, "bbbbbbbbbbbbbbbb"));
  await as("Trung", () => trung.save(YEAR, [{ base: before, mine: { ...before!, title: "Đi chơi" } }], [], "title"));
  expect(await look(trung)).toEqual([[DATE, ["bbbbbbbbbbbbbbbb"], undefined, undefined, [], ["chau"]]]);
  await as("Châu", async () => expect(await look(chau)).toEqual([[DATE, [], "Đi chơi", undefined, [], ["trung"]]]));
});

it("remembers after closing, skips my own things from another device, and photos that only moved", async () => {
  const disk = memoryCache(), phone = computer(), chau = computer();
  await as("Trung", () => look(computer(disk)));
  await as("Trung", () => change(phone, DATE, nothing, "aaaaaaaaaaaaaaaa"));
  await as("Trung", async () => expect(await look(computer(disk))).toEqual([]));
  await as("Châu", () => change(chau, DATE, (d) => d.comments.push({ id: "c1", author: "Châu", text: "Đẹp", createdAt: "2027-01-05T00:00:00Z" })));
  await as("Trung", async () => expect((await look(computer(disk)))[0][4]).toEqual(["Đẹp"]));
  const later = computer(disk);
  await as("Trung", () => look(later));
  await later.markSeen();
  await as("Châu", async () => {
    chau.loadDay(DATE);
    await new Promise((r) => setTimeout(r, 30));
    await chau.movePhotos(DATE, ["aaaaaaaaaaaaaaaa"], `${YEAR}-01-09`);
  });
  await as("Trung", async () => expect((await look(computer(disk))).flatMap((n) => n[1])).toEqual([]));
});
