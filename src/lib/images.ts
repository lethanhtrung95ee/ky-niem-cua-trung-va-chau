import { toHex } from "./bytes.ts";
import { detectType, type ExifInfo, type ImageType, readExif } from "./exif.ts";
import { t } from "./lang.ts";

export const MAX_BYTES = 25 * 1024 * 1024;
const THUMB = 480, PREVIEW = 2048;

export interface PreparedPhoto {
  id: string;
  name: string;
  type: ImageType;
  exif: ExifInfo;
  original: Blob; // the file exactly as it was
  thumb: Blob;
  preview?: Blob;
  tone: "light" | "dark";
}
export class UnusablePhoto extends Error {}

async function decode(file: Blob, type: ImageType): Promise<ImageBitmap> {
  if (type !== "heic") return createImageBitmap(file, { imageOrientation: "from-image" });
  const { heicTo } = await import("heic-to/csp"); // large, so loaded only when needed
  return heicTo({ blob: file, type: "bitmap" });
}

function draw(image: ImageBitmap, longest: number): HTMLCanvasElement {
  const scale = Math.min(1, longest / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff"; // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
export const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", quality));

/** How bright the part of the picture behind the text in a calendar cell is. */
function toneOf(canvas: HTMLCanvasElement): "light" | "dark" {
  const small = document.createElement("canvas");
  small.width = small.height = 16;
  const context = small.getContext("2d")!, side = Math.min(canvas.width, canvas.height);
  context.drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side, 0, 0, 16, 16);
  const { data } = context.getImageData(0, 0, 16, 7);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  return sum / (data.length / 4) > 150 ? "light" : "dark";
}

/** Opens a picture to cut an avatar from. */
export async function openPicture(file: File): Promise<HTMLCanvasElement> {
  const type = detectType(await file.arrayBuffer());
  if (!type) throw new UnusablePhoto(t("not a JPEG, PNG, WebP or HEIC", "không phải JPEG, PNG, WebP hay HEIC"));
  const image = await decode(file, type);
  try {
    return draw(image, PREVIEW);
  } finally {
    image.close();
  }
}

/** Reads a chosen file and makes what the app needs from it, all inside the browser. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (file.size > MAX_BYTES) throw new UnusablePhoto(t("larger than 25 MB", "lớn hơn 25 MB"));
  const buffer = await file.arrayBuffer();
  const type = detectType(buffer);
  if (!type) throw new UnusablePhoto(t("not a JPEG, PNG, WebP or HEIC", "không phải JPEG, PNG, WebP hay HEIC"));
  const id = toHex(await crypto.subtle.digest("SHA-256", buffer)).slice(0, 16);
  let image: ImageBitmap;
  try {
    image = await decode(file, type);
  } catch {
    throw new UnusablePhoto(t("damaged file", "file hỏng, không mở được"));
  }
  try {
    const small = draw(image, THUMB);
    const needsPreview = type === "heic" || file.size > 1.2 * 1024 * 1024 || Math.max(image.width, image.height) > 2600;
    return {
      id, name: file.name, type, exif: readExif(buffer), original: file, tone: toneOf(small),
      thumb: await toJpeg(small, 0.8),
      ...(needsPreview && { preview: await toJpeg(draw(image, PREVIEW), 0.85) }),
    };
  } finally {
    image.close();
  }
}
