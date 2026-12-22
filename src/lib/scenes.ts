// The built-in wallpapers are drawn here as SVG, so the public repository contains
// no photographs at all.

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

/** Misty rows of pines, one behind the other. */
function woods(r: Rand, top: string, low: string, colors: string[]): string {
  let out = gradient("s", top, low) + rect("url(#s)");
  colors.forEach((c, i) => {
    out += ridge(r, 620 + i * 125, 40, c);
    for (let x = -40; x < W + 60; x += 62 + i * 17) out += pine(x + r() * 50, 660 + i * 125 + r() * 40, 150 + i * 52 + r() * 80, c);
    if (i < 4) out += `<rect y="${560 + i * 125}" width="${W}" height="240" fill="#eaf1ee" opacity=".16" filter="url(#b)"/>`;
  });
  return blur("b", 40) + out;
}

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
  forest: (r) => woods(r, "#dfe9e4", "#9fb8b0", ["#a9c1b8", "#7b9b90", "#4d7266", "#2b4e43", "#12302a"]),
  autumn: (r) => woods(r, "#ffd9a0", "#f2a86b", ["#e8a45f", "#d97f3c", "#b9552b", "#7f3322", "#43201d"]),
  winter: (r) => woods(r, "#24406f", "#a9c4e4", ["#93b0d3", "#6f91bd", "#486c9c", "#27487a", "#122a52"]) +
    Array.from({ length: 260 }, () => `<circle cx="${(r() * W).toFixed()}" cy="${(r() * H).toFixed()}" r="${(1.5 + r() * 5).toFixed(1)}" fill="#fff" opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>`).join(""),
  blossom: (r) => {
    let wood = "", petals = "";
    const flower = (x: number, y: number, s: number) => {
      const color = ["#ff9dbb", "#ffb9cd", "#f77fa5"][Math.floor(r() * 3)], turn = r() * 72;
      petals += `<g transform="translate(${x.toFixed()} ${y.toFixed()}) rotate(${turn.toFixed()}) scale(${s.toFixed(2)})">${[0, 72, 144, 216, 288].map((a) => `<ellipse cy="-15" rx="11" ry="15" fill="${color}" transform="rotate(${a})"/>`).join("")}<circle r="6" fill="#ffe08a"/></g>`;
    };
    const branch = (x: number, y: number, angle: number, length: number, width: number) => {
      const ex = x + Math.cos(angle) * length, ey = y + Math.sin(angle) * length;
      wood += `<path d="M${x.toFixed()} ${y.toFixed()}L${ex.toFixed()} ${ey.toFixed()}" stroke="#5b3a33" stroke-width="${width.toFixed(1)}" stroke-linecap="round"/>`;
      if (width < 14) for (let i = 0; i < 4; i++) flower(x + (ex - x) * r() + (r() - 0.5) * 50, y + (ey - y) * r() + (r() - 0.5) * 50, 0.8 + r() * 0.9);
      if (width < 4) return;
      branch(ex, ey, angle + (r() - 0.5) * 0.5, length * 0.86, width * 0.74);
      branch(ex, ey, angle + (r() > 0.5 ? 1 : -1) * (0.5 + r() * 0.4), length * 0.7, width * 0.52);
    };
    branch(-30, 190, 0.12, 300, 34);
    branch(W + 30, 760, Math.PI + 0.35, 260, 28);
    for (let i = 0; i < 46; i++) petals += `<ellipse cx="${(r() * W).toFixed()}" cy="${(r() * H).toFixed()}" rx="9" ry="5" fill="#ff9dbb" opacity=".7" transform="rotate(${(r() * 30).toFixed()})"/>`;
    return gradient("s", "#8fc7ea", "#fde3e6") + rect("url(#s)") + ridge(r, 960, 90, "#c5b3d6") + ridge(r, 1070, 60, "#a08bbd") + wood + petals;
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
};

/** id looks like "sea-3": the scene, then a seed. */
export function drawScene(id: string): Blob {
  const [scene, seed] = id.split("-");
  const body = SCENES[scene](random(Number(seed) * 7919 + scene.length * 104729));
  return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`], { type: "image/svg+xml" });
}
