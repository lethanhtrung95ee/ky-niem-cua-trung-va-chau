import { describe, expect, it } from "vitest";
import { mergeDay } from "../src/lib/merge.ts";
import type { Comment, Day, Photo } from "../src/storage/types.ts";

const photo = (id: string, more: Partial<Photo> = {}): Photo => ({ id, original: id, thumb: id, ...more });
const comment = (id: string, text = id): Comment => ({ id, author: "Mẹ", text, createdAt: `2026-01-01T00:00:0${id.at(-1)}Z` });
const day = (more: Partial<Day> = {}): Day => ({ date: "2026-12-21", title: "Gốc", photos: [photo("a"), photo("b")], comments: [comment("c1")], ...more });
const ids = (list: { id: string }[]) => list.map((x) => x.id).sort();

describe("mergeDay", () => {
  it("takes the only side that changed", () => {
    expect(mergeDay(day(), day({ title: "Mới" }), day()).title).toBe("Mới");
    expect(mergeDay(day(), day(), day({ title: "Máy kia" })).title).toBe("Máy kia");
    expect(mergeDay(day(), day({ title: "" }), day()).title).toBe("");
  });
  it("prefers this computer when both renamed the day", () => {
    expect(mergeDay(day(), day({ title: "Đây" }), day({ title: "Kia" })).title).toBe("Đây");
  });
  it("keeps photos added on both sides, sorted by time", () => {
    const mine = day({ photos: [...day().photos, photo("m", { takenAt: "2026-12-21T09:00:00" })] });
    const theirs = day({ photos: [...day().photos, photo("t", { takenAt: "2026-12-21T08:00:00" })] });
    expect(mergeDay(day(), mine, theirs).photos.map((p) => p.id)).toEqual(["t", "m", "a", "b"]);
  });
  it("respects a deletion, unless the other side edited the photo", () => {
    expect(ids(mergeDay(day(), day({ photos: [photo("a")] }), day()).photos)).toEqual(["a"]);
    expect(ids(mergeDay(day(), day(), day({ photos: [photo("a")] })).photos)).toEqual(["a"]);
    const edited = day({ photos: [photo("a"), photo("b", { location: { placeName: "Huế", source: "manual" } })] });
    expect(ids(mergeDay(day(), day({ photos: [photo("a")] }), edited).photos)).toEqual(["a", "b"]);
  });
  it("never loses a note written on both sides", () => {
    expect(mergeDay(day(), day({ note: "đây" }), day({ note: "kia" })).note).toBe("kia\n\nđây");
    expect(mergeDay(day({ note: "cũ" }), day(), day({ note: "cũ" }))).not.toHaveProperty("note");
  });
  it("joins comments and keeps them when a photo is deleted", () => {
    const mine = day({ comments: [comment("c1"), comment("c2")] }), theirs = day({ comments: [comment("c1"), comment("c3")] });
    expect(ids(mergeDay(day(), mine, theirs).comments)).toEqual(["c1", "c2", "c3"]);
    expect(ids(mergeDay(day(), day({ photos: [photo("b")] }), day()).comments)).toEqual(["c1"]);
  });
  it("handles a day that one side does not have", () => {
    expect(ids(mergeDay(null, day(), null).photos)).toEqual(["a", "b"]);
    expect(ids(mergeDay(null, day({ photos: [photo("x")] }), day()).photos)).toEqual(["a", "b", "x"]);
    expect(mergeDay(day(), day({ title: "Mới" }), null).photos).toEqual([]);
  });
  it("gives the same result when repeated", () => {
    const once = mergeDay(day(), day({ title: "Mới" }), day());
    expect(mergeDay(day(), day({ title: "Mới" }), once)).toEqual(once);
  });
});
