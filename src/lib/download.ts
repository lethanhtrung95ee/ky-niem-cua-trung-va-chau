import { Zip, ZipPassThrough } from "fflate";
import type { ExportFile } from "../storage/types.ts";
import { t } from "./lang.ts";

export function downloadBlob(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Splits files so that no ZIP passes the limit; plain ZIP files cannot exceed 4 GB. */
export function splitBySize<T extends { size: number }>(files: T[], limit: number): T[][] {
  const parts: T[][] = [];
  let room = 0;
  for (const file of files) {
    if (!parts.length || file.size > room) {
      parts.push([]);
      room = limit;
    }
    parts.at(-1)!.push(file);
    room -= file.size;
  }
  return parts;
}

/** Packs files without compressing: photos are compressed already. */
export async function makeZip(files: ExportFile[], onFile?: () => void): Promise<Blob> {
  const pieces: Blob[] = [];
  let failure: Error | null = null;
  const zip = new Zip((error, chunk) => {
    if (error) failure = error;
    else pieces.push(new Blob([chunk as Uint8Array<ArrayBuffer>])); // blobs can move to disk, arrays cannot
  });
  for (const file of files) {
    const entry = new ZipPassThrough(file.path);
    zip.add(entry);
    entry.push(new Uint8Array(await (await file.read()).arrayBuffer()), true);
    if (failure) throw failure;
    onFile?.();
  }
  zip.end();
  return new Blob(pieces, { type: "application/zip" });
}

const PART_LIMIT = 1.5 * 1024 ** 3;

export async function exportYear(year: number, files: ExportFile[], onStatus: (text: string) => void) {
  const parts = splitBySize(files.sort((a, b) => (a.path < b.path ? -1 : 1)), PART_LIMIT);
  let done = 0;
  for (const [i, part] of parts.entries()) {
    const zip = await makeZip(part, () => onStatus(`${t("Exporting", "Đang xuất năm")} ${year}: ${++done}/${files.length}${t(" files", " file")}…`));
    downloadBlob(zip, `memories-${year}${parts.length > 1 ? `-part-${i + 1}` : ""}.zip`);
  }
}
