import type { Plan, PlansEdit } from "./plans.ts";
import { type Day, type Photo, sortPhotos } from "../storage/types.ts";

/** Three-way pick: whichever side changed wins; if both did, `both` decides. */
function pick<T>(base: T, mine: T, theirs: T, both: (mine: T, theirs: T) => T): T {
  const same = (a: T, b: T) => JSON.stringify(a) === JSON.stringify(b);
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  return both(mine, theirs);
}

/** Merges two lists by id. An item deleted on one side stays only if the other side edited it. */
function mergeById<T extends { id: string }>(base: T[], mine: T[], theirs: T[], both: (base: T | undefined, mine: T, theirs: T) => T): T[] {
  const byId = (list: T[]) => new Map(list.map((x) => [x.id, x]));
  const b = byId(base), m = byId(mine), t = byId(theirs);
  const changed = (item: T, id: string) => JSON.stringify(item) !== JSON.stringify(b.get(id));
  const out: T[] = [];
  for (const id of new Set([...t.keys(), ...m.keys()])) {
    const x = m.get(id), y = t.get(id);
    if (x && y) out.push(both(b.get(id), x, y));
    else {
      const only = (x ?? y)!;
      if (!b.has(id) || changed(only, id)) out.push(only);
    }
  }
  return out;
}

/** Plans written on both computers are all kept; for one changed on both, the change made here wins. */
export const mergePlans = ({ base, mine }: PlansEdit, theirs: Plan[]): Plan[] => mergeById(base, mine, theirs, (b, m, t) => pick(b ?? m, m, t, (x) => x));

const joinNotes = (mine?: string, theirs?: string) => (mine && theirs ? `${theirs}\n\n${mine}` : mine || theirs);

function mergePhoto(base: Photo | undefined, mine: Photo, theirs: Photo): Photo {
  return {
    ...theirs,
    ...mine,
    location: pick(base?.location, mine.location, theirs.location, (m) => m),
  };
}

/**
 * Combines an edit made here with a version saved from another computer.
 * base is what this edit started from; null means the day did not exist yet.
 */
export function mergeDay(base: Day | null, mine: Day, theirs: Day | null): Day {
  const other = theirs ?? { ...mine, title: "", note: undefined, photos: [], comments: [] };
  const photos = mergeById(base?.photos ?? [], mine.photos, other.photos, mergePhoto);
  const comments = mergeById(base?.comments ?? [], mine.comments, other.comments, (b, m, t) => pick(b ?? m, m, t, (x) => x));
  const note = pick(base?.note, mine.note, other.note, joinNotes); // never lose text: keep both
  const title = pick(base?.title ?? "", mine.title, other.title, (m, t) => m || t);
  const titleBy = title === mine.title ? mine.titleBy : other.titleBy;
  const noteBy = note === mine.note ? mine.noteBy : note === other.note ? other.noteBy : undefined; // both wrote
  return {
    date: mine.date,
    title,
    ...(titleBy && { titleBy }),
    ...(noteBy && { noteBy }),
    ...(note && { note }),
    photos: sortPhotos(photos),
    comments: comments.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}
