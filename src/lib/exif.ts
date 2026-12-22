// Reads the few EXIF fields the app needs from JPEG, PNG, WebP and HEIC files.
// All four hold the same TIFF block; only where to find it differs.

export type ImageType = "jpg" | "png" | "webp" | "heic";
export interface ExifInfo { takenAt?: string; utcOffset?: string; lat?: number; lng?: number; altitude?: number }

const ascii = (v: DataView, at: number, n: number) => {
  let s = "";
  for (let i = 0; i < n && at + i < v.byteLength; i++) s += String.fromCharCode(v.getUint8(at + i));
  return s;
};

/** Looks at the content, because file names and reported types can be wrong. */
export function detectType(buffer: ArrayBuffer): ImageType | null {
  const v = new DataView(buffer);
  if (v.byteLength < 16) return null;
  if (v.getUint16(0) === 0xffd8) return "jpg";
  if (v.getUint32(0) === 0x89504e47) return "png";
  if (ascii(v, 0, 4) === "RIFF" && ascii(v, 8, 4) === "WEBP") return "webp";
  if (ascii(v, 4, 4) === "ftyp" && /^(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(ascii(v, 8, 4))) return "heic";
  return null;
}

function tiffInJpeg(v: DataView): number | null {
  for (let p = 2; p + 10 < v.byteLength; p += 2 + v.getUint16(p + 2)) {
    const marker = v.getUint16(p);
    if (marker < 0xff00 || marker === 0xffda) return null;
    if (marker === 0xffe1 && ascii(v, p + 4, 4) === "Exif") return p + 10;
  }
  return null;
}
function tiffInPng(v: DataView): number | null {
  for (let p = 8; p + 12 < v.byteLength; p += 12 + v.getUint32(p)) if (ascii(v, p + 4, 4) === "eXIf") return p + 8;
  return null;
}
function tiffInWebp(v: DataView): number | null {
  for (let p = 12; p + 8 < v.byteLength; ) {
    const size = v.getUint32(p + 4, true);
    if (ascii(v, p, 4) === "EXIF") return p + 8 + (ascii(v, p + 8, 4) === "Exif" ? 6 : 0);
    p += 8 + size + (size % 2);
  }
  return null;
}

/** HEIC is a tree of boxes: "iinf" says which item is the EXIF data and "iloc" says where it is. */
function tiffInHeic(v: DataView): number | null {
  const boxes = function* (from: number, to: number) {
    for (let p = from; p + 8 <= to; ) {
      let size = v.getUint32(p), header = 8;
      if (size === 1) { size = Number(v.getBigUint64(p + 8)); header = 16; }
      if (size === 0) size = to - p;
      if (size < header) return;
      yield { type: ascii(v, p + 4, 4), start: p + header, end: Math.min(p + size, to) };
      p += size;
    }
  };
  const number = (at: number, size: number) => (size === 0 ? 0 : size === 2 ? v.getUint16(at) : size === 4 ? v.getUint32(at) : Number(v.getBigUint64(at)));
  for (const meta of boxes(0, v.byteLength)) {
    if (meta.type !== "meta") continue;
    const children = [...boxes(meta.start + 4, meta.end)];
    const iinf = children.find((b) => b.type === "iinf"), iloc = children.find((b) => b.type === "iloc");
    if (!iinf || !iloc) return null;
    let exifItem = -1;
    for (const infe of boxes(iinf.start + (v.getUint8(iinf.start) === 0 ? 6 : 8), iinf.end)) {
      const version = v.getUint8(infe.start), idSize = version === 3 ? 4 : 2;
      if (version >= 2 && ascii(v, infe.start + 4 + idSize + 2, 4) === "Exif") exifItem = number(infe.start + 4, idSize);
    }
    const version = v.getUint8(iloc.start), sizes = v.getUint16(iloc.start + 4), idSize = version === 2 ? 4 : 2;
    const [offsetSize, lengthSize, baseSize, indexSize] = [sizes >> 12, (sizes >> 8) & 15, (sizes >> 4) & 15, version ? sizes & 15 : 0];
    let p = iloc.start + 6;
    const count = number(p, idSize);
    p += idSize;
    for (let i = 0; i < count; i++) {
      const id = number(p, idSize);
      p += idSize + (version ? 2 : 0) + 2;
      const base = number(p, baseSize), extents = v.getUint16(p + baseSize);
      p += baseSize + 2;
      if (id === exifItem && extents) {
        const at = base + number(p + indexSize, offsetSize);
        return at + 4 + v.getUint32(at); // the data starts with how far to skip to the TIFF block
      }
      p += extents * (indexSize + offsetSize + lengthSize);
    }
  }
  return null;
}

function readTiff(v: DataView, base: number): ExifInfo {
  const little = v.getUint16(base) === 0x4949;
  const u16 = (o: number) => v.getUint16(base + o, little), u32 = (o: number) => v.getUint32(base + o, little);
  if (u16(2) !== 42) return {};
  const directory = (at: number) => {
    const tags = new Map<number, number>(); // tag -> where its entry starts
    for (let i = 0, n = u16(at); i < n; i++) tags.set(u16(at + 2 + i * 12), at + 2 + i * 12);
    return tags;
  };
  const sub = (tags: Map<number, number>, tag: number) => (tags.has(tag) ? directory(u32(tags.get(tag)! + 8)) : new Map<number, number>());
  const text = (entry: number) => {
    const length = u32(entry + 4);
    return ascii(v, base + (length <= 4 ? entry + 8 : u32(entry + 8)), length).replace(/\0.*$/s, "").trim();
  };
  const fraction = (at: number) => u32(at) / (u32(at + 4) || 1);

  const main = directory(u32(4)), exif = sub(main, 0x8769), gps = sub(main, 0x8825);
  const info: ExifInfo = {};
  const taken = exif.get(0x9003) ?? exif.get(0x9004);
  if (taken !== undefined) {
    const m = /^((?:19|20)\d\d):(0[1-9]|1[0-2]):(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$/.exec(text(taken));
    // The camera's own clock: already local time where the photo was taken, so no conversion.
    if (m && Number(m[3]) <= new Date(Number(m[1]), Number(m[2]), 0).getDate()) info.takenAt = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
  }
  const offset = exif.get(0x9011);
  if (offset !== undefined && /^[+-]\d\d:\d\d$/.test(text(offset))) info.utcOffset = text(offset);

  const [latRef, lat, lngRef, lng] = [1, 2, 3, 4].map((t) => gps.get(t));
  if (latRef && lat && lngRef && lng) {
    const degrees = (entry: number) => [0, 1, 2].reduce((sum, i) => sum + fraction(u32(entry + 8) + i * 8) / 60 ** i, 0);
    const y = degrees(lat) * (text(latRef) === "S" ? -1 : 1), x = degrees(lng) * (text(lngRef) === "W" ? -1 : 1);
    if ((y || x) && Math.abs(y) <= 90 && Math.abs(x) <= 180) { // 0, 0 means the camera had no fix
      info.lat = Number(y.toFixed(6));
      info.lng = Number(x.toFixed(6));
      const height = gps.get(6), below = gps.get(5);
      if (height) info.altitude = Math.round(fraction(u32(height + 8)) * (below && v.getUint8(base + below + 8) === 1 ? -1 : 1));
    }
  }
  return info;
}

/** Missing or damaged EXIF gives an empty result, never an error. */
export function readExif(buffer: ArrayBuffer): ExifInfo {
  try {
    const type = detectType(buffer), v = new DataView(buffer);
    const at = type && { jpg: tiffInJpeg, png: tiffInPng, webp: tiffInWebp, heic: tiffInHeic }[type](v);
    return at ? readTiff(v, at) : {};
  } catch {
    return {};
  }
}
