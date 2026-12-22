import type { PhotoLocation } from "../storage/types.ts";

// A small built-in list, so looking up a place never sends anything to another service.
export interface Place { name: string; country: string; lat: number; lng: number }

const VIETNAM = "Hà Nội 21.028 105.854|TP. Hồ Chí Minh 10.776 106.701|Đà Nẵng 16.054 108.202|Hải Phòng 20.845 106.688|Cần Thơ 10.034 105.788" +
  "|Huế 16.463 107.59|Hội An 15.88 108.338|Đà Lạt 11.94 108.438|Cầu Đất 11.871 108.557|Vũng Tàu 10.346 107.084" +
  "|Nha Trang 12.239 109.197|Phan Thiết 10.928 108.102|Mũi Né 10.933 108.287|Quy Nhơn 13.783 109.22|Tuy Hòa 13.095 109.321" +
  "|Phú Quốc 10.217 103.96|Côn Đảo 8.683 106.609|Hạ Long 20.951 107.08|Sa Pa 22.336 103.844|Ninh Bình 20.251 105.975" +
  "|Hà Giang 22.823 104.984|Mộc Châu 20.829 104.683|Tam Đảo 21.457 105.644|Vinh 18.68 105.682|Thanh Hóa 19.807 105.776" +
  "|Đồng Hới 17.469 106.622|Phong Nha 17.59 106.283|Buôn Ma Thuột 12.667 108.038|Pleiku 13.983 108|Biên Hòa 10.945 106.824" +
  "|Thủ Dầu Một 10.98 106.652|Tây Ninh 11.31 106.098|Mỹ Tho 10.36 106.36|Bến Tre 10.243 106.376|Vĩnh Long 10.254 105.972" +
  "|Long Xuyên 10.386 105.435|Châu Đốc 10.706 105.117|Rạch Giá 10.012 105.081|Cà Mau 9.177 105.152|Sóc Trăng 9.603 105.98";
const USA = "New York 40.713 -74.006|Los Angeles 34.052 -118.244|San Francisco 37.775 -122.419|San Jose 37.338 -121.886" +
  "|San Diego 32.716 -117.161|Westminster, California 33.759 -118.007|Garden Grove, California 33.774 -117.941" +
  "|Las Vegas 36.17 -115.14|Seattle 47.606 -122.332|Portland 45.515 -122.678|Denver 39.739 -104.99|Phoenix 33.448 -112.074" +
  "|Dallas 32.777 -96.797|Houston 29.76 -95.37|Austin 30.267 -97.743|San Antonio 29.424 -98.494|Chicago 41.878 -87.63" +
  "|Atlanta 33.749 -84.388|New Orleans 29.951 -90.072|Miami 25.762 -80.192|Orlando 28.538 -81.379|Washington, D.C. 38.907 -77.037" +
  "|Philadelphia 39.953 -75.165|Boston 42.36 -71.059|Minneapolis 44.978 -93.265|Kansas City 39.1 -94.579" +
  "|Oklahoma City 35.468 -97.516|Nashville 36.163 -86.782|Honolulu 21.307 -157.858|Grand Canyon 36.057 -112.143" +
  "|Yellowstone 44.428 -110.588|Yosemite 37.865 -119.538";

const parse = (country: string, list: string): Place[] =>
  list.split("|").map((item) => {
    const m = /^(.*) (-?[\d.]+) (-?[\d.]+)$/.exec(item)!;
    return { name: m[1], country, lat: Number(m[2]), lng: Number(m[3]) };
  });
export const PLACES = [...parse("Việt Nam", VIETNAM), ...parse("Mỹ", USA)];
const ALSO: Record<string, string> = { "TP. Hồ Chí Minh": "sai gon" };

/** Lower case without Vietnamese accents, so "da lat" finds "Đà Lạt". */
export const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

function kilometres(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad), y = (b.lat - a.lat) * rad;
  return 6371 * Math.hypot(x, y);
}

export const formatCoordinates = (lat: number, lng: number) => `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

/** What to show for a location: its name, or the nearest known place, or the coordinates. */
export function placeLabel(location: PhotoLocation | undefined): string {
  if (!location) return "";
  if (location.placeName) return location.placeName;
  if (location.lat === undefined || location.lng === undefined) return "";
  const here = { lat: location.lat, lng: location.lng };
  const nearest = PLACES.reduce((a, b) => (kilometres(b, here) < kilometres(a, here) ? b : a));
  return kilometres(nearest, here) < 30 ? `Gần ${nearest.name}` : formatCoordinates(here.lat, here.lng);
}

/** Coordinates pasted from Google Maps, alone or inside a link. */
export function parseCoordinates(text: string): { lat: number; lng: number } | null {
  const m = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/.exec(text);
  if (!m || Math.abs(Number(m[1])) > 90 || Math.abs(Number(m[2])) > 180) return null;
  return { lat: Number(m[1]), lng: Number(m[2]) };
}

export function searchPlaces(text: string, limit = 5): Place[] {
  const query = plain(text.trim());
  if (!query) return [];
  const starts = (p: Place) => Number(plain(p.name).startsWith(query));
  return PLACES.filter((p) => `${plain(p.name)} ${ALSO[p.name] ?? ""}`.includes(query)).sort((a, b) => starts(b) - starts(a)).slice(0, limit);
}
