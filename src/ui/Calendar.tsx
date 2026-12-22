import { useEffect, useState } from "react";
import { type DateKey, monthGrid, monthOf, today as todayKey, yearOf } from "../lib/dates.ts";
import { holidaysOn } from "../lib/holidays.ts";
import { useSettings, useTheme } from "../lib/settings.ts";
import { type Library, useImage, useLibrary } from "../library.ts";
import { Appearance, sceneUrl } from "./Appearance.tsx";
import { FadeImage } from "./bits.tsx";
import { DayCell } from "./DayCell.tsx";
import { DayPane } from "./DayPane.tsx";
import { Header, type View } from "./Header.tsx";
import { Lightbox } from "./Lightbox.tsx";
import { MonthPane } from "./MonthPane.tsx";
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

export function Calendar({ library }: { library: Library }) {
  useLibrary(library);
  const today = useToday();
  const [settings, update] = useSettings();
  useTheme(settings.theme);
  const [view, setView] = useState<View>(() => ({ year: yearOf(today), month: monthOf(today), mode: "month" }));
  const [selected, setSelected] = useState<{ date: DateKey; photoId?: string } | null>(null);
  const [zoom, setZoom] = useState(false);
  const [own, setOwn] = useState<string>();
  const { year, month } = view;

  const index = library.month(year, month);
  const day = selected ? library.day(selected.date) : undefined;
  useEffect(() => {
    library.loadMonth(year, month);
    if (selected) library.loadDay(selected.date);
  });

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
          <Appearance settings={settings} update={update} monthPhoto={wallThumb} own={own} onOwn={(f) => { setOwn(URL.createObjectURL(f)); update({ wallpaper: "own" }); }} />
        </Header>
        <div className="weekdays">{WEEKDAYS.map((d) => <div key={d}>{d}</div>)}</div>
        <div className="grid">
          {grid.map((date, i) => date
            ? <DayCell key={date} library={library} date={date} summary={byDate.get(date)} holidays={holidaysOn(date)} isToday={date === today} selected={selected?.date === date} fresh={false} onOpen={(d) => setSelected({ date: d })} />
            : <div key={i} className={i > 34 && !sixWeeks ? "spare" : ""} />)}
        </div>
      </main>
      <section className="pane" aria-label="Chi tiết">
        {selected
          ? <DayPane key={selected.date} library={library} date={selected.date} day={day} index={photoIndex} onPick={pick} onZoom={() => setZoom(true)} onClose={() => setSelected(null)} />
          : <MonthPane library={library} month={month} index={index} hero={hero} today={today} onOpen={(date, photoId) => setSelected({ date, photoId })} />}
      </section>
      {zoom && selected && photos[photoIndex] && <Lightbox library={library} date={selected.date} title={day?.title ?? ""} photos={photos} index={photoIndex} onMove={(n) => pick(photoIndex + n)} onClose={() => setZoom(false)} />}
    </div>
  );
}
