import { expect, it } from "vitest";
import { hueOf } from "../src/lib/tone.ts";

const paint = (...colors: number[][]) => colors.flatMap((c) => [...c, 255]);
it("finds the hue a picture leans to", () => {
  expect(hueOf(paint([200, 20, 20]))).toBe(0);
  expect(hueOf(paint([20, 20, 200]))).toBe(240);
  expect(hueOf(paint([10, 120, 110], [128, 128, 128], [20, 140, 130]))).toBeCloseTo(175, -1);
});
it("leaves grey and evenly mixed pictures alone", () => {
  expect(hueOf(paint([90, 90, 90], [255, 255, 255]))).toBeUndefined();
  expect(hueOf(paint([255, 0, 0], [0, 255, 255]))).toBeUndefined();
  expect(hueOf([])).toBeUndefined();
});
