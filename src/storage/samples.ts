import { addMonths, dateKey, type DateKey, monthOf, today, yearOf } from "../lib/dates.ts";
import type { Comment, Day, Photo } from "./types.ts";

// Every sample picture and built-in wallpaper is drawn here as SVG, so the public
// repository contains no photographs at all.

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const W = 1600, H = 1200;
const gradient = (id: string, ...stops: string[]) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const rect = (fill: string, y = 0, h = H) => `<rect y="${y}" width="${W}" height="${h}" fill="${fill}"/>`;
const blur = (id: string, n: number) => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${n}"/></filter>`;

/** A ridge line made of a few sine waves, filled down to the bottom. */
function ridge(r: Rand, base: number, height: number, fill: string, sharp = false): string {
  const waves = [1, 2.3, 5.1, sharp ? 11 : 7].map((f, i) => ({ f: f * (0.8 + r() * 0.5), p: r() * 7, a: height / (i + 1.4) }));
  let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += 20) {
    const y = waves.reduce((s, w) => {
      const v = Math.sin((x / W) * w.f * 3 + w.p);
      return s + w.a * (sharp ? 1 - 2 * Math.abs(v) : v);
    }, 0);
    d += `L${x} ${(base - y).toFixed(0)}`;
  }
  return `<path d="${d}L${W} ${H}Z" fill="${fill}"/>`;
}
const stars = (r: Rand, n: number, maxY: number) =>
  Array.from({ length: n }, () => `<circle cx="${(r() * W).toFixed()}" cy="${(r() * maxY).toFixed()}" r="${(0.8 + r() * 2).toFixed(1)}" fill="#fff" opacity="${(0.3 + r() * 0.7).toFixed(2)}"/>`).join("");
const pine = (x: number, y: number, s: number, fill: string) =>
  `<path d="M${x} ${y - s}L${x + s * 0.2} ${y - s * 0.6}h${-s * 0.07}L${x + s * 0.3} ${y - s * 0.25}h${-s * 0.09}L${x + s * 0.38} ${y}H${x - s * 0.38}L${x - s * 0.21} ${y - s * 0.25}h${-s * 0.09}L${x - s * 0.13} ${y - s * 0.6}h${-s * 0.07}Z" fill="${fill}"/>`;
const boat = (x: number, y: number, s: number, hull: string) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-110 0h220l-34 46h-150z" fill="${hull}"/><path d="M-110 0h220l-7 10h-206z" fill="#fff" opacity=".7"/><path d="M4-10v-190l96 176z" fill="#fff7e8"/><path d="M-6-14v-150l-72 138z" fill="#f3dcc0"/><ellipse cy="58" rx="130" ry="8" fill="#000" opacity=".18"/></g>`;

const SCENES: Record<string, (r: Rand) => string> = {
  sea: (r) => {
    const horizon = 520 + r() * 120;
    const [a, b, c, d] = [["#7cc4e8", "#d9f0f5", "#2b9db0", "#0b5569"], ["#ff9d6c", "#ffe0ae", "#c4707c", "#4a3c68"], ["#8fb7e8", "#f3e4dd", "#3f86b3", "#143f66"]][Math.floor(r() * 3)];
    let out = gradient("s", a, b) + gradient("w", c, d) + rect("url(#s)") + `<circle cx="${300 + r() * 1000}" cy="${horizon - 120 - r() * 160}" r="64" fill="#fffbe6" opacity=".92"/>` + rect("url(#w)", horizon, H);
    for (let i = 0; i < 46; i++) {
      const y = horizon + 14 + ((i / 46) ** 1.6) * (H - horizon);
      out += `<ellipse cx="${(r() * W).toFixed()}" cy="${y.toFixed()}" rx="${(40 + r() * 190).toFixed()}" ry="${(1 + (i / 46) * 5).toFixed(1)}" fill="#fff" opacity=".17"/>`;
    }
    return out + boat(350 + r() * 900, horizon + 170 + r() * 160, 1 + r() * 0.8, ["#c23f2f", "#274b6d", "#e0902f"][Math.floor(r() * 3)]);
  },
  mountain: (r) => {
    const [sky, haze, colors] = ([["#5f8fc9", "#f5dcc8", ["#a9b6d3", "#7488b2", "#4a5f8c", "#263a5c", "#12203a"]], ["#e98a6d", "#fbe3b7", ["#d9a08c", "#a96f76", "#754c66", "#462f4e", "#231a33"]], ["#8fc0d6", "#eef6f1", ["#a8cbd0", "#74a7a8", "#467f7c", "#275a56", "#113632"]]] as [string, string, string[]][])[Math.floor(r() * 3)];
    return gradient("s", sky, haze) + rect("url(#s)") + `<circle cx="${1050 + r() * 300}" cy="280" r="70" fill="#fff8e0" opacity=".85"/>` +
      colors.map((c, i) => ridge(r, 560 + i * 130, 170 - i * 22, c, i < 3)).join("");
  },
  forest: (r) => {
    let out = gradient("s", "#dfe9e4", "#9fb8b0") + rect("url(#s)");
    ["#a9c1b8", "#7b9b90", "#4d7266", "#2b4e43", "#12302a"].forEach((c, i) => {
      out += ridge(r, 620 + i * 125, 40, c);
      for (let x = -40; x < W + 60; x += 62 + i * 17) out += pine(x + r() * 50, 660 + i * 125 + r() * 40, 150 + i * 52 + r() * 80, c);
      if (i < 4) out += `<rect y="${560 + i * 125}" width="${W}" height="240" fill="#eaf1ee" opacity=".16" filter="url(#b)"/>`;
    });
    return blur("b", 40) + out;
  },
  city: (r) => {
    let out = gradient("s", "#141a3c", "#4a3a72", "#e2795f") + rect("url(#s)") + stars(r, 70, 480);
    for (const [base, fill, glow] of [[560, "#3a315f", 0.35], [720, "#221f42", 0.65], [900, "#0e1026", 0.95]] as const) {
      for (let x = -20; x < W; ) {
        const w = 80 + r() * 110, top = base - r() * 300;
        out += `<rect x="${x.toFixed()}" y="${top.toFixed()}" width="${w.toFixed()}" height="${H}" fill="${fill}"/>`;
        for (let wy = top + 24; wy < H - 20; wy += 34) for (let wx = x + 14; wx < x + w - 18; wx += 26) if (r() > 0.62) out += `<rect x="${wx.toFixed()}" y="${wy.toFixed()}" width="11" height="16" fill="${r() > 0.3 ? "#ffd98a" : "#ffefcf"}" opacity="${glow}"/>`;
        x += w + 6 + r() * 26;
      }
    }
    return out;
  },
  night: (r) => {
    let out = gradient("s", "#050b1f", "#16325c", "#3d6a8c") + gradient("w", "#1c4263", "#040a1a") + blur("b", 30) + rect("url(#s)") + stars(r, 200, 620) +
      `<circle cx="1150" cy="260" r="110" fill="#dce9ff" opacity=".28" filter="url(#b)"/><circle cx="1150" cy="260" r="58" fill="#f5f8ff"/>` + rect("url(#w)", 700, H);
    for (let i = 0; i < 34; i++) out += `<ellipse cx="${1150 + (r() - 0.5) * (60 + i * 16)}" cy="${712 + i * 14}" rx="${20 + r() * 80}" ry="2.5" fill="#dce9ff" opacity=".35"/>`;
    return out;
  },
  aurora: (r) => {
    let out = gradient("s", "#030817", "#0b2a3a", "#174a4a") + blur("b", 38) + rect("url(#s)") + stars(r, 180, 800);
    for (let i = 0; i < 6; i++) {
      const y = 260 + i * 70, c = ["#43f0a6", "#3ad6c4", "#7a7bf0"][i % 3];
      out += `<path d="M-100 ${y + r() * 200}C400 ${y - 260 * r()} 700 ${y + 320 * r()} 1100 ${y}S1500 ${y - 200} 1750 ${y + 100}" stroke="${c}" stroke-width="${50 + r() * 90}" fill="none" opacity=".34" filter="url(#b)"/>`;
    }
    return out + ridge(r, 960, 90, "#07161f", true) + ridge(r, 1080, 50, "#030b11");
  },
  field: (r) => {
    const x = 380 + r() * 800;
    return gradient("s", "#f3795a", "#ffc879", "#fff0c4") + rect("url(#s)") + `<circle cx="${1600 - x}" cy="560" r="100" fill="#fffbe0"/>` +
      ridge(r, 700, 40, "#d08a45") + ridge(r, 800, 50, "#9c6a34") + `<path d="M${x - 12} 850l6-190h14l8 190z" fill="#3b2718"/>` +
      Array.from({ length: 26 }, () => `<circle cx="${(x + (r() - 0.5) * 290).toFixed()}" cy="${(600 + (r() - 0.5) * 190).toFixed()}" r="${(38 + r() * 40).toFixed()}" fill="${r() > 0.5 ? "#56402a" : "#6d5030"}"/>`).join("") + ridge(r, 930, 40, "#5c4022") + ridge(r, 1070, 30, "#33230f");
  },
  flower: (r) => {
    const sky = ["#cfe6f5", "#f8dfe8", "#dcefe2"][Math.floor(r() * 3)], petals = ["#ef8fb0", "#fbd0de", "#e8638f"];
    let out = gradient("s", sky, "#ffffff") + blur("b", 26) + rect("url(#s)");
    for (let i = 0; i < 16; i++) out += `<circle cx="${(r() * W).toFixed()}" cy="${(r() * H).toFixed()}" r="${(50 + r() * 90).toFixed()}" fill="${petals[i % 3]}" opacity=".3" filter="url(#b)"/>`;
    out += `<path d="M-20 ${900 + r() * 100}C400 860 700 700 1000 520S1450 260 1640 210M620 742C700 560 690 470 800 330M1000 520C1130 620 1260 650 1420 640" stroke="#5a3a34" stroke-width="20" fill="none" stroke-linecap="round"/>`;
    const at = [[200, 880], [400, 830], [600, 745], [700, 560], [745, 420], [810, 330], [860, 610], [1010, 520], [1140, 600], [1270, 645], [1410, 640], [1200, 385], [1380, 290], [1540, 240]];
    for (const [cx, cy] of at) {
      const s = 46 + r() * 34, turn = r() * 72, c = petals[Math.floor(r() * 3)];
      for (let k = 0; k < 5; k++) out += `<ellipse cx="${cx}" cy="${cy - s * 0.72}" rx="${s * 0.5}" ry="${s * 0.72}" fill="${c}" stroke="#fff" stroke-opacity=".5" stroke-width="3" transform="rotate(${turn + k * 72} ${cx} ${cy})"/>`;
      out += `<circle cx="${cx}" cy="${cy}" r="${s * 0.2}" fill="#ffd65c"/>`;
    }
    return out;
  },
  lights: (r) => {
    let out = gradient("s", "#1b1233", "#5a2a4d", "#a5533f") + blur("b", 5) + rect("url(#s)");
    const colors = ["#ffcf6b", "#ff8f6b", "#f06ba8", "#6bd0ff", "#8affc1", "#fff0c0"];
    for (let i = 0; i < 70; i++) out += `<circle cx="${(r() * W).toFixed()}" cy="${(300 + r() * 900).toFixed()}" r="${(24 + r() * 78).toFixed()}" fill="${colors[Math.floor(r() * 6)]}" opacity="${(0.16 + r() * 0.42).toFixed(2)}" filter="url(#b)"/>`;
    return out;
  },
  cake: (r) => {
    const wall = ["#f7d9c4", "#d5e3ea", "#f0d6de"][Math.floor(r() * 3)], icing = ["#fff6ef", "#f7b7c6", "#fbe3a6"][Math.floor(r() * 3)];
    let out = gradient("s", wall, "#fff7ef") + blur("b", 22) + rect("url(#s)");
    for (let i = 0; i < 12; i++) out += `<circle cx="${(r() * W).toFixed()}" cy="${(r() * 560).toFixed()}" r="${(30 + r() * 60).toFixed()}" fill="#ffd27a" opacity=".32" filter="url(#b)"/>`;
    out += rect("#a86b43", 880, 320) + rect("#8f5836", 880, 12) + `<ellipse cx="800" cy="930" rx="430" ry="48" fill="#fff"/><ellipse cx="800" cy="922" rx="390" ry="36" fill="#e6e0da"/>` +
      `<path d="M490 640h620v270a310 40 0 0 1-620 0z" fill="#8d5331"/><path d="M490 760h620v26H490z" fill="#fbe9d8"/><ellipse cx="800" cy="640" rx="310" ry="42" fill="${icing}"/><path d="M490 640${Array.from({ length: 10 }, (_, i) => `q31 ${70 + r() * 80} 62 ${i % 2 ? -6 : 6}`).join("")}V640z" fill="${icing}"/>`;
    for (let i = 0; i < 5; i++) {
      const x = 640 + i * 80;
      out += `<rect x="${x - 7}" y="500" width="14" height="136" rx="5" fill="${["#ef6b7d", "#5aa9d6", "#f2b63d"][i % 3]}"/><path d="M${x} 430c24 34 20 62 0 66c-20-4-24-32 0-66z" fill="#ffb52e"/><circle cx="${x}" cy="470" r="60" fill="#ffd27a" opacity=".3" filter="url(#b)"/>`;
    }
    return out;
  },
  coffee: (r) => {
    const table = [["#b98258", "#8c5b3a"], ["#c9493d", "#8f2a24"], ["#5e7f86", "#36545c"]][Math.floor(r() * 3)];
    let out = gradient("s", table[0], table[1]) + blur("b", 24) + rect("url(#s)");
    for (let i = 0; i < 7; i++) out += `<rect y="${i * 180 + r() * 20}" width="${W}" height="5" fill="#000" opacity=".1"/>`;
    return out + `<ellipse cx="830" cy="680" rx="430" ry="410" fill="#000" opacity=".28" filter="url(#b)"/><circle cx="800" cy="620" r="400" fill="#f4eee6"/><circle cx="800" cy="620" r="290" fill="#e4dbd0"/><rect x="1040" y="560" width="230" height="110" rx="55" fill="none" stroke="#fffaf3" stroke-width="44"/><circle cx="800" cy="620" r="262" fill="#fffaf3"/><circle cx="800" cy="620" r="222" fill="#7a4a2b"/><path d="M800 760C640 650 650 530 730 520c44-4 66 34 70 58c4-24 26-62 70-58c80 10 90 130-70 240z" fill="#ecd2b0"/><path d="M800 716C700 640 700 570 742 562c34-4 52 30 58 50c6-20 24-54 58-50c42 8 42 78-58 154z" fill="#9b6640"/>`;
  },
  street: (r) => {
    let out = gradient("s", "#bfe0ee", "#fbeedd") + gradient("w", "#6aa6a3", "#2e6467") + rect("url(#s)");
    const walls = ["#e9b44c", "#d9705a", "#f1e2c4", "#87a6b8", "#e59d73", "#c9cf9b"];
    for (let x = -30, i = Math.floor(r() * 6); x < W; i++) {
      const w = 190 + r() * 90, top = 230 + r() * 170, c = walls[i % 6];
      out += `<rect x="${x}" y="${top}" width="${w}" height="${840 - top}" fill="${c}"/><path d="M${x - 10} ${top}L${x + w / 2} ${top - 120}L${x + w + 10} ${top}z" fill="#8a4433"/>`;
      for (let wy = top + 40; wy < 640; wy += 130) for (const wx of [x + w * 0.2, x + w * 0.6]) out += `<rect x="${wx}" y="${wy}" width="${w * 0.2}" height="76" fill="#33454f"/><path d="M${wx - 12} ${wy}h10v76h-10zM${wx + w * 0.2 + 2} ${wy}h10v76h-10z" fill="#3f7a68"/>`;
      out += `<rect x="${x + w * 0.38}" y="720" width="${w * 0.24}" height="120" fill="#5b3426"/>`;
      x += w;
    }
    out += rect("#8b7a67", 840, 40) + rect("url(#w)", 880, H);
    for (let i = 0; i < 24; i++) out += `<ellipse cx="${(r() * W).toFixed()}" cy="${(900 + r() * 290).toFixed()}" rx="${(40 + r() * 130).toFixed()}" ry="4" fill="#fff" opacity=".2"/>`;
    return out + boat(400 + r() * 700, 1010, 1, "#b4452f");
  },
};

/** id looks like "sea-3": the scene, then a seed. */
export function drawScene(id: string): Blob {
  const [scene, seed] = id.split("-");
  const body = SCENES[scene](random(Number(seed) * 7919 + scene.length * 104729));
  return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`], { type: "image/svg+xml" });
}

const LIGHT = new Set(["forest", "flower", "cake", "sea", "street"]);
const DALAT = { placeName: "Đà Lạt", lat: 11.94, lng: 108.438, source: "manual" } as const;
const CAUDAT = { placeName: "Cầu Đất", lat: 11.871, lng: 108.557, source: "manual" } as const;
const VUNGTAU = { placeName: "Vũng Tàu", lat: 10.346, lng: 107.084, source: "manual" } as const;

type Sample = [daysAgo: number, title: string, scenes: string, location?: Photo["location"]];
const RECENT: Sample[] = [
  [1, "Đêm nhạc ngoài trời", "lights-1 city-2 lights-4"], [2, "", "field-1 mountain-4"],
  [3, "Sinh nhật mẹ, cả nhà làm bánh bất ngờ", "cake-1 lights-2 cake-3 flower-2 coffee-4"], [5, "", "coffee-2"],
  [8, "", "flower-1 forest-5"], [9, "Săn mây Cầu Đất", "mountain-1 forest-1 mountain-5 field-3", CAUDAT],
  [10, "Đi Đà Lạt với cả nhà, ngày đầu tiên", "forest-2 mountain-2 flower-3 coffee-3 field-2 night-2 mountain-3", DALAT],
  [13, "Phố cũ", "street-1 street-2 coffee-5"], [16, "Cà phê cuối tuần với nhóm bạn cấp ba", "coffee-1 street-3 city-3"],
  [19, "", "night-1"], [20, "", "city-1"], [27, "", "forest-3"], [33, "Thăm cô giáo cũ", "flower-4 street-4"],
  [38, "", "sea-1 sea-5", VUNGTAU], [39, "Đi biển Vũng Tàu hai ngày một đêm", "sea-2 sea-3 night-3 sea-4", VUNGTAU], [46, "", "field-4 forest-4"],
];
const OLDER = ["mountain-6", "flower-5", "sea-6", "field-5", "forest-6", "sea-7", "street-5", "mountain-7", "aurora-2", "city-4", "field-6"];

export function sampleDays(now: DateKey = today()): Day[] {
  const days: Day[] = [];
  const add = (date: DateKey, title: string, scenes: string, location?: Photo["location"]) => {
    const photos = scenes.split(" ").map((id, i): Photo => ({
      id, takenAt: `${date}T${8 + i * 2}:${i % 2 ? "42" : "05"}:00`.replace("T8:", "T08:"), original: id, thumb: id,
      tone: LIGHT.has(id.split("-")[0]) ? "light" : "dark", ...(location && { location: { ...location } }),
    }));
    const comments: Comment[] = [];
    if (title.startsWith("Sinh nhật mẹ")) {
      photos[0].note = "Cả nhà đến sớm nửa tiếng, mẹ vẫn chưa biết gì.";
      comments.push(
        { id: "c1", photoId: photos[0].id, author: "Mẹ", text: "Hèn gì sáng giờ đứa nào cũng lén lén!", createdAt: `${date}T20:00:00Z` },
        { id: "c2", photoId: photos[0].id, author: "Ba", text: "Bánh hơi nghiêng nhưng ngon.", createdAt: `${date}T20:05:00Z` },
      );
    }
    days.push({ date, title, photos, comments });
  };
  const [y, m, d] = [yearOf(now), monthOf(now), Number(now.slice(8))];
  for (const [ago, title, scenes, location] of RECENT) add(today(new Date(y, m - 1, d - ago)), title, scenes, location);
  OLDER.forEach((scene, i) => {
    const [yy, mm] = addMonths(y, m, -i - 2);
    const date = dateKey(yy, mm, 5 + ((i * 7) % 22));
    if (!days.some((x) => x.date === date)) add(date, "", scene);
  });
  return days;
}
