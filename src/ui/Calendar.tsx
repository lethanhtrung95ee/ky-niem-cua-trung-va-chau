import { useEffect, useState } from "react";
import { type DateKey, formatShort, monthGrid, monthOf, today as todayKey, yearOf } from "../lib/dates.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { useSettings, useTheme } from "../lib/settings.ts";
import { type Library, useImage, useLibrary } from "../library.ts";
import { AddPhotos, type Incoming } from "./AddPhotos.tsx";
import { Appearance, sceneUrl } from "./Appearance.tsx";
import { FadeImage } from "./bits.tsx";
import { DayCell } from "./DayCell.tsx";
import { DayPane } from "./DayPane.tsx";
import { Header, type View } from "./Header.tsx";
import { Lightbox } from "./Lightbox.tsx";
import { Menu } from "./Menu.tsx";
import { MonthPane } from "./MonthPane.tsx";
import { MissingRepo, Problem } from "./Problem.tsx";
import { useFileDrop } from "./useFileDrop.ts";
import { useRotation } from "./useRotation.ts";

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
  login?: string;
  onLock?: () => void;
  onForget?: () => void;
  onLogin?: () => void;
}

export function Calendar({ library, login, onLock, onForget, onLogin }: Props) {
  useLibrary(library);
  const today = useToday();
  const [settings, update] = useSettings();
  useTheme(settings.theme);
  const [view, setView] = useState<View>(() => ({ year: yearOf(today), month: monthOf(today), mode: "month" }));
  const [selected, setSelected] = useState<{ date: DateKey; photoId?: string } | null>(null);
  const [zoom, setZoom] = useState(false);
  const [own, setOwn] = useState<string>();
  useEffect(() => {
    library.personal.get("own-wallpaper").then((bytes) => bytes && setOwn(URL.createObjectURL(new Blob([bytes]))));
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
    setSelected(dates.length === 1 ? { date: first } : null);
    setFresh({ dates, text: `Đã thêm ${count} hình vào ${dates.toSorted().map(formatShort).join(", ")}` });
  };
  const missing = library.missingYears.has(year);

  const { wall, hero } = useRotation(index, settings.minutes);
  const wallThumb = useImage(library, wall?.date, wall?.photo, "thumb");
  const wallLarge = useImage(library, settings.wallpaper === "month" ? wall?.date : undefined, wall?.photo, "preview");
  const wallpaper = settings.wallpaper === "own" && own ? own
    : settings.wallpaper === "month" ? (wall ? (wallLarge ?? wallThumb) : sceneUrl(settings.fallback))
    : sceneUrl(settings.wallpaper);

  const photos = day?.photos ?? [];
  const photoIndex = Math.max(0, photos.findIndex((p) => p.id === selected?.photoId));
  const pick = (i: number) => selected && photos.length && setSelected({ ...selected, photoId: photos[(i + photos.length) % photos.length].id });
  const go = (next: View) => {
    setSelected(null);
    setView(next);
  };
  const byDate = new Map(index?.days.map((d) => [d.date, d]));
  const grid = monthGrid(year, month);
  const sixWeeks = grid[35] !== null;

  return (
    <div className={`app ${view.mode} ${selected ? "day-open" : ""}`}>
      <FadeImage className="wallpaper" url={wallpaper} />
      <div className="veil" />
      <main>
        <Header view={view} isCurrent={view.mode === "month" && year === yearOf(today) && month === monthOf(today)} hasPhotos={(m) => !!library.month(year, m)?.days.length}
          onChange={go} onToday={() => go({ year: yearOf(today), month: monthOf(today), mode: "month" })}>
          <Appearance settings={settings} update={update} monthPhoto={wallThumb} own={own} onOwn={chooseOwn} />
          <Menu login={login} onLock={onLock} onForget={onForget} onLogin={onLogin} />
          <button className="button primary" onClick={() => add("")}>Thêm hình</button>
        </Header>
        {library.problem && <Problem error={library.problem} onRetry={() => library.retry()} onForget={onForget} onDismiss={() => library.dismissProblem()} />}
        {missing && <MissingRepo year={year} onRetry={() => library.retry()} />}
        <div className="weekdays">{WEEKDAYS.map((d) => <div key={d}>{d}</div>)}</div>
        <div className="grid">
          {grid.map((date, i) => date
            ? <DayCell key={date} library={library} date={date} summary={byDate.get(date)} holidays={holidaysOn(date)} isToday={date === today} selected={selected?.date === date} fresh={fresh.dates.includes(date)} onOpen={(d) => setSelected({ date: d })} onAdd={add} />
            : <div key={i} className={i > 34 && !sixWeeks ? "spare" : ""} />)}
        </div>
      </main>
      <section className="pane" aria-label="Chi tiết">
        {selected
          ? <DayPane key={selected.date} library={library} date={selected.date} day={day} index={photoIndex} onPick={pick} onAdd={() => add(selected.date)} onZoom={() => setZoom(true)} onClose={() => setSelected(null)} />
          : <MonthPane library={library} month={month} missing={missing} index={index} hero={hero} today={today} onOpen={(date, photoId) => setSelected({ date, photoId })} />}
      </section>
      {adding && <AddPhotos library={library} day={adding.day} incoming={adding.incoming} onClose={() => setAdding(null)} onSaved={showSaved} />}
      {dragging && !adding && <div className="toast">Thả vào một ô để thêm vào ngày đó. Thả ra ngoài ô để app tự xếp theo ngày chụp.</div>}
      <div className="toast" role="status">{fresh.text}</div>
      {zoom && selected && photos[photoIndex] && <Lightbox library={library} date={selected.date} title={day?.title ?? ""} photos={photos} index={photoIndex} onMove={(n) => pick(photoIndex + n)} onClose={() => setZoom(false)} />}
    </div>
  );
}
