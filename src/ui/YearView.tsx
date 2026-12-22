import { sceneOf } from "../lib/settings.ts";
import { type Library, useImage } from "../library.ts";
import { sceneUrl } from "./Appearance.tsx";
import { FadeImage } from "./bits.tsx";
import { ENOUGH, PhotoRail } from "./PhotoRail.tsx";
import { type MonthPhoto, coverOf } from "./useRotation.ts";
import { dayCount, photoCount, t } from "../lib/lang.ts";
import { monthName } from "../lib/dates.ts";

function MonthTile({ library, year, month, onOpen }: { library: Library; year: number; month: number; onOpen: () => void }) {
  const index = library.month(year, month);
  const cover = coverOf(index);
  const url = useImage(library, cover?.date, cover?.photo, "thumb");
  const total = index?.days.reduce((n, d) => n + d.count, 0) ?? 0;
  return (
    <button className="month-tile" onClick={onOpen}>
      <FadeImage className="month-photo" url={cover ? url : index || library.missingYears.has(year) ? sceneUrl(sceneOf(month)) : undefined} />
      <span className="caption"><b>{monthName(month)}</b><span className="muted">{!index && !library.missingYears.has(year) ? t("Loading…", "Đang tải…") : total ? `${photoCount(total)}, ${dayCount(index!.days.length)}` : t("No photos yet", "Chưa có hình")}</span></span>
    </button>
  );
}

export function YearView({ library, year, photos, onOpen, onPhoto }: { library: Library; year: number; photos: MonthPhoto[]; onOpen: (month: number) => void; onPhoto: (photo: MonthPhoto) => void }) {
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  return <>
    {photos.length >= ENOUGH && <PhotoRail key={year} library={library} photos={photos} onPick={onPhoto} />}
    <div className="year-grid">{months.map((m) => <MonthTile key={`${year}-${m}`} library={library} year={year} month={m} onOpen={() => onOpen(m)} />)}</div>
  </>;
}
