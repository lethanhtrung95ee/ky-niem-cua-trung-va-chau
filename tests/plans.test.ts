import { beforeEach, expect, it } from "vitest";
import { usZone, VIETNAM } from "../src/lib/clock.ts";
import { blocksOf, elsewhere, movedTo, nowIn, type Plan, plansOn, shownIn } from "../src/lib/plans.ts";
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
it("shows a plan on either clock, daylight saving time included", () => {
  const on = (p: Plan, zone: string) => {
    const s = shownIn(p, zone, VIETNAM);
    return [s.date, s.time, s.end, s.overnight];
  };
  const vn = (date: string, time: string, end?: string) => plan("a", { date, time, ...(end && { end }), zone: VIETNAM });
  expect(on(vn("2027-01-02", "01:30"), "America/Chicago")).toEqual(["2027-01-01", "12:30", undefined, false]);
  expect(on(vn("2027-01-01", "09:00"), "America/Chicago")).toEqual(["2026-12-31", "20:00", undefined, false]);
  // The clocks in the US go forward on March 14 and back on November 7, 2027.
  expect(on(vn("2027-03-14", "14:59"), "America/Chicago")).toEqual(["2027-03-14", "01:59", undefined, false]);
  expect(on(vn("2027-03-14", "15:00"), "America/Chicago")).toEqual(["2027-03-14", "03:00", undefined, false]);
  expect(on(vn("2027-11-07", "13:30"), "America/Chicago")).toEqual(["2027-11-07", "01:30", undefined, false]);
  expect(on(vn("2027-11-07", "15:00"), "America/Chicago")).toEqual(["2027-11-07", "02:00", undefined, false]);
  for (const [date, time] of [["2027-03-13", "20:00"], ["2027-03-14", "20:00"], ["2027-11-06", "20:00"], ["2027-11-07", "20:00"]]) {
    const there = shownIn(plan("a", { date, time, zone: "America/Chicago" }), VIETNAM, VIETNAM);
    expect(on({ ...there, source: undefined } as Plan, "America/Chicago").slice(0, 2)).toEqual([date, time]); // there and back
  }
  expect(on(vn("2027-01-02", "11:00", "15:00"), "America/Chicago")).toEqual(["2027-01-01", "22:00", "02:00", true]);
  expect(on(plan("a", { date: "2027-01-02", time: "22:00", end: "02:00", zone: "America/Chicago" }), VIETNAM)).toEqual(["2027-01-03", "11:00", "15:00", false]);
  // A whole day moves by one, in winter and summer, and comes back to where it was.
  for (const us of ["America/New_York", "America/Chicago", "America/Los_Angeles"]) for (const [there, here] of [["2027-01-01", "2027-01-02"], ["2027-06-30", "2027-07-01"]]) {
    expect(on(plan("a", { date: there, zone: us }), VIETNAM)).toEqual([here, undefined, undefined, false]);
    expect(on(plan("a", { date: here, zone: VIETNAM }), us)).toEqual([there, undefined, undefined, false]);
  }
  expect(on(plan("a", { date: "2027-01-01", zone: "America/Los_Angeles" }), "America/New_York")[0]).toBe("2027-01-01");
  expect(on(plan("a", { date: "2027-01-02", time: "09:00" }), "America/Chicago").slice(0, 2)).toEqual(["2027-01-01", "20:00"]); // an older plan without a zone
  expect(nowIn(VIETNAM, Date.parse("2027-01-01T17:30:00Z"))).toEqual({ date: "2027-01-02", time: "00:30" });
});
it("knows which US time zone to use", () => {
  const plans = [plan("aa", { zone: "America/Chicago" }), plan("b", { zone: "America/New_York" }), plan("ccc", { zone: VIETNAM })];
  expect(usZone(plans, "Asia/Saigon")).toBe("America/Chicago");
  expect(usZone(plans, "America/Los_Angeles")).toBe("America/Los_Angeles");
  expect(usZone([], "America/Toronto")).toBe("America/New_York");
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
const shown = (p: Plan) => shownIn(p, VIETNAM, VIETNAM);
it("puts plans that overlap side by side", () => {
  const at = (id: string, time?: string, end?: string) => shown(plan(id, { ...(time && { time }), ...(end && { end }) }));
  const blocks = blocksOf([at("d", "23:30"), at("a", "09:00", "11:00"), at("b", "10:00"), at("c", "11:00", "12:00"), at("x")], "2026-12-30");
  expect(blocks.map((b) => [b.plan.id, b.from, b.to, b.lane, b.lanes])).toEqual([["a", 540, 660, 0, 2], ["b", 600, 660, 1, 2], ["c", 660, 720, 0, 1], ["d", 1410, 1440, 0, 1]]);
});
it("splits a plan that goes past midnight over both days", () => {
  const all = [shown(plan("a", { time: "22:00", end: "02:00" })), shown(plan("b", { time: "20:00", end: "00:00" }))];
  const on = (date: string) => blocksOf(plansOn(all, date), date).map((b) => [b.plan.id, b.from, b.to]);
  expect(on("2026-12-30")).toEqual([["b", 1200, 1440], ["a", 1320, 1440]]);
  expect(on("2026-12-31")).toEqual([["a", 0, 120]]);
});
it("moves a plan to another time, person or the whole day", () => {
  const p = plan("a", { time: "09:00", end: "10:30", zone: VIETNAM });
  expect(movedTo(shown(p), { person: "chau", from: 855, to: 945 }, VIETNAM)).toEqual({ ...p, time: "14:15", end: "15:45" });
  expect(movedTo(shown(p), { person: "trung", from: 1350, to: 1440 }, VIETNAM)).toEqual({ ...p, person: "trung", time: "22:30", end: "00:00" });
  // Dropped on the US clock: the day is the one seen there.
  expect(movedTo(shownIn(p, "America/Chicago", VIETNAM), { person: "chau", from: 1380, to: 1470 }, "America/Chicago")).toEqual({ ...p, date: "2026-12-29", time: "23:00", end: "00:30", zone: "America/Chicago" });
  const whole = movedTo(shown(p), { person: "chau" }, VIETNAM);
  expect([whole.time, whole.end]).toEqual([undefined, undefined]);
  expect("time" in whole || "source" in whole).toBe(false);
});
