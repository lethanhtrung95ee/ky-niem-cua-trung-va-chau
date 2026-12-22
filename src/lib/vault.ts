import { fromBase64, fromUtf8, toBase64, utf8 } from "./bytes.ts";

// The token is kept encrypted in IndexedDB, next to a key that the browser never lets
// scripts read out. That keeps the token out of plain sight (dev tools, copied text),
// but whoever can open this browser profile can open the app: there is no password.

const DATABASE = "memories-vault", STORE = "vault", ENTRY = "token";

export interface Secrets { token: string; login: string; cacheKey: string }
interface Entry { key: CryptoKey; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer }

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function withStore<T>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const request = indexedDB.open(DATABASE, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE);
  const db = await done(request);
  try {
    const transaction = db.transaction(STORE, mode);
    const finished = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
    const [result] = await Promise.all([done(use(transaction.objectStore(STORE))), finished]);
    return result;
  } finally {
    db.close();
  }
}

async function store(secrets: Secrets) {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, utf8(JSON.stringify(secrets)));
  await withStore("readwrite", (s) => s.put({ key, iv, data } satisfies Entry, ENTRY));
}

export async function saveToken(token: string, login: string): Promise<Secrets> {
  const secrets: Secrets = { token, login, cacheKey: toBase64(crypto.getRandomValues(new Uint8Array(32))) };
  await store(secrets);
  return secrets;
}

/** The saved token, or null when there is none or it cannot be read. */
export async function loadToken(): Promise<Secrets | null> {
  try {
    const entry: Entry | undefined = await withStore("readonly", (s) => s.get(ENTRY));
    if (!entry) return null;
    return JSON.parse(fromUtf8(new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: entry.iv }, entry.key, entry.data))));
  } catch {
    return null;
  }
}

export async function removeToken() {
  localStorage.removeItem(OLD_KEY);
  await withStore("readwrite", (s) => s.delete(ENTRY));
}

// The first version locked the token with a password. GitHub shows a token only once,
// so a token saved that way is opened with its password one last time and saved again.

const OLD_KEY = "memories.vault";
interface OldVault { iterations: number; salt: string; iv: string; data: string }

export class WrongPassword extends Error {}

export const hasOldVault = () => localStorage.getItem(OLD_KEY) !== null;

export async function convertOldVault(password: string): Promise<Secrets> {
  const vault: OldVault = JSON.parse(localStorage.getItem(OLD_KEY)!);
  const material = await crypto.subtle.importKey("raw", utf8(password.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: fromBase64(vault.salt), iterations: vault.iterations }, material, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  let secrets: Secrets;
  try {
    secrets = JSON.parse(fromUtf8(new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(vault.iv) }, key, fromBase64(vault.data)))));
  } catch {
    throw new WrongPassword();
  }
  await store(secrets);
  localStorage.removeItem(OLD_KEY);
  return secrets;
}
