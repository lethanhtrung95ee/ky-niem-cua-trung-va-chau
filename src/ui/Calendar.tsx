import { useEffect, useRef, useState } from "react";
import { addMonths, type DateKey, formatShort, monthGrid, monthName, monthOf, yearOf } from "../lib/dates.ts";
import { exportYear } from "../lib/download.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { plansOn } from "../lib/plans.ts";
import { sceneOf, useSettings } from "../lib/settings.ts";
import { FIRST_YEAR, type Library, type PhotoAt, useImage, useLibrary } from "../library.ts";
import { AddPhotos, type Incoming } from "./AddPhotos.tsx";
import { Appearance, sceneUrl } from "./Appearance.tsx";
import { FadeImage, Icon } from "./bits.tsx";
import { DayCell } from "./DayCell.tsx";
import { DayViewer, type Item } from "./DayViewer.tsx";
import { Header, type View } from "./Header.tsx";
import { MonthPane } from "./MonthPane.tsx";
import { NewsBell } from "./NewsBell.tsx";
import { Pet } from "./Pet.tsx";
import { Poster, Quote } from "./Poster.tsx";
import { MissingRepo, Problem } from "./Problem.tsx";
import { ClockSwitch, DaySheet, usePlans, type Whose, WhoseFilter } from "./Plans.tsx";
import { SelectPhotos } from "./SelectPhotos.tsx";
import { useFileDrop } from "./useFileDrop.ts";
import { lookBack, type MonthPhoto, photosOf, useRotation } from "./useRotation.ts";
import { YearView } from "./YearView.tsx";
import { WorkoutPage } from "./WorkoutPage.tsx";
import { useWorkoutPage } from "./useWorkouts.ts";
import { useProfile } from "../lib/profile.ts";
import { hueOfImage } from "../lib/tone.ts";
import { APP_NAME, lang, photoCount, t } from "../lib/lang.ts";

const WEEKDAYS = lang === "vi" ? ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ Nhật"]
  : ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

interface Props {
  library: Library;
  onForget: () => void;
}

export function Calendar({ library, onForget }: Props) {
  useLibrary(library);
  const { plans: allPlans, today } = usePlans(library);
  const [settings, update] = useSettings();
  const [view, setView] = useState<View>(() => ({ year: yearOf(today), month: monthOf(today), mode: "month" }));
  const [selected, setSelected] = useState<{ date: DateKey; photoId?: string; wholeMonth?: boolean } | null>(null);
  const [own, setOwn] = useState<string | null>(); // undefined while loading, null when there is none
  useEffect(() => {
    library.personal.get("own-wallpaper").then((bytes) => setOwn(bytes ? URL.createObjectURL(new Blob([bytes])) : null));
  }, [library]);
  const chooseOwn = async (file: File) => {
    setOwn(URL.createObjectURL(file));
    update({ wallpaper: "own" });
    await library.personal.put("own-wallpaper", new Uint8Array(await file.arrayBuffer()));
  };
  const { year, month } = view;
  const mine = useProfile()?.id === "trung"; // the training is only his
  const [training, setTraining] = useWorkoutPage();

  const index = library.month(year, month);
  const missing = library.missingYears.has(year);
  const day = selected ? library.day(selected.date) : undefined;
  useEffect(() => {
    library.loadMonth(year, month);
    // Last year too: it tells which US time zone. Around New Year, a plan can be in the other year on the other clock.
    for (const y of new Set([year, month === 12 ? year + 1 : year, month === 1 ? year - 1 : year, yearOf(today), yearOf(today) - 1])) library.loadPlans(y);
    if (selected) library.loadDay(selected.date);
    if (missing || index?.days.length === 0) lookBack(library, year, month, (y, m) => library.loadMonth(y, m));
    if (index || missing) for (let m = 1; m <= 12; m++) library.loadMonth(year, m); // for the row of months; the one on show goes first
  });

  useEffect(() => void library.loadOurDays(yearOf(today)), [library, today]);
  useEffect(() => void library.loadAvatars(), [library]);
  useEffect(() => void library.checkNews(), [library]);
  // The day on show has been looked at.
  useEffect(() => {
    if (selected && library.day(selected.date) && !document.hidden) void library.markSeen([selected.date]);
  });
  useEffect(() => {
    document.title = library.news.length ? `(${library.news.length}) ${APP_NAME}` : APP_NAME;
  }, [library.news.length]);

  // Look for changes from another computer when coming back to this window.
  useEffect(() => {
    let last = Date.now();
    // News can be in this year or the last one while another year is on show.
    const look = (quiet: boolean) => {
      last = Date.now();
      void library.refresh(year, quiet);
      for (const y of [yearOf(today), yearOf(today) - 1]) if (y !== year && y >= FIRST_YEAR && !library.missingYears.has(y)) void library.refresh(y, true);
    };
    const check = () => {
      if (!document.hidden && Date.now() - last >= 30_000) look(false);
    };
    // And every two minutes while it stays open. Asking when nothing changed does not count against GitHub's limit.
    const timer = setInterval(() => !document.hidden && !library.missingYears.has(year) && look(true), 120_000);
    const online = () => void library.refresh(year);
    addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    addEventListener("online", online);
    return () => {
      clearInterval(timer);
      removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
      removeEventListener("online", online);
    };
  }, [library, year, today]);
  const [adding, setAdding] = useState<{ day: DateKey | ""; incoming: Incoming } | null>(null);
  const [whose, setWhose] = useState<Whose>("");
  const [sheet, setSheet] = useState<DateKey | null>(null); // a day without photos
  const [fresh, setFresh] = useState<{ dates: DateKey[]; text: string }>({ dates: [], text: "" });
  const add = (day: DateKey | "", files: File[] = []) => setAdding((open) => ({ day: open ? open.day : day, incoming: { files } }));
  const dragging = useFileDrop(add, selected?.date ?? sheet ?? "");
  useEffect(() => {
    if (!fresh.text) return;
    const timer = setTimeout(() => setFresh({ dates: [], text: "" }), 7000);
    return () => clearTimeout(timer);
  }, [fresh]);
  const showSaved = (dates: DateKey[], count: number) => {
    const first = dates.toSorted()[0];
    setAdding(null);
    setSheet(null);
    setView({ year: yearOf(first), month: monthOf(first), mode: "month" });
    setSelected((open) => (open && dates.length === 1 && open.date === first ? open : null));
    setFresh({ dates, text: `${t("Added", "Đã thêm")} ${photoCount(count)} ${t("to", "vào")} ${[...new Set(dates)].toSorted().map(formatShort).join(", ")}` });
  };

  const showMoved = (date: DateKey, photoId: string, count: number) => {
    setView({ year: yearOf(date), month: monthOf(date), mode: "month" });
    setSelected({ date, photoId });
    setFresh({ dates: [date], text: `${t("Moved", "Đã chuyển")} ${photoCount(count)} ${t("to", "sang")} ${formatShort(date)}` });
  };

  const [choosing, setChoosing] = useState<{ first?: PhotoAt } | null>(null);
  const remove = (photos: PhotoAt[]) => {
    setChoosing(null);
    library.removePhotos(photos).then(() => setFresh({ dates: [], text: `${t("Deleted", "Đã xóa")} ${photoCount(photos.length)}` }), () => {}); // the library reports a failure
  };

  // A month without photos shows those of the latest month that has some.
  const empty = missing || index?.days.length === 0, past = empty ? lookBack(library, year, month) : undefined, back = past === "loading" ? undefined : past;
  const { wall, hero } = useRotation(empty ? back?.index : index, settings.minutes);
  const wallThumb = useImage(library, wall?.date, wall?.photo, "thumb");
  const wallLarge = useImage(library, settings.wallpaper === "month" ? wall?.date : undefined, wall?.photo, "preview");
  // The built-in picture is only for when there is no photo at all, not for while they are still loading.
  const scenery = (empty && !past) || library.problem ? sceneUrl(sceneOf(month)) : undefined;
  const wallpaper = settings.wallpaper === "own" ? (own === null ? sceneUrl(sceneOf(month)) : own)
    : settings.wallpaper !== "month" ? sceneUrl(settings.wallpaper)
    : wall ? (wallLarge ?? wallThumb)
    : scenery;

  // A photo first shows as a soft blur, then sharp.
  const look = settings.wallpaper === "month" && wall && !wallLarge ? "soft" : "cover";
  // The colour of the page comes from the picture.
  const tint = settings.wallpaper === "month" && wall ? wallThumb : wallpaper;
  useEffect(() => {
    let live = true;
    if (tint) hueOfImage(tint).then((hue) => live && hue !== undefined && document.documentElement.style.setProperty("--hue", `${hue}`), () => {});
    return () => {
      live = false;
    };
  }, [tint]);

  // What the viewer goes through: one day, or the month from its first photo to its last.
  const inMonth: Item[] = index?.days.flatMap((d) => d.photos.map((photo) => ({ date: d.date, photo }))) ?? [];
  const items: Item[] = !selected ? [] : selected.wholeMonth ? inMonth
    : day === undefined ? inMonth.filter((i) => i.date === selected.date) : (day?.photos ?? []).map((photo) => ({ date: selected.date, photo }));
  const found = selected && !selected.photoId ? 0 : items.findIndex((i) => i.photo.id === selected?.photoId && i.date === selected.date);
  const lastFound = useRef(0);
  if (found >= 0) lastFound.current = found;
  const itemIndex = Math.max(0, Math.min(lastFound.current, items.length - 1));
  const loaded = selected?.wholeMonth ? !!index : day !== undefined;
  useEffect(() => {
    if (!selected || !loaded || (found >= 0 && items.length)) return;
    // The photo on show was deleted: go on with the one that took its place, or close.
    const next = items[itemIndex];
    setSelected(next ? { ...selected, date: next.date, photoId: next.photo.id } : null);
  });
  // Text typed in the day pane but not saved yet
  const dirty = useRef(false);
  const mayLeave = () => {
    if (dirty.current && !confirm(t("Discard what you wrote? It is not saved yet.", "Bỏ phần bạn đang viết? Nội dung chưa được lưu."))) return false;
    dirty.current = false;
    return true;
  };
  const open = (next: typeof selected) => {
    if (mayLeave()) setSelected(next);
  };
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => (dirty.current || library.deletingCount > 0 || library.savingPlans) && e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [library]);
  const pick = (i: number) => {
    if (!selected || !items[i]) return;
    const next = { ...selected, date: items[i].date, photoId: items[i].photo.id };
    if (next.date === selected.date) setSelected(next); // what is being written is about the day, so it stays
    else open(next);
  };
  const go = (next: View) => {
    if (!mayLeave()) return;
    setSelected(null);
    setView(next);
  };
  const goToday = () => go({ year: yearOf(today), month: monthOf(today), mode: "month" });

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.("input, textarea")) return;
      if (training || document.querySelector("dialog[open]:not(.viewer), :popover-open")) return;
      const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (step) {
        e.preventDefault();
        if (selected) pick(itemIndex + step);
        else if (view.mode === "year") go({ ...view, year: year + step });
        else {
          const [y, m] = addMonths(year, month, step);
          go({ ...view, year: y, month: m });
        }
      } else if (selected) return; // the viewer closes itself on Escape
      else if (e.key.toLowerCase() === "t") goToday();
    };
    addEventListener("keydown", keys);
    return () => removeEventListener("keydown", keys);
  });

  const [exporting, setExporting] = useState("");
  const exportZip = async () => {
    if (exporting) return;
    setExporting(`${t("Preparing", "Đang chuẩn bị xuất năm")} ${year}…`);
    try {
      const files = await library.provider.listForExport(year);
      await exportYear(year, files, setExporting);
      setExporting("");
      setFresh({ dates: [], text: files.length ? t(`Exported ${files.length} files of ${year}`, `Đã xuất ${files.length} file của năm ${year}`) : t(`Nothing to export in ${year}`, `Năm ${year} chưa có gì để xuất`) });
    } catch (e) {
      setExporting("");
      library.report(e);
    }
  };

  // All at once, so that the row of photos does not jump while the months load.
  const indexes = Array.from({ length: 12 }, (_, i) => library.month(year, i + 1));
  const yearPhotos = indexes.every((i) => i) ? indexes.flatMap(photosOf) : [];
  const openPhoto = (p: MonthPhoto) => {
    if (!mayLeave()) return;
    setView({ year: yearOf(p.date), month: monthOf(p.date), mode: "month" });
    setSelected({ date: p.date, photoId: p.photo.id, wholeMonth: true });
  };

  const openNews = (date: DateKey, photoId?: string) => {
    if (!mayLeave()) return;
    setView({ year: yearOf(date), month: monthOf(date), mode: "month" });
    setSelected({ date, photoId });
  };

  const byDate = new Map(index?.days.map((d) => [d.date, d]));
  const grid = monthGrid(year, month);
  const plans = allPlans.filter((p) => !whose || p.person === whose);
  const openDay = (d: DateKey) => {
    if (byDate.has(d)) open({ date: d });
    else if (d < today && !plansOn(allPlans, d).length) add(d); // nothing left to plan there
    else setSheet(d);
  };

  if (training && mine) return <><FadeImage className="ambient" url={tint} look="soft" /><WorkoutPage library={library} view={training} onView={setTraining} /></>;
  return (
    <div className={`app ${view.mode}`}>
      <FadeImage className="ambient" url={tint} look="soft" />
      <Poster library={library} url={wallpaper} look={look} today={today} photo={settings.wallpaper === "month" ? wall : undefined} onOpen={openPhoto} />
      <main>
        <Header view={view} isCurrent={view.mode === "month" && year === yearOf(today) && month === monthOf(today)} library={library}
          onChange={go} onToday={goToday} choices={<><WhoseFilter library={library} whose={whose} onChange={setWhose} /><ClockSwitch /></>}>
          {mine && <button className="button workout-button" aria-label="Workout" onClick={() => mayLeave() && setTraining("workout")}><Icon name="dumbbell" /><span>Workout</span></button>}
          <NewsBell library={library} onOpen={openNews} />
          <Appearance library={library} settings={settings} update={update} monthPhoto={wall ? wallThumb : scenery} own={own ?? undefined} onOwn={chooseOwn} year={year} onExport={exportZip} onForget={onForget} />
          <button className="button add-button" onClick={() => add("")}><Icon name="plus" />{t("Add photos", "Thêm hình")}</button>
        </Header>
        {library.problem && <Problem error={library.problem} onRetry={() => library.retry()} onForget={onForget} onDismiss={() => library.dismissProblem()} />}
        {missing && <MissingRepo year={year} onRetry={() => library.retry()} />}
        {view.mode === "year" ? <YearView library={library} year={year} onOpen={(m) => go({ year, month: m, mode: "month" })} photos={yearPhotos} onPhoto={openPhoto} /> : <>
          <div className="weekdays">{WEEKDAYS.map((d) => <div key={d}>{lang === "vi" ? d : <>{d.slice(0, 3)}<span>{d.slice(3)}</span></>}</div>)}</div>
          <div className="grid">
          {grid.map((date, i) => date
            ? <DayCell key={date} library={library} date={date} summary={byDate.get(date)} holidays={holidaysOn(date)} plans={plans.filter((p) => p.date === date)} isToday={date === today} selected={selected?.date === date} fresh={fresh.dates.includes(date)} news={library.news.some((n) => n.date === date)} onOpen={openDay} onAdd={add} />
            : <div key={i} />)}
        </div>
        </>}
      </main>
      <section className="pane" aria-label={t("This month", "Tổng hợp tháng")}>
        <MonthPane library={library} year={year} month={month} missing={missing} index={index} hero={hero} back={back} onBack={openPhoto} today={today} plans={plans} onDay={openDay} onOpen={(p: Item = inMonth[0]) => open({ date: p.date, photoId: p.photo.id, wholeMonth: true })} onSelect={() => setChoosing({})} />
        <Quote today={today} />
      </section>
      {selected && items.length > 0 && <DayViewer library={library} items={items} index={itemIndex} day={library.day(items[itemIndex].date)} onPick={pick} onAdd={() => add(items[itemIndex].date)} onClose={() => open(null)} onDirty={(d) => { dirty.current = d; }} mayLeave={mayLeave} onMoved={showMoved} onDelete={remove} onSelect={(first) => setChoosing({ first })} />}
      {sheet && <DaySheet key={sheet} library={library} date={sheet} onAddPhotos={() => { setSheet(null); add(sheet); }} onClose={() => setSheet(null)} />}
      {choosing && index && index.days.length > 0 && <SelectPhotos library={library} index={index} title={t(`Photos of ${monthName(month)}`, `Hình tháng ${month}`)} first={choosing.first} onDelete={remove} onClose={() => setChoosing(null)} />}
      {adding && <AddPhotos library={library} day={adding.day} incoming={adding.incoming} onClose={() => setAdding(null)} onSaved={showSaved} />}
      {settings.pet && <Pet key={settings.pet} library={library} id={settings.pet} />}
      {dragging && !adding && <div className="toast">{t("Drop on a day to add to it. Drop anywhere else to sort the photos by the date they were taken.", "Thả vào một ô để thêm vào ngày đó. Thả ra ngoài ô để app tự xếp theo ngày chụp.")}</div>}
      <div className="toast" role="status">{exporting || (library.deletingCount > 0 ? `${t("Deleting", "Đang xóa")} ${photoCount(library.deletingCount)}…` : fresh.text)}</div>
    </div>
  );
}
