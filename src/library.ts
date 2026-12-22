import { useEffect, useState, useSyncExternalStore } from "react";
import { type DateKey, monthOf, yearOf } from "./lib/dates.ts";
import { type Cache, memoryCache } from "./storage/cache.ts";
import { type AppError, toAppError } from "./storage/errors.ts";
import type { Day, DayEdit, MonthIndex, NewFile, PhotoLocation, PhotoRef, PhotoSize, SaveProgress, StorageProvider } from "./storage/types.ts";

const monthId = (y: number, m: number) => `${y}-${m}`;

const samePlace = (a: PhotoLocation) => (b: PhotoLocation) => a.placeName === b.placeName;

/** Holds what has been loaded so far and tells React when it changes. The UI talks only to this. */
export class Library {
  readonly provider: StorageProvider;
  problem: AppError | null = null;
  readonly authors = new Set<string>();
  /** Years whose repository does not exist or cannot be reached with this token. */
  readonly missingYears = new Set<number>();
  /** Where personal things that do not belong in a repository are kept, such as the chosen wallpaper. */
  readonly personal: Cache;
  /** Places used lately, the latest first, to pick again with one click. Kept encrypted, in this browser only. */
  places: PhotoLocation[] = [];
  private readPlaces?: Promise<void>;
  private failed = new Set<string>();
  private months = new Map<string, MonthIndex>();
  private days = new Map<DateKey, Day | null>();
  private pending = new Map<string, Promise<unknown>>();
  private urls = new Map<string, Promise<string>>();
  private listeners = new Set<() => void>();
  version = 0;

  constructor(provider: StorageProvider, personal: Cache = memoryCache()) {
    this.provider = provider;
    this.personal = personal;
    provider.onWarning = (e) => this.report(e);
    provider.onChange = (year) => void this.reload(year);
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  private changed() {
    this.version++;
    this.listeners.forEach((fn) => fn());
  }

  report(error: unknown) {
    this.problem = toAppError(error);
    this.changed();
  }
  dismissProblem() {
    this.problem = null;
    this.changed();
  }

  private load<T>(id: string, year: number, read: () => Promise<T>, store: (value: T) => void) {
    if (this.pending.has(id) || this.failed.has(id) || this.missingYears.has(year)) return;
    const work = read().then(store, (e) => {
      this.failed.add(id); // not asked for again until retry() or refresh()
      if (toAppError(e).kind === "missing-repo") this.missingYears.add(year);
      else this.report(e);
    }).finally(() => {
      this.pending.delete(id);
      this.changed();
    });
    this.pending.set(id, work);
  }

  month = (y: number, m: number) => this.months.get(monthId(y, m));
  day = (date: DateKey) => this.days.get(date);

  loadMonth(y: number, m: number) {
    const id = monthId(y, m);
    if (!this.months.has(id)) this.load(`m${id}`, y, () => this.provider.getMonth(y, m), (v) => this.months.set(id, v));
  }
  loadDay(date: DateKey) {
    if (!this.days.has(date)) this.load(`d${date}`, yearOf(date), () => this.provider.getDay(date), (v) => this.setDay(date, v));
  }
  private setDay(date: DateKey, day: Day | null) {
    this.days.set(date, day);
    day?.comments.forEach((c) => this.authors.add(c.author));
    day?.photos.forEach((p) => p.location?.placeName && !this.places.some(samePlace(p.location)) && this.places.push(p.location));
  }

  /** Reads the places used in this browser, and those of the latest days on show. */
  loadPlaces() {
    this.readPlaces ??= this.personal.get("places").then((bytes) => {
      const stored: PhotoLocation[] = bytes ? JSON.parse(new TextDecoder().decode(bytes)) : [];
      this.places = [...stored, ...this.places.filter((p) => !stored.some(samePlace(p)))];
      this.changed();
    }).catch(() => {});
    const dates = [...this.months.values()].flatMap((m) => m.days.map((d) => d.date)).sort().slice(-5);
    dates.forEach((date) => this.loadDay(date));
  }
  rememberPlace(place: PhotoLocation) {
    if (!place.placeName) return;
    this.places = [place, ...this.places.filter((p) => !samePlace(place)(p))].slice(0, 12);
    void this.personal.put("places", new TextEncoder().encode(JSON.stringify(this.places))).catch(() => {});
  }

  image(date: DateKey, photo: PhotoRef, size: PhotoSize): Promise<string> {
    const key = `${date}/${photo.id}/${size}`;
    let url = this.urls.get(key);
    if (!url) {
      url = this.provider.getImage(date, photo, size).then((b) => URL.createObjectURL(b));
      url.catch(() => this.urls.delete(key));
      this.urls.set(key, url);
    }
    return url;
  }

  async save(year: number, edits: DayEdit[], files: NewFile[], message: string, progress?: SaveProgress): Promise<Day[]> {
    const saved = await this.provider.save(year, edits, files, message, progress);
    for (const day of saved) {
      this.setDay(day.date, day.photos.length ? day : null);
      const y = yearOf(day.date), m = monthOf(day.date);
      this.months.set(monthId(y, m), await this.provider.getMonth(y, m));
    }
    this.problem = null;
    this.changed();
    return saved;
  }

  retry() {
    this.failed.clear();
    this.missingYears.clear();
    this.problem = null;
    this.changed();
  }

  async refresh(year: number) {
    try {
      if (await this.provider.refresh(year)) await this.reload(year);
      if (this.problem?.kind === "network") this.dismissProblem();
    } catch (e) {
      this.report(e);
    }
  }
  /** Reads again what was loaded for a year. The old version stays on screen until the new one is here. */
  private async reload(year: number) {
    const months = [...this.months.keys()].filter((id) => id.startsWith(`${year}-`));
    const days = [...this.days.keys()].filter((date) => yearOf(date) === year);
    this.failed.clear();
    this.missingYears.delete(year);
    try {
      const [newMonths, newDays] = await Promise.all([
        Promise.all(months.map((id) => this.provider.getMonth(year, Number(id.split("-")[1])))),
        Promise.all(days.map((date) => this.provider.getDay(date))),
      ]);
      months.forEach((id, i) => this.months.set(id, newMonths[i]));
      days.forEach((date, i) => this.setDay(date, newDays[i]));
      this.changed();
    } catch (e) {
      if (toAppError(e).kind !== "missing-repo") return this.report(e);
      this.missingYears.add(year);
      months.forEach((id) => this.months.delete(id));
      days.forEach((date) => this.days.delete(date));
      this.changed();
    }
  }
}

export function useLibrary(library: Library): number {
  return useSyncExternalStore(library.subscribe, () => library.version);
}

export function useImage(library: Library, date: DateKey | undefined, photo: PhotoRef | undefined, size: PhotoSize): string | undefined {
  const key = photo && date ? `${date}/${photo.id}/${size}` : "";
  const [loaded, setLoaded] = useState({ key: "", url: "" });
  useEffect(() => {
    if (!photo || !date) return;
    let live = true;
    library.image(date, photo, size).then((url) => live && setLoaded({ key, url }), () => {});
    return () => {
      live = false;
    };
    // key covers date, photo and size
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library, key]);
  return key && loaded.key === key ? loaded.url : undefined;
}
