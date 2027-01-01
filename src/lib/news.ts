import { type Comment, type Day, type DayEdit, type Photo } from "../storage/types.ts";
import type { DateKey } from "./dates.ts";
import { personOf } from "./profile.ts";

/** What this browser has already shown of a day. `version` is the Git id it was compared with last. */
export interface Seen { photos: string[]; comments: string[]; title: string; note: string; version?: string }
export type SeenDays = Record<DateKey, Seen>;

/** What came in on a day since it was last looked at here. */
export interface News { date: DateKey; photos: Photo[]; comments: Comment[]; title?: string; note?: string; who: string[] }

const NOTHING: Seen = { photos: [], comments: [], title: "", note: "" };
export const seenOf = (day: Day, version?: string): Seen => ({
  photos: day.photos.map((p) => p.id), comments: day.comments.map((c) => c.id), title: day.title, note: day.note ?? "", ...(version && { version }),
});

/** Leaves out what `me` did, also from another device. `known` are photos seen on any day: one that only moved is not new. */
export function newsOf(day: Day, seen: Seen = NOTHING, me?: string, known: ReadonlySet<string> = new Set(seen.photos)): News | null {
  const byOther = (who?: string) => !who || who !== me;
  const photos = day.photos.filter((p) => !known.has(p.id) && byOther(p.by));
  const comments = day.comments.filter((c) => !seen.comments.includes(c.id) && byOther(personOf(c.author)?.id));
  const title = day.title && day.title !== seen.title && byOther(day.titleBy) ? day.title : undefined;
  const note = day.note && day.note !== seen.note && byOther(day.noteBy) ? day.note : undefined;
  if (!photos.length && !comments.length && !title && !note) return null;
  const who = [...photos.map((p) => p.by), ...comments.map((c) => personOf(c.author)?.id), title && day.titleBy, note && day.noteBy];
  return { date: day.date, photos, comments, title, note, who: [...new Set(who.filter((w) => !!w))] as string[] };
}

/** Adds to what was seen only what was changed here, so that something from the other one saved in between stays new. */
export function withMine(seen: Seen = NOTHING, { base, mine }: DayEdit): Seen {
  const list = (old: string[], before: { id: string }[] = [], now: { id: string }[]) => [
    ...old.filter((id) => now.some((x) => x.id === id) || !before.some((x) => x.id === id)),
    ...now.filter((x) => !before.some((b) => b.id === x.id) && !old.includes(x.id)).map((x) => x.id),
  ];
  return {
    photos: list(seen.photos, base?.photos, mine.photos), comments: list(seen.comments, base?.comments, mine.comments),
    title: mine.title !== (base?.title ?? "") ? mine.title : seen.title, note: (mine.note ?? "") !== (base?.note ?? "") ? mine.note ?? "" : seen.note,
  };
}

/** Writes down who added or wrote what, for the other one to see. */
export function signed({ base, mine }: DayEdit, me: string | undefined): DayEdit {
  if (!me) return { base, mine };
  const day = { ...mine, photos: mine.photos.map((p) => (p.by || base?.photos.some((x) => x.id === p.id) ? p : { ...p, by: me })) };
  if (day.title !== (base?.title ?? "")) day.titleBy = me;
  if ((day.note ?? "") !== (base?.note ?? "")) day.noteBy = me;
  return { base, mine: day };
}
