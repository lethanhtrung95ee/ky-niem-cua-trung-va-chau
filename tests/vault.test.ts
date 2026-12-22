import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import { convertOldVault, hasOldVault, loadToken, removeToken, saveToken, WrongPassword } from "../src/lib/vault.ts";
import { deleteCache, openCache } from "../src/storage/cache.ts";
import { toBase64, utf8 } from "../src/lib/bytes.ts";

const stored = new Map<string, string>();
beforeEach(async () => {
  stored.clear();
  globalThis.localStorage = { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v), removeItem: (k: string) => void stored.delete(k) } as unknown as Storage;
  await removeToken();
});

it("remembers the token until it is removed", async () => {
  expect(await loadToken()).toBeNull();
  const saved = await saveToken("github_pat_secret", "tester");
  expect(await loadToken()).toEqual(saved);
  expect(saved).toMatchObject({ token: "github_pat_secret", login: "tester" });
  await removeToken();
  expect(await loadToken()).toBeNull();
});

it("stores no readable token, and a key that cannot be exported", async () => {
  await saveToken("github_pat_secret", "tester");
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("memories-vault"); r.onsuccess = () => ok(r.result); });
  const entry = await new Promise<{ key: CryptoKey; data: ArrayBuffer }>((ok) => { const r = db.transaction("vault").objectStore("vault").get("token"); r.onsuccess = () => ok(r.result); });
  db.close();
  expect(new TextDecoder().decode(entry.data)).not.toMatch(/secret|tester/);
  await expect(crypto.subtle.exportKey("raw", entry.key)).rejects.toThrow();
});

it("moves a token saved by the password version, once", async () => {
  const secrets = { token: "github_pat_old", login: "tester", cacheKey: toBase64(new Uint8Array(32)) };
  const salt = new Uint8Array(16).fill(1), iv = new Uint8Array(12).fill(2);
  const material = await crypto.subtle.importKey("raw", utf8("mật khẩu dài"), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 600_000 }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, utf8(JSON.stringify(secrets)));
  stored.set("memories.vault", JSON.stringify({ v: 1, iterations: 600_000, salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(data)) }));

  await expect(convertOldVault("sai")).rejects.toBeInstanceOf(WrongPassword);
  expect(hasOldVault()).toBe(true);
  expect(await convertOldVault("mật khẩu dài")).toEqual(secrets);
  expect(hasOldVault()).toBe(false);
  expect(await loadToken()).toEqual(secrets);
});

it("encrypts cached files", async () => {
  const { cacheKey } = await saveToken("t", "l");
  const cache = await openCache(cacheKey);
  await cache.put("a", utf8("riêng tư"));
  expect(new TextDecoder().decode((await cache.get("a"))!)).toBe("riêng tư");
  const { cacheKey: other } = await saveToken("t", "l");
  expect(await (await openCache(other)).get("a")).toBeNull();
  await deleteCache();
});
