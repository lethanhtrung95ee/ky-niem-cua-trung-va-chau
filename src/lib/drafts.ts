import type { Day, DayEdit, NewFile, Photo, PhotoLocation } from "../storage/types.ts";
import { dayFolder, sortPhotos } from "../storage/types.ts";
import { type DateKey, yearOf } from "./dates.ts";
import type { PreparedPhoto } from "./images.ts";

/** A photo chosen in the add dialog but not saved yet. */
export interface Draft {
  photo: PreparedPhoto;
  url: string;
  date: DateKey;
  guessed: boolean; // the file does not say when it was taken, so the date is today
  twin?: string; // set when the very same picture is in the calendar or was chosen already
  placed?: boolean; // the user chose the location, or chose to have none
  group: string;
  location?: PhotoLocation;
  state?: "uploading" | "done" | "failed";
}

/** The day a photo belongs to: the cell it was dropped on, otherwise its EXIF date, otherwise today. */
export function draftFrom(photo: PreparedPhoto, url: string, day: DateKey | "", today: DateKey): Draft {
  const { lat, lng, altitude, takenAt } = photo.exif;
  const date = day || takenAt?.slice(0, 10) || today;
  const location = lat !== undefined && lng !== undefined ? { lat, lng, ...(altitude !== undefined && { altitude }), source: "exif" as const } : undefined;
  return { photo, url, date, guessed: !day && !takenAt, group: date, location };
}

export function toPhoto({ photo, location }: Draft): Photo {
  const { id, type, exif, name, preview, tone } = photo;
  return {
    id, name, tone,
    ...(exif.takenAt && { takenAt: exif.takenAt }),
    ...(exif.utcOffset && { utcOffset: exif.utcOffset }),
    original: `originals/${id}.${type}`,
    thumb: `thumbs/${id}.jpg`,
    ...(preview && { preview: `previews/${id}.jpg` }),
    ...(location && { location }),
  };
}

export interface YearSave { year: number; edits: DayEdit[]; files: NewFile[]; drafts: Draft[] }

/** What was written for a day in the add dialog. A missing text was not touched. */
export interface DayTexts { title?: string; note?: string }

/** Sorts drafts into one save per year, because each year is its own repository. */
export async function planSaves(drafts: Draft[], readDay: (date: DateKey) => Promise<Day | null>, texts: Record<DateKey, DayTexts> = {}): Promise<YearSave[]> {
  const years = Map.groupBy(drafts, (d) => yearOf(d.date));
  return Promise.all([...years].sort(([a], [b]) => a - b).map(async ([year, list]) => {
    const edits = await Promise.all([...Map.groupBy(list, (d) => d.date)].map(async ([date, group]): Promise<DayEdit> => {
      const base = await readDay(date);
      const day = base ?? { date, title: "", photos: [], comments: [] };
      const mine: Day = { ...day, photos: sortPhotos([...day.photos, ...group.map(toPhoto)]) };
      const { title, note } = texts[date] ?? {};
      if (title !== undefined) mine.title = title.trim();
      if (note?.trim()) mine.note = note.trim(); else if (note !== undefined) delete mine.note;
      return { base, mine };
    }));
    const files = list.flatMap((d): NewFile[] => {
      const p = toPhoto(d), at = (path: string, blob: Blob) => ({ path: `${dayFolder(d.date)}/${path}`, blob, photoId: p.id });
      return [at(p.original, d.photo.original), at(p.thumb, d.photo.thumb), ...(p.preview ? [at(p.preview, d.photo.preview!)] : [])];
    });
    return { year, edits, files, drafts: list };
  }));
}
