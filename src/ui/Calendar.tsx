import { useEffect, useRef, useState } from "react";
import { addMonths, type DateKey, formatShort, monthGrid, monthOf, today as todayKey, yearOf } from "../lib/dates.ts";
import { exportYear } from "../lib/download.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { useSettings, useTheme } from "../lib/settings.ts";
import { type Library, useImage, useLibrary } from "../library.ts";
import { AddPhotos, type Incoming } from "./AddPhotos.tsx";
import { Appearance, sceneUrl } from "./Appearance.tsx";
import { FadeImage, Icon } from "./bits.tsx";
import { DayCell } from "./DayCell.tsx";
import { DayViewer, type Item } from "./DayViewer.tsx";
import { Header, type View } from "./Header.tsx";
import { Menu } from "./Menu.tsx";
import { MonthPane } from "./MonthPane.tsx";
import { MissingRepo, Problem } from "./Problem.tsx";
import { useFileDrop } from "./useFileDrop.ts";
import { useRotation } from "./useRotation.ts";
import { YearView } from "./YearView.tsx";

const WEEKDAYS = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "CN"];

function useToday(): DateKey {
  const [day, setDay] = useState(() => todayKey());
  useEffect(() => {
    const timer = setInterval(() => setDay(todayKey()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return day;
}

interface Props {
  library: Library;
  login: string;
  onForget: () => void;
}

export function Calendar({ library, login, onForget }: Props) {
  useLibrary(library);
  const today = useToday();
  const [settings, update] = useSettings();
  useTheme(settings.theme);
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

  const index = library.month(year, month);
  const day = selected ? library.day(selected.date) : undefined;
  useEffect(() => {
    library.loadMonth(year, month);
    if (selected) library.loadDay(selected.date);
  });

  // Look for changes from another computer when coming back to this window.
  useEffect(() => {
    let last = Date.now();
    const check = () => {
      if (document.hidden || Date.now() - last < 30_000) return;
      last = Date.now();
      void library.refresh(year);
    };
    const online = () => void library.refresh(year);
    addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    addEventListener("online", online);
    return () => {
      removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
      removeEventListener("online", online);
    };
  }, [library, year]);
  const [adding, setAdding] = useState<{ day: DateKey | ""; incoming: Incoming } | null>(null);
  const [fresh, setFresh] = useState<{ dates: DateKey[]; text: string }>({ dates: [], text: "" });
  const add = (day: DateKey | "", files: File[] = []) => setAdding((open) => ({ day: open ? open.day : day, incoming: { files } }));
  const dragging = useFileDrop(add, selected?.date ?? "");
  useEffect(() => {
    if (!fresh.text) return;
    const timer = setTimeout(() => setFresh({ dates: [], text: "" }), 7000);
    return () => clearTimeout(timer);
  }, [fresh]);
  const showSaved = (dates: DateKey[], count: number) => {
    const first = dates.toSorted()[0];
    setAdding(null);
    setView({ year: yearOf(first), month: monthOf(first), mode: "month" });
    setSelected((open) => (open && dates.length === 1 && open.date === first ? open : null));
    setFresh({ dates, text: `Đã thêm ${count} hình vào ${dates.toSorted().map(formatShort).join(", ")}` });
  };
  const missing = library.missingYears.has(year);

  const { wall, hero } = useRotation(index, settings.minutes);
  const wallThumb = useImage(library, wall?.date, wall?.photo, "thumb");
  const wallLarge = useImage(library, settings.wallpaper === "month" ? wall?.date : undefined, wall?.photo, "preview");
  // The built-in picture is only for a month known to have no photos, not for one that is still loading.
  const scenery = index || missing || library.problem ? sceneUrl(settings.fallback) : undefined;
  const wallpaper = settings.wallpaper === "own" ? (own === null ? sceneUrl(settings.fallback) : own)
    : settings.wallpaper !== "month" ? sceneUrl(settings.wallpaper)
    : wall ? (wallLarge ?? wallThumb)
    : index?.days.length ? undefined : scenery;

  // A photo first shows as a soft blur, then sharp; only drawn scenes may be stretched to any size.
  const look = settings.wallpaper === "own" && own ? "fit" : settings.wallpaper === "month" && wall ? (wallLarge ? "fit" : "soft") : "cover";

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
    if (dirty.current && !confirm("Bỏ phần bạn đang viết? Nội dung chưa được lưu.")) return false;
    dirty.current = false;
    return true;
  };
  const open = (next: typeof selected) => {
    if (mayLeave()) setSelected(next);
  };
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => dirty.current && e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, []);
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
      if (document.querySelector("dialog[open]:not(.viewer), :popover-open")) return;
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
    setExporting(`Đang chuẩn bị xuất năm ${year}…`);
    try {
      const files = await library.provider.listForExport(year);
      await exportYear(year, files, setExporting);
      setExporting("");
      setFresh({ dates: [], text: files.length ? `Đã xuất ${files.length} file của năm ${year}` : `Năm ${year} chưa có gì để xuất` });
    } catch (e) {
      setExporting("");
      library.report(e);
    }
  };

  const byDate = new Map(index?.days.map((d) => [d.date, d]));
  const grid = monthGrid(year, month);

  return (
    <div className={`app ${view.mode}`}>
      <FadeImage className="wallpaper" url={wallpaper} look={look} />
      <div className="veil" />
      <main>
        <Header view={view} isCurrent={view.mode === "month" && year === yearOf(today) && month === monthOf(today)} hasPhotos={(m) => !!library.month(year, m)?.days.length}
          onChange={go} onToday={goToday}>
          <Menu login={login} onForget={onForget}><button onClick={exportZip}>Xuất năm {year} ra ZIP</button></Menu>
          <Appearance settings={settings} update={update} monthPhoto={wallThumb} own={own ?? undefined} onOwn={chooseOwn} />
          <button className="button primary round" aria-label="Thêm hình" title="Thêm hình" onClick={() => add("")}><Icon name="plus" /></button>
        </Header>
        {library.problem && <Problem error={library.problem} onRetry={() => library.retry()} onForget={onForget} onDismiss={() => library.dismissProblem()} />}
        {missing && <MissingRepo year={year} onRetry={() => library.retry()} />}
        {view.mode === "year" ? <YearView library={library} year={year} onOpen={(m) => go({ year, month: m, mode: "month" })} onPhoto={(p) => { go({ year, month: monthOf(p.date), mode: "month" }); setSelected({ date: p.date, photoId: p.photo.id, wholeMonth: true }); }} /> : <>
          <div className="weekdays">{WEEKDAYS.map((d) => <div key={d}>{d}</div>)}</div>
          <div className="grid">
          {grid.map((date, i) => date
            ? <DayCell key={date} library={library} date={date} summary={byDate.get(date)} holidays={holidaysOn(date)} isToday={date === today} selected={selected?.date === date} fresh={fresh.dates.includes(date)} onOpen={(d) => (byDate.has(d) ? open({ date: d }) : add(d))} onAdd={add} />
            : <div key={i} />)}
        </div>
        </>}
      </main>
      <section className="pane" aria-label="Tổng hợp tháng">
        <MonthPane library={library} year={year} month={month} missing={missing} index={index} hero={hero} scenery={index?.days.length ? undefined : scenery} today={today} onOpen={(p: Item = inMonth[0]) => open({ date: p.date, photoId: p.photo.id, wholeMonth: true })} />
      </section>
      {selected && items.length > 0 && <DayViewer library={library} items={items} index={itemIndex} day={library.day(items[itemIndex].date)} onPick={pick} onAdd={() => add(items[itemIndex].date)} onClose={() => open(null)} onDirty={(d) => { dirty.current = d; }} />}
      {adding && <AddPhotos library={library} day={adding.day} incoming={adding.incoming} onClose={() => setAdding(null)} onSaved={showSaved} />}
      {dragging && !adding && <div className="toast">Thả vào một ô để thêm vào ngày đó. Thả ra ngoài ô để app tự xếp theo ngày chụp.</div>}
      <div className="toast" role="status">{exporting || fresh.text}</div>
    </div>
  );
}
