import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { draftFrom, planSaves } from "../src/lib/drafts.ts";
import { detectType, readExif } from "../src/lib/exif.ts";
import type { PreparedPhoto } from "../src/lib/images.ts";
import { addCities, cityInAddress, fullName, parseCoordinates, placeLabel, searchPlaces, whereabouts } from "../src/lib/places.ts";

const load = (name: string): ArrayBuffer => {
  const b = readFileSync(new URL(`fixtures/${name}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const prepared = (id: string, name: string): PreparedPhoto => ({ id, name, type: "jpg", exif: readExif(load(name)), original: new Blob(), thumb: new Blob(), tone: "dark" });

describe("EXIF", () => {
  it("reads date, time zone and place from every format", () => {
    const dalat = { lat: 11.94, lng: 108.438, altitude: 1500 };
    expect(readExif(load("a.jpg"))).toEqual({ takenAt: "2026-12-19T17:05:00", utcOffset: "+07:00", ...dalat });
    expect(readExif(load("c.png"))).toEqual({ takenAt: "2026-12-20T10:00:00", utcOffset: "-06:00", lat: 29.76, lng: -95.37, altitude: 15 });
    expect(readExif(load("d.webp"))).toEqual({ takenAt: "2026-12-21T23:59:59", utcOffset: "+07:00", ...dalat });
    expect(readExif(load("e.heic"))).toEqual({ takenAt: "2026-12-21T07:15:00", utcOffset: "+07:00", ...dalat });
  });
  it("ignores missing, impossible and damaged values", () => {
    expect(readExif(load("plain.jpg"))).toEqual({});
    const bad = readExif(load("bad-date.jpg"));
    expect(bad.takenAt).toBeUndefined();
    expect(bad.lat).toBeUndefined();
    const whole = load("a.jpg");
    for (let n = 0; n < 400; n++) expect(() => readExif(whole.slice(0, n))).not.toThrow();
  });
  it("tells formats apart by content", () => {
    expect(["a.jpg", "c.png", "d.webp", "e.heic"].map((n) => detectType(load(n)))).toEqual(["jpg", "png", "webp", "heic"]);
    expect(detectType(new TextEncoder().encode("<svg onload=alert(1)></svg>").buffer as ArrayBuffer)).toBeNull();
  });
});

describe("which day a photo goes to", () => {
  it("uses the EXIF date, or the cell it was dropped on, or today", () => {
    expect(draftFrom(prepared("1", "d.webp"), "", "", "2026-12-22").date).toBe("2026-12-21"); // 23:59 stays on its own day
    expect(draftFrom(prepared("1", "d.webp"), "", "2026-12-05", "2026-12-22").date).toBe("2026-12-05");
    expect(draftFrom(prepared("1", "plain.jpg"), "", "", "2026-12-22")).toMatchObject({ date: "2026-12-22", guessed: true });
  });
  it("splits five photos of three days, across years, into one save per year", async () => {
    const drafts = ["a.jpg", "b.jpg", "c.png", "d.webp"].map((n, i) => draftFrom(prepared(String(i), n), "", "", "2026-12-22"));
    drafts.push(draftFrom(prepared("9", "plain.jpg"), "", "2027-01-01", "2026-12-22"));
    const saves = await planSaves(drafts, async () => null);
    expect(saves.map((s) => [s.year, s.edits.map((e) => [e.mine.date, e.mine.photos.map((p) => p.id)])])).toEqual([
      [2026, [["2026-12-19", ["1", "0"]], ["2026-12-20", ["2"]], ["2026-12-21", ["3"]]]],
      [2027, [["2027-01-01", ["9"]]]],
    ]);
  });
});

describe("places", () => {
  it("searches without accents and reads Google Maps coordinates", () => {
    expect(searchPlaces("da lat")[0].name).toBe("Đà Lạt");
    expect(searchPlaces("sai gon")[0].name).toBe("TP. Hồ Chí Minh");
    expect(parseCoordinates("https://www.google.com/maps/@29.7604,-95.3698,15z")).toEqual({ lat: 29.7604, lng: -95.3698 });
    expect(parseCoordinates("Nhà bà ngoại")).toBeNull();
    expect(placeLabel({ lat: 11.95, lng: 108.44, source: "exif" })).toBe("Near Đà Lạt");
  });
});

describe("places around the world", () => {
  const first = (text: string) => { const [p] = searchPlaces(text); return p && `${fullName(p)} | ${whereabouts(p)}`; };
  it("finds cities and tells those with the same name apart", () => {
    addCities(readFileSync("public/cities.txt", "utf8"));
    expect(first("houston")).toBe("Houston, TX | Texas, United States");
    expect(first("westminster ca")).toBe("Westminster, CA | California, United States");
    expect(first("Westminster, California")).toBe("Westminster, CA | California, United States");
    expect(first("garden gr")).toBe("Garden Grove, CA | California, United States");
    expect(first("paris")).toBe("Paris, France | France");
    expect(first("paris texas")).toBe("Paris, TX | Texas, United States");
    expect(first("tokyo")).toBe("Tokyo, Japan | Japan");
    expect(first("da lat")).toBe("Đà Lạt | Vietnam");
    expect(first("yosemite")).toBe("Yosemite | United States");
  });
  it("reads the city out of an address", () => {
    expect(cityInAddress("9200 Bolsa Ave, Westminster, CA 92683")).toMatchObject({ name: "Westminster", region: "CA" });
    expect(cityInAddress("Nhà bà ngoại")).toBeUndefined();
  });
  it("names the nearest city for coordinates from a photo", () => {
    expect(placeLabel({ lat: 29.75, lng: -95.36, source: "exif" })).toBe("Near Houston, TX");
  });
});
