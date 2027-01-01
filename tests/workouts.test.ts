import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { GitHubStorageProvider } from "../src/storage/github.ts";
import { memoryCache } from "../src/storage/cache.ts";
import { barOf, bestOf, type ExportedFile, loadOf, readExports, setsOf, USUAL_BARS, weekOf } from "../src/lib/workouts.ts";
import { FakeGitHub } from "./fake-github.ts";

// Made-up training, in the same shape as a MacroFactor export.
const LOG = ["Date", "Workout Duration", "Workout", "Exercise", "Exercise Base Weight (kg)", "Set Type", "Weight (kg)", "Reps", "RIR"];
type Value = string | number | null;
const column = (i: number) => String.fromCharCode(65 + i);
function book(sheets: Record<string, Value[][]>): Uint8Array {
  const shared: string[] = [], names = Object.keys(sheets);
  const sheet = (rows: Value[][]) => `<worksheet><sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => {
    const at = `r="${column(x)}${y + 1}"`;
    return v === null ? `<c ${at} s="1"/>` : typeof v === "number" ? `<c ${at}><v>${v}</v></c>` : `<c ${at} t="s"><v>${shared.push(v.replace(/&/g, "&amp;")) - 1}</v></c>`;
  }).join("")}</row>`).join("")}</sheetData></worksheet>`;
  const parts = names.map((n, i) => [`xl/worksheets/sheet${i + 1}.xml`, strToU8(sheet(sheets[n]))] as const);
  return zipSync({
    "xl/workbook.xml": strToU8(`<workbook><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<Relationships>${names.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`),
    "xl/sharedStrings.xml": strToU8(`<sst>${shared.map((s) => `<si><t>${s}</t></si>`).join("")}</sst>`),
    ...Object.fromEntries(parts),
  });
}
const line = (date: string, exercise: string, weight: number | null, reps: number, base: number | null = null, type = "Standard Set"): Value[] => [date, 1800, "My split (Push A)", exercise, base, type, weight, reps, 1];
const file = (name: string, lines: Value[][], more: Record<string, Value[][]> = {}): ExportedFile => ({ name: `${name}.xlsx`, bytes: book({ ...more, "Workout Log": [LOG, ...lines] }) });

describe("exports", () => {
  it("lets the newest file decide about the days it covers, without counting anything twice", () => {
    const old = file("2026-03-05_10-00-00", [line("2026-03-01", "Front Squat", 10, 8), line("2026-03-03", "Front Squat", 15, 8), line("2026-03-04", "Front Squat", 15, 8)]);
    const fresh = file("2026-03-08_10-00-00", [line("2026-03-03", "Front Squat", 20, 8), line("2026-03-03", "Front Squat", 20, 8), line("2026-03-07", "Front Squat", 25, 5)]);
    for (const files of [[old, fresh], [fresh, old]]) {
      const log = readExports(files);
      expect(log.workouts.map((w) => [w.date, w.exercises[0].sets.map((s) => s.weight)])).toEqual([["2026-03-01", [10]], ["2026-03-03", [20, 20]], ["2026-03-07", [25]]]);
      expect(log.exportedAt).toBe("2026-03-08_10-00-00");
    }
  });

  it("leaves out files that are empty, broken or without a workout log", () => {
    const good = file("2026-03-05_10-00-00", [line("2026-03-01", "Front Squat", 10, 8)]);
    const log = readExports([good, { name: "2026-03-06_10-00-00.xlsx", bytes: new Uint8Array() }, { name: "2026-03-07_10-00-00.xlsx", bytes: strToU8("not a workbook") }, { name: "2026-03-08_10-00-00.xlsx", bytes: book({ "Food Log": [["Date"]] }) }]);
    expect(log.workouts).toHaveLength(1);
    expect(log.exportedAt).toBe("2026-03-05_10-00-00");
  });

  it("reads names, muscles and dates written as numbers", () => {
    const log = readExports([file("2026-03-05_10-00-00", [line("2026-03-01", "Press & Hold", 10, 8)], { "Muscle Groups - Sets": [["Date", "Chest (sets)", "Abs (sets)"], [46082, 3.5, null]] })]);
    expect(log.workouts[0]).toMatchObject({ name: "Push A", program: "My split", seconds: 1800, exercises: [{ name: "Press & Hold" }] });
    expect([...log.muscles]).toEqual([["2026-03-01", new Map([["Chest", 3.5]])]]);
  });
});

describe("weights", () => {
  it("knows which exercises use which bar", () => {
    expect(["Pause Barbell Bench Press", "Front Squat", "Pendlay Row", "Low Handle Trap Bar Deadlift", "Smith Machine Back Squat", "Standing EZ Bar Overhead Triceps Extension"].map(barOf)).toEqual(["straight", "straight", "straight", "trap", "smith", "ez"]);
    for (const name of ["Hack Squat", "Seated Dumbbell Biceps Curl", "Cable Bar Straight-Arm Lat Pulldown", "Chest-Supported Overhand Grip T-Bar Row", "Dumbbell Front Squat", "Overhand Grip Pull-Up"]) expect(barOf(name)).toBeUndefined();
  });

  it("adds the bar only where the file says nothing about a base weight", () => {
    const [w] = readExports([file("2026-03-05_10-00-00", [
      line("2026-03-01", "Front Squat", 0, 10), line("2026-03-01", "Front Squat", 0, 10, null, "Warm Up"), line("2026-03-01", "Hack Squat", 5, 10, 45), line("2026-03-01", "Barbell Curl", 12, 10, 0), line("2026-03-01", "Pull-Up", null, 5),
    ])]).workouts;
    const bars = { ...USUAL_BARS, straight: 20 };
    expect(w.exercises.map((e) => loadOf(e, e.sets[0], bars))).toEqual([20, 50, 12, undefined]);
    expect(setsOf(w)).toBe(4); // the warm-up does not count
    expect(bestOf(w.exercises[3], bars)).toEqual({ load: undefined, reps: 5 });
  });

  it("begins weeks on Monday", () => {
    expect(["2026-12-28", "2027-01-01", "2027-01-03", "2027-01-04"].map(weekOf)).toEqual(["2026-12-28", "2026-12-28", "2026-12-28", "2027-01-04"]);
  });
});

describe("the repository of exports", () => {
  const put = (hub: FakeGitHub, name: string, bytes: Uint8Array) => hub.fetch(`https://api.github.com/repos/tester/fitness-data/contents/inbox/${name}`, { method: "PUT", headers: { authorization: `Bearer ${hub.token}` }, body: JSON.stringify({ message: name, content: Buffer.from(bytes).toString("base64") }) });
  it("downloads each file once, skips empty ones and shows the saved copies first", async () => {
    const hub = new FakeGitHub(), cache = memoryCache();
    hub.create("fitness-data");
    const { name, bytes } = file("2026-03-05_10-00-00", [line("2026-03-01", "Front Squat", 10, 8)]);
    await put(hub, name, bytes);
    await put(hub, "2026-03-06_10-00-00.xlsx", new Uint8Array());
    const provider = new GitHubStorageProvider({ token: hub.token, owner: "tester", cache, fetch: hub.fetch });
    expect(await provider.getWorkoutFiles(true)).toBeNull();
    expect((await provider.getWorkoutFiles())!.map((f) => f.name)).toEqual([name]);
    await provider.getWorkoutFiles();
    expect(hub.calls.filter((c) => c.path.includes("/git/blobs/"))).toHaveLength(1);
    expect(readExports((await provider.getWorkoutFiles(true))!).workouts).toHaveLength(1);
  });
  it("says so when the token may not open it", async () => {
    const hub = new FakeGitHub();
    await expect(new GitHubStorageProvider({ token: hub.token, owner: "tester", cache: memoryCache(), fetch: hub.fetch }).getWorkoutFiles()).rejects.toMatchObject({ kind: "missing-repo" });
  });
});
