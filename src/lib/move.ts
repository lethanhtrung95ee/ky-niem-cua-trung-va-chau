import { type Day, type DayEdit, sortPhotos } from "../storage/types.ts";
import type { DateKey } from "./dates.ts";

/**
 * Moves photos of a day to another one. When no photo stays behind, the day would disappear, so its title,
 * diary and comments go along and are added to what the other day already says.
 */
export function planMove(source: Day, ids: string[], target: Day | null, to: DateKey): { leave: DayEdit; arrive: DayEdit } {
  const staying = source.photos.filter((p) => !ids.includes(p.id));
  const day = target ?? { date: to, title: "", photos: [], comments: [] };
  const arriving = source.photos.filter((p) => ids.includes(p.id) && !day.photos.some((x) => x.id === p.id));
  const mine: Day = { ...day, photos: sortPhotos([...day.photos, ...arriving]) };
  if (!staying.length) {
    mine.title = day.title || source.title;
    const extraTitle = source.title && source.title !== mine.title ? source.title : "";
    const note = [...new Set([day.note, extraTitle, source.note])].filter(Boolean).join("\n\n");
    if (note) mine.note = note;
    mine.comments = [...day.comments, ...source.comments.filter((c) => !day.comments.some((x) => x.id === c.id))].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  return { leave: { base: source, mine: { ...source, photos: staying } }, arrive: { base: target, mine } };
}
