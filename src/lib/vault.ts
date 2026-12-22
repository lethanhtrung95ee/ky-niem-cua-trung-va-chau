import { fromBase64, fromUtf8, toBase64, utf8 } from "./bytes.ts";

// The token is encrypted with a key derived from the password. Neither the password
// nor the token is ever stored in the clear; after a reload the password is needed again.

const KEY = "memories.vault";
const ITERATIONS = 600_000; // OWASP's recommendation for PBKDF2 with SHA-256

export interface Secrets { token: string; login: string; cacheKey: string }
interface Vault { v: 1; iterations: number; salt: string; iv: string; data: string }

export class WrongPassword extends Error {}

async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", utf8(password.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export const hasVault = () => localStorage.getItem(KEY) !== null;
export const removeVault = () => localStorage.removeItem(KEY);

export async function createVault(token: string, login: string, password: string): Promise<Secrets> {
  const secrets: Secrets = { token, login, cacheKey: toBase64(crypto.getRandomValues(new Uint8Array(32))) };
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await passwordKey(password, salt, ITERATIONS);
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, utf8(JSON.stringify(secrets)));
  const vault: Vault = { v: 1, iterations: ITERATIONS, salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
  localStorage.setItem(KEY, JSON.stringify(vault));
  return secrets;
}

export async function openVault(password: string): Promise<Secrets> {
  const vault: Vault = JSON.parse(localStorage.getItem(KEY)!);
  const key = await passwordKey(password, fromBase64(vault.salt), vault.iterations);
  try {
    // AES-GCM checks integrity, so a wrong password fails here instead of giving garbage.
    const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(vault.iv) }, key, fromBase64(vault.data));
    return JSON.parse(fromUtf8(new Uint8Array(data)));
  } catch {
    throw new WrongPassword();
  }
}
