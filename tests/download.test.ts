import { unzipSync } from "fflate";
import { expect, it } from "vitest";
import { makeZip, splitBySize } from "../src/lib/download.ts";
import { MockStorageProvider } from "../src/storage/mock.ts";
import { sampleDays } from "../src/storage/samples.ts";
import { choose } from "../src/ui/useRotation.ts";

it("packs a year that can be unpacked again", async () => {
  const files = await new MockStorageProvider(sampleDays("2026-12-22")).listForExport(2026);
  const zip = unzipSync(new Uint8Array(await (await makeZip(files)).arrayBuffer()));
  expect(Object.keys(zip).sort()).toEqual(files.map((f) => f.path).sort());
  expect(JSON.parse(new TextDecoder().decode(zip["12/19/day.json"])).title).toMatch("Sinh nhật mẹ");
});
it("splits big years into parts", () => {
  expect(splitBySize([3, 3, 3, 9, 1].map((size) => ({ size })), 7).map((p) => p.map((f) => f.size))).toEqual([[3, 3], [3], [9], [1]]);
  expect(splitBySize([], 7)).toEqual([]);
});
it("changes to a photo that is not on screen when it can", () => {
  const item = (id: string) => ({ date: "2026-12-01", title: "", photo: { id, original: id, thumb: id } });
  const [a, b, c] = ["a", "b", "c"].map(item);
  for (let i = 0; i < 20; i++) expect(choose([a, b, c], [a, b])).toBe(c);
  for (let i = 0; i < 20; i++) expect(choose([a, b], [a, b])).toBe(b);
  expect(choose([a], [a])).toBe(a);
  expect(choose([], [a])).toBeUndefined();
});
