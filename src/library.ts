import { useEffect, useState, useSyncExternalStore } from "react";
import { type DateKey, monthOf, yearOf } from "./lib/dates.ts";
import { setOurDays } from "./lib/holidays.ts";
import { planMove } from "./lib/move.ts";
import { type Plan, sortPlans } from "./lib/plans.ts";
import { type Cache, memoryCache } from "./storage/cache.ts";
import { type News, newsOf, type SeenDays, seenOf, signed, withMine } from "./lib/news.ts";
import { currentProfile, PEOPLE } from "./lib/profile.ts";
import { type AppError, toAppError } from "./storage/errors.ts";
import { avatarPath, type Day, type DayEdit, dayFolder, type MonthIndex, type NewFile, type PhotoLocation, type PhotoRef, type PhotoSize, type SaveProgress, type StorageProvider } from "./storage/types.ts";

const monthId = (y: number, m: number) => `${y}-${m}`;

const samePlace = (a: PhotoLocation) => (b: PhotoLocation) => a.placeName === b.placeName;

export const FIRST_YEAR = 2026; // the calendar has no repository before it

export interface PhotoAt { date: DateKey; id: string }
const keyOf = ({ date, id }: PhotoAt) => `${date}/${id}`;

/** Holds what has been loaded so far and tells React when it changes. The UI talks only to this. */
export class Library {
  readonly provider: StorageProvider;
  problem: AppError | null = null;
  readonly authors = new Set<string>();
  /** Addresses of the pictures of the two of us, by id. */
  readonly avatars = new Map<string, string>();
  /** Addresses of the pictures of the walking cats, by id. Empty until one is asked for. */
  readonly pets = new Map<string, string>();
  private wantedPets = new Set<string>();
  /** Years whose repository does not exist or cannot be reached with this token. */
  readonly missingYears = new Set<number>();
  /** Where personal things that do not belong in a repository are kept, such as the chosen wallpaper. */
  readonly personal: Cache;
  /** Places used lately, the latest first, to pick again with one click. Kept encrypted, in this browser only. */
  places: PhotoLocation[] = [];
  private readPlaces?: Promise<void>;
  /** Photos that are already off the screen while GitHub is still deleting them. */
  private leaving = new Set<string>();
  private toDelete: PhotoAt[] = [];
  private deleting?: Promise<void>;
  private lastWrite: Promise<unknown> = Promise.resolve();
  private failed = new Set<string>();
  private months = new Map<string, MonthIndex>();
  private days = new Map<DateKey, Day | null>();
  private plans = new Map<number, Plan[]>();
  /** Changes to plans that already show while GitHub is still saving them. */
  private planChanges: { year: number; change: (plans: Plan[]) => Plan[] }[] = [];
  private pending = new Map<string, Promise<unknown>>();
  private urls = new Map<string, Promise<string>>();
  /** What came in since it was last looked at in this browser, the latest day first. */
  news: News[] = [];
  private seen?: SeenDays;
  private newsWork: Promise<unknown> = Promise.resolve();
  private listeners = new Set<() => void>();
  version = 0;

  constructor(provider: StorageProvider, personal: Cache = memoryCache()) {
    this.provider = provider;
    this.personal = personal;
    provider.onWarning = (e) => this.report(e);
    provider.onChange = (year) => {
      void this.reload(year);
      void this.loadOurDays(new Date().getFullYear());
      if (year === FIRST_YEAR) void this.loadAvatars();
    };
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
    if (!this.months.has(id)) this.load(`m${id}`, y, () => this.provider.getMonth(y, m), (v) => this.setMonth(id, v));
  }
  loadDay(date: DateKey) {
    if (!this.days.has(date)) this.load(`d${date}`, yearOf(date), () => this.provider.getDay(date), (v) => this.setDay(date, v));
  }
  private setMonth(id: string, index: MonthIndex) {
    const days = !this.leaving.size ? index.days : index.days.map((d) => {
      const photos = d.photos.filter((p) => !this.leaving.has(keyOf({ date: d.date, id: p.id })));
      return photos.length === d.photos.length ? d : { ...d, photos, count: photos.length };
    }).filter((d) => d.count);
    this.months.set(id, { ...index, days });
  }
  private setDay(date: DateKey, loaded: Day | null) {
    const photos = loaded?.photos.filter((p) => !this.leaving.has(keyOf({ date, id: p.id })));
    const day = photos?.length ? { ...loaded!, photos } : null;
    this.days.set(date, day);
    day?.comments.forEach((c) => this.authors.add(c.author));
    day?.photos.forEach((p) => p.location?.placeName && !this.places.some(samePlace(p.location)) && this.places.push(p.location));
  }

  loadPlans(year: number) {
    if (year >= FIRST_YEAR && !this.plans.has(year)) this.load(`p${year}`, year, () => this.provider.getPlans(year), (v) => void this.plans.set(year, v));
  }
  /** The plans of every year read so far, in order. */
  allPlans(): Plan[] {
    return sortPlans([...this.plans].flatMap(([year, plans]) => this.planChanges.filter((c) => c.year === year).reduce((list, c) => c.change(list), plans)));
  }
  get savingPlans() {
    return this.planChanges.length > 0;
  }
  /** Saves a change to the plans of a year. With `atOnce` it shows right away, and is taken back if saving fails. */
  async changePlans(year: number, message: string, change: (plans: Plan[]) => Plan[], atOnce = false) {
    const shown = { year, change };
    if (atOnce) {
      this.planChanges.push(shown);
      this.changed();
    }
    try {
      await this.write(async () => {
        const base = await this.provider.getPlans(year);
        await this.provider.save(year, [], [], message, undefined, { base, mine: change(base) });
        this.plans.set(year, await this.provider.getPlans(year));
      });
    } finally {
      this.planChanges = this.planChanges.filter((c) => c !== shown);
      this.changed();
    }
  }

  /** Reads the yearly days of the two of us from the newest year that lists them. */
  async loadOurDays(thisYear: number) {
    for (let year = thisYear; year >= FIRST_YEAR; year--) {
      const days = await this.provider.getOurDays(year).catch(() => null); // a year without a repository, or offline
      if (!days) continue;
      setOurDays(days);
      return this.changed();
    }
  }

  /** The pictures are kept in the first year's repository only, so that a new one really replaces the old one. */
  async loadAvatars() {
    await Promise.all(PEOPLE.map(async ({ id }) => {
      const blob = await this.provider.getAvatar(FIRST_YEAR, id).catch(() => null); // offline: the letter will do
      if (blob) this.showAvatar(id, blob);
    }));
  }
  async loadPet(id: string) {
    this.wantedPets.add(id);
    if (!id || this.pets.has(id)) return;
    const blob = await this.provider.getPet(FIRST_YEAR, id).catch(() => null); // only for fun: no message without it
    if (!blob || this.pets.has(id)) return;
    this.pets.set(id, URL.createObjectURL(blob));
    this.changed();
  }
  private showAvatar(id: string, blob: Blob) {
    const old = this.avatars.get(id);
    this.avatars.set(id, URL.createObjectURL(blob));
    if (old) URL.revokeObjectURL(old);
    this.changed();
  }
  async saveAvatar(id: string, blob: Blob) {
    await this.save(FIRST_YEAR, [], [{ path: avatarPath(id), blob, photoId: id }], "Change profile picture");
    this.showAvatar(id, blob);
  }

  /**
   * Compares every day with what this browser has shown before. The very first time there is nothing to
   * compare with, so everything that is there counts as seen. A day is only read when it changed.
   */
  checkNews(): Promise<void> {
    return this.onNews(async () => {
      const first = !this.seen && !(await this.readSeen()), seen = this.seen ?? {};
      const last = new Date(Date.now() + 864e5).getFullYear(); // in Vietnam the year begins earlier
      const versions = new Map<DateKey, string>(), closed = new Set<number>();
      for (let year = FIRST_YEAR; year <= last; year++) {
        try {
          for (const [date, version] of await this.provider.getDayVersions(year)) versions.set(date, version);
        } catch (e) {
          if (toAppError(e).kind !== "missing-repo") return; // offline: later
          closed.add(year);
        }
      }
      const known = new Set(Object.values(seen).flatMap((s) => s.photos)), me = currentProfile()?.id, news: News[] = [], next: SeenDays = {};
      for (const date in seen) if (closed.has(yearOf(date))) next[date] = seen[date];
      const todo = [...versions];
      const worker = async () => {
        for (let item = todo.pop(); item; item = todo.pop()) {
          const [date, version] = item, old = seen[date];
          if (old?.version === version) {
            next[date] = old;
            continue;
          }
          const day = await this.provider.getDay(date), found = day && !first ? newsOf(day, old, me, known) : null;
          if (found) news.push(found);
          if (found && old) next[date] = old;
          else if (!found && day) next[date] = seenOf(day, version);
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      this.news = news.sort((a, b) => b.date.localeCompare(a.date));
      await this.keepSeen(next);
      this.changed();
    });
  }
  /** One after the other: each step starts from what the one before it has kept. */
  private onNews(work: () => Promise<void>): Promise<void> {
    const run = this.newsWork.then(work);
    this.newsWork = run.catch(() => {}); // only a help: a failure must not get in the way
    return run.catch(() => {});
  }
  private async readSeen(): Promise<SeenDays | undefined> {
    const bytes = await this.personal.get("seen");
    return (this.seen = bytes ? JSON.parse(new TextDecoder().decode(bytes)) : undefined);
  }
  private keepSeen(seen: SeenDays) {
    this.seen = seen;
    return this.personal.put("seen", new TextEncoder().encode(JSON.stringify(seen)));
  }
  /** These days have been looked at; without any, all of them. */
  markSeen(dates: DateKey[] = this.news.map((n) => n.date)): Promise<void> {
    const gone = this.news.filter((n) => dates.includes(n.date));
    if (!gone.length) return Promise.resolve();
    this.news = this.news.filter((n) => !gone.includes(n));
    this.changed();
    return this.onNews(async () => {
      const seen = { ...(this.seen ?? {}) };
      for (const { date } of gone) {
        const day = await this.provider.getDay(date);
        if (day) seen[date] = seenOf(day);
      }
      await this.keepSeen(seen);
      this.news = this.news.filter((n) => !gone.some((g) => g.date === n.date)); // a check may have run in between
      this.changed();
    });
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

  /** Writes one after the other, so that they do not get in each other's way. */
  private write<T>(work: () => Promise<T>): Promise<T> {
    const run = this.lastWrite.then(work);
    this.lastWrite = run.catch(() => {});
    return run;
  }
  save(year: number, edits: DayEdit[], files: NewFile[], message: string, progress?: SaveProgress): Promise<Day[]> {
    return this.write(() => this.saveNow(year, edits, files, message, progress));
  }

  get deletingCount() {
    return this.leaving.size;
  }
  /**
   * Takes photos off the screen at once and deletes them in the background. Whatever is asked for while an
   * earlier save is still running goes together in one commit. If it fails the photos come back.
   */
  removePhotos(photos: PhotoAt[]): Promise<void> {
    for (const p of photos) this.leaving.add(keyOf(p));
    this.toDelete.push(...photos);
    for (const [id, index] of this.months) this.setMonth(id, index);
    for (const date of new Set(photos.map((p) => p.date))) if (this.days.has(date)) this.setDay(date, this.days.get(date)!);
    this.changed();
    this.deleting ??= this.write(async () => {
      const batch = this.toDelete;
      this.toDelete = [];
      this.deleting = undefined;
      const dates = [...new Set(batch.map((p) => p.date))], done = () => batch.forEach((p) => this.leaving.delete(keyOf(p)));
      try {
        for (const [year, list] of Map.groupBy(dates, yearOf)) {
          const edits = await Promise.all(list.map(async (date): Promise<DayEdit | null> => {
            const base = await this.provider.getDay(date), gone = new Set(batch.filter((p) => p.date === date).map((p) => p.id));
            return base && { base, mine: { ...base, photos: base.photos.filter((p) => !gone.has(p.id)) } };
          }));
          await this.saveNow(year, edits.filter((e) => e !== null), [], batch.length > 1 ? `Delete ${batch.length} photos` : "Delete photo");
        }
        done();
        this.changed();
      } catch (e) {
        done();
        for (const date of dates) {
          const y = yearOf(date), m = monthOf(date);
          await Promise.all([this.provider.getDay(date).then((d) => this.setDay(date, d)), this.provider.getMonth(y, m).then((i) => this.setMonth(monthId(y, m), i))]).catch(() => {});
        }
        this.report(e);
        throw e;
      }
    });
    return this.deleting;
  }

  private async saveNow(year: number, edits: DayEdit[], files: NewFile[], message: string, progress?: SaveProgress): Promise<Day[]> {
    const me = currentProfile()?.id, mine = edits.map((e) => signed(e, me));
    const saved = await this.provider.save(year, mine, files, message, progress);
    for (const day of saved) {
      this.setDay(day.date, day.photos.length ? day : null);
      const y = yearOf(day.date), m = monthOf(day.date);
      this.setMonth(monthId(y, m), await this.provider.getMonth(y, m));
    }
    this.problem = null;
    this.changed();
    void this.onNews(async () => {
      if (!this.seen && !(await this.readSeen())) return;
      const seen = { ...this.seen };
      for (const e of mine) seen[e.mine.date] = withMine(seen[e.mine.date], e);
      await this.keepSeen(seen);
    }).then(() => this.checkNews());
    return saved;
  }

  /** Moves photos of a day to another day, as one commit when both are in the same year. */
  async movePhotos(from: DateKey, ids: string[], to: DateKey) {
    const source = this.days.get(from)!, { leave, arrive } = planMove(source, ids, await this.provider.getDay(to), to);
    const message = ids.length > 1 ? "Move photos to another day" : "Move photo to another day";
    if (yearOf(from) === yearOf(to)) return void await this.save(yearOf(from), [arrive, leave], [], message);
    // Another year is another repository. The photos are only taken away here once they are safe there.
    const files: NewFile[] = [];
    for (const p of source.photos.filter((x) => ids.includes(x.id))) for (const size of ["original", "thumb", "preview"] as const) {
      const file = p[size];
      if (file) files.push({ path: `${dayFolder(to)}/${file}`, blob: await this.provider.getImage(from, p, size), photoId: p.id });
    }
    await this.save(yearOf(to), [arrive], files, message);
    await this.save(yearOf(from), [leave], [], message);
  }

  retry() {
    this.failed.clear();
    this.missingYears.clear();
    this.problem = null;
    this.changed();
  }

  async refresh(year: number, quiet = false) {
    try {
      if (await this.provider.refresh(year)) await Promise.all([this.reload(year), this.loadOurDays(new Date().getFullYear()), year === FIRST_YEAR && this.loadAvatars()]);
      if (this.problem?.kind === "network") this.dismissProblem();
    } catch (e) {
      if (!quiet) this.report(e);
    }
  }
  /** Reads again what was loaded for a year. The old version stays on screen until the new one is here. */
  private async reload(year: number) {
    const months = [...this.months.keys()].filter((id) => id.startsWith(`${year}-`));
    const days = [...this.days.keys()].filter((date) => yearOf(date) === year);
    this.failed.clear();
    this.missingYears.delete(year);
    try {
      const [newMonths, newDays, newPlans] = await Promise.all([
        Promise.all(months.map((id) => this.provider.getMonth(year, Number(id.split("-")[1])))),
        Promise.all(days.map((date) => this.provider.getDay(date))),
        this.plans.has(year) ? this.provider.getPlans(year) : null,
      ]);
      if (newPlans) this.plans.set(year, newPlans);
      months.forEach((id, i) => this.setMonth(id, newMonths[i]));
      days.forEach((date, i) => this.setDay(date, newDays[i]));
      this.changed();
      void this.checkNews();
      if (year === FIRST_YEAR) this.wantedPets.forEach((id) => void this.loadPet(id));
    } catch (e) {
      if (toAppError(e).kind !== "missing-repo") return this.report(e);
      this.missingYears.add(year);
      months.forEach((id) => this.months.delete(id));
      days.forEach((date) => this.days.delete(date));
      this.plans.delete(year);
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
