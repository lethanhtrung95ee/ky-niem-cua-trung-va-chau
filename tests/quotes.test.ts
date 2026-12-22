import { describe, expect, it } from "vitest";
import { QUOTES, quoteOf } from "../src/lib/quotes.ts";

describe("the line of the day", () => {
  it("shows every one once before any comes back", () => {
    const days = QUOTES.map((_, i) => new Date(Date.UTC(2026, 11, 22 + i)).toISOString().slice(0, 10));
    expect(new Set(days.map((d) => quoteOf(d).en)).size).toBe(QUOTES.length);
    expect(quoteOf("2026-12-22")).toBe(quoteOf("2026-12-22"));
  });
});
