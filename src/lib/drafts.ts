import type { Day, DayEdit, NewFile, Photo, PhotoLocation } from "../storage/types.ts";
import { dayFolder, sortPhotos } from "../storage/types.ts";
import { type DateKey, yearOf } from "./dates.ts";
import type { PreparedPhoto } from "./images.ts";

/** A photo chosen in the add dialog but not saved yet. */
export interface Draft {
  photo: PreparedPhoto;
  url: string;
  date: DateKey | ""; // empty until the user picks one, when the file does not say
  group: string;
  location?: PhotoLocation;
  state?: "uploading" | "done" | "failed";
}

/** The day a photo belongs to: the cell it was dropped on, otherwise its EXIF date. */
export function draftFrom(photo: PreparedPhoto, url: string, day: DateKey | ""): Draft {
  const { lat, lng, altitude, takenAt } = photo.exif;
  const date = day || takenAt?.slice(0, 10) || "";
  const location = lat !== undefined && lng !== undefined ? { lat, lng, ...(altitude !== undefined && { altitude }), source: "exif" as const } : undefined;
  return { photo, url, date, group: date || "?", location };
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

/** Sorts drafts into one save per year, because each year is its own repository. */
export async function planSaves(drafts: Draft[], readDay: (date: DateKey) => Promise<Day | null>): Promise<YearSave[]> {
  const years = Map.groupBy(drafts, (d) => yearOf(d.date));
  return Promise.all([...years].sort(([a], [b]) => a - b).map(async ([year, list]) => {
    const edits = await Promise.all([...Map.groupBy(list, (d) => d.date)].map(async ([date, group]): Promise<DayEdit> => {
      const base = await readDay(date);
      const day = base ?? { date, title: "", photos: [], comments: [] };
      return { base, mine: { ...day, photos: sortPhotos([...day.photos, ...group.map(toPhoto)]) } };
    }));
    const files = list.flatMap((d): NewFile[] => {
      const p = toPhoto(d), at = (path: string, blob: Blob) => ({ path: `${dayFolder(d.date)}/${path}`, blob, photoId: p.id });
      return [at(p.original, d.photo.original), at(p.thumb, d.photo.thumb), ...(p.preview ? [at(p.preview, d.photo.preview!)] : [])];
    });
    return { year, edits, files, drafts: list };
  }));
}
