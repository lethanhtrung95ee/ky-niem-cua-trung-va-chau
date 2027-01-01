import { useSyncExternalStore } from "react";

/** The two people of this calendar. The picture of each is avatars/<id>.jpg in the private repository. */
export const PEOPLE = [{ id: "trung", name: "Trung" }, { id: "chau", name: "Châu" }] as const;
export type Person = (typeof PEOPLE)[number];

const plain = (name: string) => name.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Also finds names typed without accents or capitals, as in older comments. */
export const personOf = (name: string): Person | undefined => PEOPLE.find((p) => plain(p.name) === plain(name));

const KEY = "memories.author";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The same, outside of the screens. */
export function currentProfile(): Person | undefined {
  try {
    return personOf(localStorage.getItem(KEY) ?? "");
  } catch {
    return undefined;
  }
}
/** Who uses this browser. Chosen once, then remembered. */
export const useProfile = () => useSyncExternalStore(subscribe, () => personOf(localStorage.getItem(KEY) ?? ""));
export function chooseProfile(person: Person) {
  localStorage.setItem(KEY, person.name);
  listeners.forEach((tell) => tell());
}
