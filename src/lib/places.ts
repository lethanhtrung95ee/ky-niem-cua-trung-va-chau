import type { PhotoLocation } from "../storage/types.ts";
import { lang, t } from "./lang.ts";

// Lists that come with the app, so looking up a place never sends anything to another service.
export interface Place { name: string; region?: string; country: string; lat: number; lng: number }

const VIETNAM = "Hà Nội 21.028 105.854|TP. Hồ Chí Minh 10.776 106.701|Đà Nẵng 16.054 108.202|Hải Phòng 20.845 106.688|Cần Thơ 10.034 105.788" +
  "|Huế 16.463 107.59|Hội An 15.88 108.338|Đà Lạt 11.94 108.438|Cầu Đất 11.871 108.557|Vũng Tàu 10.346 107.084" +
  "|Nha Trang 12.239 109.197|Phan Thiết 10.928 108.102|Mũi Né 10.933 108.287|Quy Nhơn 13.783 109.22|Tuy Hòa 13.095 109.321" +
  "|Phú Quốc 10.217 103.96|Côn Đảo 8.683 106.609|Hạ Long 20.951 107.08|Sa Pa 22.336 103.844|Ninh Bình 20.251 105.975" +
  "|Hà Giang 22.823 104.984|Mộc Châu 20.829 104.683|Tam Đảo 21.457 105.644|Vinh 18.68 105.682|Thanh Hóa 19.807 105.776" +
  "|Đồng Hới 17.469 106.622|Phong Nha 17.59 106.283|Buôn Ma Thuột 12.667 108.038|Pleiku 13.983 108|Biên Hòa 10.945 106.824" +
  "|Thủ Dầu Một 10.98 106.652|Tây Ninh 11.31 106.098|Mỹ Tho 10.36 106.36|Bến Tre 10.243 106.376|Vĩnh Long 10.254 105.972" +
  "|Long Xuyên 10.386 105.435|Châu Đốc 10.706 105.117|Rạch Giá 10.012 105.081|Cà Mau 9.177 105.152|Sóc Trăng 9.603 105.98";
const USA_SIGHTS = "Grand Canyon 36.057 -112.143|Yellowstone 44.428 -110.588|Yosemite 37.865 -119.538|Zion National Park 37.298 -113.026" +
  "|Lake Tahoe 39.097 -120.032|Disneyland, California 33.812 -117.919|Walt Disney World, Florida 28.385 -81.564|Niagara Falls 43.083 -79.074" +
  "|Golden Gate Bridge 37.82 -122.478|Times Square 40.758 -73.986|Statue of Liberty 40.689 -74.045|Antelope Canyon 36.862 -111.374" +
  "|Little Saigon, California 33.746 -117.955|Universal Studios Hollywood 34.138 -118.353";

// Country names as the chosen language has them
const HOME = t("Vietnam", "Việt Nam"), USA = t("United States", "Mỹ");
const parse = (country: string, list: string): Place[] =>
  list.split("|").map((item) => {
    const m = /^(.*) (-?[\d.]+) (-?[\d.]+)$/.exec(item)!;
    return { name: m[1], country, lat: Number(m[2]), lng: Number(m[3]) };
  });
const BUILT_IN = [...parse(HOME, VIETNAM), ...parse(USA, USA_SIGHTS)];
const ALSO: Record<string, string> = { "TP. Hồ Chí Minh": "sai gon hcm" };
const STATES = "AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC Washington DC|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming";
const stateName = new Map(STATES.split("|").map((s): [string, string] => [s.slice(0, 2), s.slice(3)]));

/** Lower case without Vietnamese accents, so "da lat" finds "Đà Lạt". */
export const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

interface Known extends Place { key: string; words: string }
const known = (p: Place, more = ""): Known => {
  const key = plain(p.name);
  return { ...p, key, words: ` ${key} ${plain(`${p.region ?? ""} ${more} ${ALSO[p.name] ?? ""} ${p.country}`)}`.replace(/[\s,.-]+/g, " ") };
};
let places = BUILT_IN.map((p) => known(p));
let loading: Promise<void> | undefined;

/** Adds the world list: one place per line, bigger ones first. */
export function addCities(list: string) {
  const countries = new Intl.DisplayNames([lang], { type: "region" });
  const nameOf = new Map<string, string>([["US", USA], ["VN", HOME]]);
  const cities = list.trim().split("\n").map((line) => {
    const [name, code, region, lat, lng] = line.split("\t");
    if (!nameOf.has(code)) nameOf.set(code, countries.of(code) ?? code);
    return known({ name, region: region || undefined, country: nameOf.get(code)!, lat: Number(lat), lng: Number(lng) }, code === "US" ? stateName.get(region) : "");
  });
  places = [...BUILT_IN.map((p) => known(p)), ...cities];
}

/** Fetches the world list from this site the first time it is needed. */
export const loadCities = () =>
  (loading ??= fetch(`${import.meta.env.BASE_URL}cities.txt`)
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error("cities"))))
    .then(addCities, () => { loading = undefined; })); // offline: the built-in places still work

function kilometres(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad), y = (b.lat - a.lat) * rad;
  return 6371 * Math.hypot(x, y);
}

/** The closest known town, or the rounded coordinates when there is none around. */
export function nearestPlace(lat: number, lng: number): { placeName?: string; lat: number; lng: number } {
  const here = { lat, lng }, nearest = closest(here);
  return kilometres(nearest, here) < 50 ? { placeName: fullName(nearest), lat: nearest.lat, lng: nearest.lng } : { lat: Number(lat.toFixed(2)), lng: Number(lng.toFixed(2)) };
}
const closest = (here: { lat: number; lng: number }) => places.reduce<Place>((a, b) => (kilometres(b, here) < kilometres(a, here) ? b : a), places[0]);

export const formatCoordinates = (lat: number, lng: number) => `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

/** What to show for a location: its name, or the nearest known place, or the coordinates. */
export function placeLabel(location: PhotoLocation | undefined): string {
  if (!location) return "";
  if (location.placeName) return location.placeName;
  if (location.lat === undefined || location.lng === undefined) return "";
  const here = { lat: location.lat, lng: location.lng };
  const nearest = closest(here);
  return kilometres(nearest, here) < 30 ? `${t("Near", "Gần")} ${fullName(nearest)}` : formatCoordinates(here.lat, here.lng);
}

/** Coordinates pasted from Google Maps, alone or inside a link. */
export function parseCoordinates(text: string): { lat: number; lng: number } | null {
  const m = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/.exec(text);
  if (!m || Math.abs(Number(m[1])) > 90 || Math.abs(Number(m[2])) > 180) return null;
  return { lat: Number(m[1]), lng: Number(m[2]) };
}

/** "Houston, TX", "Paris, Pháp", "Đà Lạt". */
export const fullName = ({ name, region, country }: Place) =>
  region ? `${name}, ${region}` : country === HOME || country === USA ? name : `${name}, ${country}`;
/** The state or country, to tell places with the same name apart. */
export const whereabouts = ({ region, country }: Place) => (country === USA && region ? `${stateName.get(region) ?? region}, ${USA}` : country);

const clean = (text: string) => plain(text).replace(/[\s,.-]+/g, " ").trim();

/** Every word typed must start a word of the place, its state or its country: "houston tx", "paris phap". */
export function searchPlaces(text: string, limit = 6): Place[] {
  const query = clean(text);
  if (!query) return [];
  const words = query.split(" ").map((w) => ` ${w}`);
  const rank = (p: Known) => (p.key === query ? 0 : p.key.startsWith(query) ? 1 : p.words.startsWith(words[0]) ? 2 : 3);
  return places.filter((p) => words.every((w) => p.words.includes(w))).map((p) => ({ p, r: rank(p) })).sort((a, b) => a.r - b.r).map((x) => x.p)
    .filter((p, i, all) => i < 200 && all.findIndex((q) => fullName(q) === fullName(p)) === i).slice(0, limit); // the bigger of two with one name
}

/** The city named inside an address such as "123 Main St, Houston, TX 77002". */
export function cityInAddress(text: string): Place | undefined {
  const parts = text.split(",").map((part) => clean(part.replace(/\b\d{5}(-\d{4})?\b/g, ""))).filter(Boolean);
  for (let i = 1; i < parts.length; i++) {
    const found = searchPlaces(parts.slice(i).join(" "), 20).find((p) => clean(p.name) === parts[i]);
    if (found) return found;
  }
  return undefined;
}
