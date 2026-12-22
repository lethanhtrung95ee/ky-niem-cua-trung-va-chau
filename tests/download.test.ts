import { unzipSync } from "fflate";
import { expect, it } from "vitest";
import { makeZip, splitBySize } from "../src/lib/download.ts";
import { choose } from "../src/ui/useRotation.ts";

it("packs a year that can be unpacked again", async () => {
  const file = (path: string, text: string) => ({ path, size: text.length, read: async () => new Blob([text]) });
  const files = [file("12/19/day.json", JSON.stringify({ title: "Sinh nhật mẹ" })), file("12/19/originals/a.jpg", "ảnh"), file("12/index.json", "{}")];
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
