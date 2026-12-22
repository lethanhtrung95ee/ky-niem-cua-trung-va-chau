// Vietnamese lunar calendar for UTC+7, after Ho Ngoc Duc's published algorithm.
// Browser Intl uses Chinese time and can be a day off for Vietnam.
const { floor, sin, PI } = Math;
const RAD = PI / 180;
const TZ = 7 / 24;

export const julianDay = (y: number, m: number, d: number) => floor(Date.UTC(y, m - 1, d) / 864e5) + 2440588;

function newMoon(k: number): number {
  const t = k / 1236.85, t2 = t * t, t3 = t2 * t;
  const sunAnomaly = (359.2242 + 29.10535608 * k - 3.33e-5 * t2 - 3.47e-6 * t3) * RAD;
  const moonAnomaly = (306.0253 + 385.81691806 * k + 0.0107306 * t2 + 1.236e-5 * t3) * RAD;
  const latitude = (21.2964 + 390.67050646 * k - 0.0016528 * t2 - 2.39e-6 * t3) * RAD;
  const mean = 2415020.75933 + 29.53058868 * k + 1.178e-4 * t2 - 1.55e-7 * t3 + 3.3e-4 * sin((166.56 + 132.87 * t - 0.009173 * t2) * RAD);
  const correction =
    (0.1734 - 3.93e-4 * t) * sin(sunAnomaly) + 0.0021 * sin(2 * sunAnomaly) - 0.4068 * sin(moonAnomaly) +
    0.0161 * sin(2 * moonAnomaly) - 4e-4 * sin(3 * moonAnomaly) + 0.0104 * sin(2 * latitude) -
    0.0051 * sin(sunAnomaly + moonAnomaly) - 0.0074 * sin(sunAnomaly - moonAnomaly) +
    4e-4 * sin(2 * latitude + sunAnomaly) - 4e-4 * sin(2 * latitude - sunAnomaly) -
    6e-4 * sin(2 * latitude + moonAnomaly) + 0.001 * sin(2 * latitude - moonAnomaly) + 5e-4 * sin(2 * moonAnomaly + sunAnomaly);
  const deltaT = -2.78e-4 + 2.65e-4 * t + 2.62e-4 * t2;
  return floor(mean + correction - deltaT + 0.5 + TZ);
}

/** Which of the twelve 30-degree sectors the sun is in at local midnight. */
function sunSector(day: number): number {
  const t = (day - 2451545.5 - TZ) / 36525, t2 = t * t;
  const anomaly = (357.5291 + 35999.0503 * t - 1.559e-4 * t2) * RAD;
  const longitude =
    (280.46645 + 36000.76983 * t + 3.032e-4 * t2 + (1.9146 - 0.004817 * t) * sin(anomaly) +
      (0.019993 - 1.01e-4 * t) * sin(2 * anomaly) + 2.9e-4 * sin(3 * anomaly)) * RAD;
  const turns = longitude / PI / 2;
  return floor((turns - floor(turns)) * 12);
}

function month11Start(y: number): number {
  const k = floor((julianDay(y, 12, 31) - 2415021) / 29.530588853);
  const start = newMoon(k);
  return sunSector(start) >= 9 ? newMoon(k - 1) : start;
}

function leapOffset(a11: number): number {
  const k = floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let i = 1, last: number, arc = sunSector(newMoon(k + 1));
  do {
    last = arc;
    i++;
    arc = sunSector(newMoon(k + i));
  } while (arc !== last && i < 14);
  return i - 1;
}

export interface LunarDate { day: number; month: number; leap: boolean }

export function toLunar(y: number, m: number, d: number): LunarDate {
  const n = julianDay(y, m, d);
  const k = floor((n - 2415021.076998695) / 29.530588853);
  let start = newMoon(k + 1);
  if (start > n) start = newMoon(k);
  let a11 = month11Start(y), b11 = a11;
  if (a11 >= start) a11 = month11Start(y - 1);
  else b11 = month11Start(y + 1);
  const diff = floor((start - a11) / 29);
  let month = diff + 11, leap = false;
  if (b11 - a11 > 365) {
    const offset = leapOffset(a11);
    if (diff >= offset) {
      month = diff + 10;
      leap = diff === offset;
    }
  }
  if (month > 12) month -= 12;
  return { day: n - start + 1, month, leap };
}
