/** The hue a picture leans to, from 0 to 360, or undefined when it is grey or cannot be read. */
export function hueOf(pixels: ArrayLike<number>): number | undefined {
  let x = 0, y = 0, weight = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]], max = Math.max(r, g, b), c = max - Math.min(r, g, b);
    if (!c) continue;
    const sector = max === r ? ((g - b) / c) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4, angle = (sector * Math.PI) / 3;
    x += Math.cos(angle) * c; // vivid parts count for more; hues on opposite sides cancel out
    y += Math.sin(angle) * c;
    weight += c;
  }
  if (!weight || Math.hypot(x, y) / weight < 0.05) return undefined;
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

export async function hueOfImage(url: string): Promise<number | undefined> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 24;
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.drawImage(image, 0, 0, 24, 24);
  return hueOf(pen.getImageData(0, 0, 24, 24).data);
}
