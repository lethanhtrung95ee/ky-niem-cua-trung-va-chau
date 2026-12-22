import { describe, expect, it } from "vitest";
import { type Draft, planSaves } from "../src/lib/drafts.ts";
import type { Day } from "../src/storage/types.ts";

const draft = (id: string, date: string) => ({ photo: { id, type: "jpg", exif: {}, name: id, original: new Blob(), thumb: new Blob() }, url: "", date, guessed: false, group: date }) as unknown as Draft;
const old: Day = { date: "2026-12-19", title: "Old", note: "Kept", photos: [], comments: [] };
const plan = async (texts?: Parameters<typeof planSaves>[2]) => (await planSaves([draft("a", old.date)], async () => old, texts))[0].edits[0].mine;

describe("what is written while adding photos", () => {
  it("changes only the texts that were touched", async () => {
    expect(await plan({ [old.date]: { title: " New " } })).toMatchObject({ title: "New", note: "Kept" });
    expect(await plan()).toMatchObject({ title: "Old", note: "Kept" });
  });
  it("drops a diary that was emptied", async () => {
    expect(await plan({ [old.date]: { note: "" } })).not.toHaveProperty("note");
  });
});
