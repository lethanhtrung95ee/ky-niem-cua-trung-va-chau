import { type DateKey, dateKey, yearOf } from "../lib/dates.ts";
import { mergeDay } from "../lib/merge.ts";
import { drawScene, sampleDays } from "./samples.ts";
import { type Day, type DayEdit, dayFolder, type ExportFile, type MonthIndex, type NewFile, type PhotoRef, type PhotoSize, type SaveProgress, type StorageProvider, summarize } from "./types.ts";

/** Sample data kept in memory. Changes work, and disappear when the page is reloaded. */
export class MockStorageProvider implements StorageProvider {
  readonly kind = "mock";
  private days: Map<DateKey, Day>;
  private files = new Map<string, Blob>();

  constructor(days = sampleDays()) {
    this.days = new Map(days.map((d) => [d.date, d]));
  }

  async getMonth(y: number, m: number): Promise<MonthIndex> {
    const prefix = dateKey(y, m, 1).slice(0, 8);
    const days = [...this.days.values()].filter((d) => d.date.startsWith(prefix));
    return { days: days.sort((a, b) => a.date.localeCompare(b.date)).map(summarize) };
  }

  async getDay(date: DateKey): Promise<Day | null> {
    return structuredClone(this.days.get(date) ?? null);
  }

  async getImage(date: DateKey, photo: PhotoRef, size: PhotoSize): Promise<Blob> {
    const path = size === "thumb" ? photo.thumb : size === "preview" ? (photo.preview ?? photo.original) : photo.original;
    return this.files.get(`${date}/${path}`) ?? drawScene(photo.id);
  }

  async save(_year: number, edits: DayEdit[], files: NewFile[], _message: string, progress?: SaveProgress): Promise<Day[]> {
    for (const f of files) {
      this.files.set(`${_year}-${f.path.slice(0, 5).replace("/", "-")}/${f.path.slice(6)}`, f.blob);
      progress?.photo?.(f.photoId, "done");
    }
    return edits.map(({ base, mine }) => {
      const merged = mergeDay(base, structuredClone(mine), this.days.get(mine.date) ?? null);
      if (merged.photos.length) this.days.set(merged.date, merged);
      else this.days.delete(merged.date);
      return structuredClone(merged);
    });
  }

  async findPhoto(year: number, id: string): Promise<DateKey | null> {
    for (const d of this.days.values()) if (yearOf(d.date) === year && d.photos.some((p) => p.id === id)) return d.date;
    return null;
  }

  async refresh(): Promise<boolean> {
    return false;
  }

  async listForExport(year: number): Promise<ExportFile[]> {
    const out: ExportFile[] = [];
    for (const day of this.days.values()) {
      if (yearOf(day.date) !== year) continue;
      const json = new Blob([JSON.stringify(day, null, 2)]);
      out.push({ path: `${dayFolder(day.date)}/day.json`, size: json.size, read: async () => json });
      for (const p of day.photos) {
        const blob = await this.getImage(day.date, p, "original");
        const path = p.original.includes("/") ? p.original : `originals/${p.id}.svg`;
        out.push({ path: `${dayFolder(day.date)}/${path}`, size: blob.size, read: async () => blob });
      }
    }
    return out;
  }
}
