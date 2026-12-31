import { beforeEach, expect, it } from "vitest";
import { blocksOf, elsewhere, movedTo, type Plan, zoneOf } from "../src/lib/plans.ts";
import { Library } from "../src/library.ts";
import { memoryCache } from "../src/storage/cache.ts";
import { GitHubStorageProvider } from "../src/storage/github.ts";
import { FakeGitHub } from "./fake-github.ts";

const plan = (id: string, more: Partial<Plan> = {}): Plan => ({ id, person: "chau", date: "2026-12-30", text: id, createdAt: `2026-12-01T00:00:0${id.length}Z`, ...more });
let hub: FakeGitHub;
const computer = () => new Library(new GitHubStorageProvider({ token: hub.token, owner: "tester", cache: memoryCache(), fetch: hub.fetch, sleep: async () => {} }));
const read = async (library: Library, year = 2026) => {
  library.loadPlans(year);
  await new Promise((r) => setTimeout(r, 30));
  return library.allPlans().map((p) => p.id);
};
const add = (library: Library, p: Plan) => library.changePlans(2026, "Add plan", (all) => [...all, p]);

beforeEach(() => {
  hub = new FakeGitHub();
  hub.create("memories-2026");
});

it("tells the time where the other one is", () => {
  const vn = plan("a", { time: "09:00", zone: "Asia/Ho_Chi_Minh" });
  expect(elsewhere(vn, "America/New_York")).toEqual({ time: "21:00", days: -1 });
  expect(elsewhere({ ...vn, date: "2026-07-01" }, "America/New_York")).toEqual({ time: "22:00", days: -1 }); // summer time
  expect(elsewhere(plan("b", { time: "18:30", zone: "America/Los_Angeles" }), "Asia/Ho_Chi_Minh")).toEqual({ time: "09:30", days: 1 });
  expect(elsewhere(vn, "Asia/Bangkok")).toBeNull();
  expect(elsewhere(plan("c"), "America/New_York")).toBeNull();
  expect(elsewhere(vn, "Nowhere/Land")).toBeNull();
});
it("knows where someone is from their latest plan", () => {
  expect(zoneOf("chau", "trung", [])).toBe("Asia/Ho_Chi_Minh");
  expect(zoneOf("trung", "chau", [])).toBeUndefined();
  const plans = [plan("aa", { person: "trung", zone: "America/Chicago" }), plan("b", { person: "trung", zone: "America/New_York" })];
  expect(zoneOf("trung", "chau", plans)).toBe("America/Chicago");
});
it("shows a plan on the other computer and leaves photos and days alone", async () => {
  await add(computer(), plan("a"));
  expect(await read(computer())).toEqual(["a"]);
  expect([...hub.files("memories-2026").keys()].sort()).toEqual(["README.md", "plans.json"]);
});
it("keeps what both wrote at the same time", async () => {
  const one = computer(), two = computer();
  await Promise.all([read(one), read(two)]);
  await Promise.all([add(one, plan("a")), add(two, plan("bb")), add(one, plan("ccc"))]);
  expect(await read(computer())).toEqual(["a", "bb", "ccc"]);
});
it("shows a change at once and takes it back when saving fails", async () => {
  const app = computer();
  await add(app, plan("a"));
  const edit = () => app.changePlans(2026, "Edit", (all) => all.map((p) => ({ ...p, text: "new" })), true);
  hub.intercept = (c) => (c.method === "POST" ? "offline" : undefined);
  await read(app);
  const failed = edit();
  expect(app.allPlans()[0].text).toBe("new");
  await expect(failed).rejects.toMatchObject({ kind: "network" });
  expect(app.allPlans()[0].text).toBe("a");
  hub.intercept = undefined;
  await edit();
  expect(app.allPlans()[0].text).toBe("new");
  await app.changePlans(2026, "Delete", () => [], true);
  expect(hub.files("memories-2026").has("plans.json")).toBe(false);
});
it("skips damaged entries and never writes to a public repository", async () => {
  hub.create("memories-2027", { isPrivate: false });
  await expect(computer().changePlans(2027, "Add plan", () => [plan("a", { date: "2027-01-01" })])).rejects.toMatchObject({ kind: "public-repo" });
  const app = computer();
  await app.changePlans(2026, "Add plan", () => [plan("a"), { ...plan("b"), time: "late" }, { ...plan("c"), person: "x" as never }]);
  expect(await read(app)).toEqual(["a"]);
});
it("puts plans that overlap side by side", () => {
  const at = (id: string, time?: string, end?: string) => plan(id, { ...(time && { time }), ...(end && { end }) });
  const blocks = blocksOf([at("d", "23:30"), at("a", "09:00", "11:00"), at("b", "10:00"), at("c", "11:00", "12:00"), at("x")]);
  expect(blocks.map((b) => [b.plan.id, b.from, b.to, b.lane, b.lanes])).toEqual([["a", 540, 660, 0, 2], ["b", 600, 660, 1, 2], ["c", 660, 720, 0, 1], ["d", 1410, 1440, 0, 1]]);
});
it("moves a plan to another time, person or the whole day", () => {
  const p = plan("a", { time: "09:00", end: "10:30", zone: "Asia/Ho_Chi_Minh" });
  expect(movedTo(p, { person: "chau", from: 855, to: 945 }, "Asia/Bangkok")).toEqual({ ...p, time: "14:15", end: "15:45" });
  expect(movedTo(p, { person: "trung", from: 1350, to: 1440 }, "America/Chicago")).toEqual({ ...p, person: "trung", time: "22:30", end: "23:59", zone: "America/Chicago" });
  const whole = movedTo(p, { person: "chau" }, undefined);
  expect([whole.time, whole.end, whole.zone]).toEqual([undefined, undefined, "Asia/Ho_Chi_Minh"]);
  expect("time" in whole).toBe(false);
});
