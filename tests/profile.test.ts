import { expect, test } from "vitest";
import { personOf } from "../src/lib/profile.ts";

test("finds a person however the name was typed", () => {
  expect(personOf("Châu")?.id).toBe("chau");
  expect(personOf(" chau ")?.id).toBe("chau");
  expect(personOf("TRUNG")?.id).toBe("trung");
  expect(personOf("Cha\u0302u")?.id).toBe("chau");
  expect(personOf("Mẹ")).toBeUndefined();
  expect(personOf("")).toBeUndefined();
});
