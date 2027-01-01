import type { DateKey } from "../lib/dates.ts";
import type { OurDay } from "../lib/holidays.ts";
import type { Plan, PlansEdit } from "../lib/plans.ts";
import type { AppError } from "./errors.ts";
import type { ExportedFile } from "../lib/workouts.ts";

export interface PhotoLocation {
  lat?: number; // decimal degrees, WGS84; missing when only a name was typed
  lng?: number;
  altitude?: number;
  placeName?: string;
  source: "exif" | "manual";
}

export interface Photo {
  id: string; // first 16 hex digits of the original file's SHA-256
  takenAt?: string; // local time where it was taken, e.g. "2026-12-19T17:05:00"
  utcOffset?: string; // e.g. "+07:00"
  name?: string;
  original: string; // paths are relative to the day folder
  thumb: string;
  preview?: string; // missing when the original is already small enough to show
  tone?: "light" | "dark"; // brightness behind the text in a calendar cell
  location?: PhotoLocation;
  by?: string; // who added it, an id of PEOPLE
}

export interface Comment { id: string; author: string; text: string; createdAt: string }

/** Title, note and comments belong to the day, so they are the same whichever of its photos is on show. */
export interface Day { date: DateKey; title: string; note?: string; titleBy?: string; noteBy?: string; photos: Photo[]; comments: Comment[] }

/** Early versions kept a note and comments with each photo. Moves them to the day. */
export function upgradeDay(day: Day): Day {
  const notes = new Set(day.note ? [day.note] : []);
  const photos = day.photos.map((photo) => {
    const { note, ...rest } = photo as Photo & { note?: string };
    if (note) notes.add(note);
    return rest;
  });
  const comments = day.comments.map(({ id, author, text, createdAt }) => ({ id, author, text, createdAt }));
  const { titleBy, noteBy } = day;
  return { date: day.date, title: day.title, ...(titleBy && { titleBy }), ...(noteBy && { noteBy }), ...(notes.size && { note: [...notes].join("\n\n") }), photos, comments };
}

export type PhotoRef = Pick<Photo, "id" | "original" | "thumb" | "preview" | "tone">;
export interface DaySummary { date: DateKey; title: string; count: number; photos: PhotoRef[] }
export interface MonthIndex { days: DaySummary[] }

/** What changed on one day: the version editing started from, and the edited version. */
export interface DayEdit { base: Day | null; mine: Day }

/** A file to upload. path is relative to the year repo, e.g. "12/21/thumbs/ab12.jpg". */
export interface NewFile { path: string; blob: Blob; photoId: string }

export type PhotoSize = "thumb" | "preview" | "original";

export interface SaveProgress {
  photo?: (photoId: string, state: "uploading" | "done" | "failed") => void;
  status?: (text: string) => void;
}

export interface ExportFile { path: string; size: number; read: () => Promise<Blob> }

export interface StorageProvider {
  getMonth(y: number, m: number): Promise<MonthIndex>;
  getDay(date: DateKey): Promise<Day | null>;
  getImage(date: DateKey, photo: PhotoRef, size: PhotoSize): Promise<Blob>;
  /** All edits must be in the same year. Saves them together and returns what was stored. */
  save(year: number, edits: DayEdit[], files: NewFile[], message: string, progress?: SaveProgress, plans?: PlansEdit): Promise<Day[]>;
  /** The Git id of what is written about each day of a year. It changes with any change to the day. */
  getDayVersions(year: number): Promise<Map<DateKey, string>>;
  /** What the two have to do in a year. */
  getPlans(year: number): Promise<Plan[]>;
  /** The days that come back every year, or null when this year's repository does not list any. */
  getOurDays(year: number): Promise<OurDay[] | null>;
  /** The picture of a person, or null without one. */
  getAvatar(year: number, id: string): Promise<Blob | null>;
  /** The picture of a cat that walks over the page, or null without one. */
  getPet(year: number, id: string): Promise<Blob | null>;
  /** The day that already holds this photo, if any. */
  findPhoto(year: number, id: string): Promise<DateKey | null>;
  /** Looks for changes made elsewhere. Resolves to true when cached months and days are out of date. */
  refresh(year: number): Promise<boolean>;
  listForExport(year: number): Promise<ExportFile[]>;
  /** The training exports. With `saved`, only what this browser already has: null when that is nothing. */
  getWorkoutFiles(saved?: boolean): Promise<ExportedFile[] | null>;
  /** Called for problems that did not stop the work, such as showing saved data while offline. */
  onWarning?: (error: AppError) => void;
  /** Called when a check in the background found that a year is not as it was first shown. */
  onChange?: (year: number) => void;
}

export const avatarPath = (id: string) => `avatars/${id}.jpg`;
export const dayFolder = (date: DateKey) => `${date.slice(5, 7)}/${date.slice(8, 10)}`;

export function sortPhotos(photos: Photo[]): Photo[] {
  // Array.sort is stable, so photos without a time keep the order they were added in, at the end.
  const time = (p: Photo) => p.takenAt ?? "~";
  return [...photos].sort((a, b) => (time(a) < time(b) ? -1 : time(a) > time(b) ? 1 : 0));
}

export function summarize(day: Day): DaySummary {
  return {
    date: day.date,
    title: day.title,
    count: day.photos.length,
    photos: day.photos.map(({ id, original, thumb, preview, tone }) => ({ id, original, thumb, preview, tone })),
  };
}
