import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import { createVault, hasVault, openVault, WrongPassword } from "../src/lib/vault.ts";
import { deleteCache, openCache } from "../src/storage/cache.ts";
import { utf8 } from "../src/lib/bytes.ts";

const stored = new Map<string, string>();
beforeEach(() => {
  stored.clear();
  globalThis.localStorage = { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v), removeItem: (k: string) => void stored.delete(k) } as unknown as Storage;
});

it("opens only with the right password and stores nothing readable", async () => {
  await createVault("github_pat_secret", "tester", "mật khẩu dài");
  expect(hasVault()).toBe(true);
  expect([...stored.values()].join()).not.toMatch(/secret|tester|mật/);
  expect(await openVault("mật khẩu dài")).toMatchObject({ token: "github_pat_secret", login: "tester" });
  await expect(openVault("sai")).rejects.toBeInstanceOf(WrongPassword);
});

it("encrypts cached files", async () => {
  const { cacheKey } = await createVault("t", "l", "p");
  const cache = await openCache(cacheKey);
  await cache.put("a", utf8("riêng tư"));
  expect(new TextDecoder().decode((await cache.get("a"))!)).toBe("riêng tư");
  const { cacheKey: other } = await createVault("t", "l", "p");
  expect(await (await openCache(other)).get("a")).toBeNull();
  await deleteCache();
});
