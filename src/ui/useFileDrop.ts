import { useEffect, useRef, useState } from "react";
import type { DateKey } from "../lib/dates.ts";

/** Listens to the whole page for files dropped or pasted. Returns whether files are being dragged. */
export function useFileDrop(onFiles: (day: DateKey | "", files: File[]) => void, openDay: DateKey | ""): boolean {
  const [dragging, setDragging] = useState(false);
  const latest = useRef({ onFiles, openDay });
  latest.current = { onFiles, openDay };
  useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const cellAt = (e: DragEvent) => (document.querySelector("dialog[open]") ? null : (e.target as Element).closest?.<HTMLElement>(".cell") ?? null);
    const mark = (cell: HTMLElement | null) => {
      for (const el of document.querySelectorAll(".cell.drop")) if (el !== cell) el.classList.remove("drop");
      cell?.classList.add("drop");
    };
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      mark(cellAt(e));
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (e.relatedTarget) return;
      mark(null);
      setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      const day = cellAt(e)?.dataset.date ?? latest.current.openDay;
      mark(null);
      setDragging(false);
      latest.current.onFiles(day, [...e.dataTransfer!.files]);
    };
    const paste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (!files.length) return;
      e.preventDefault();
      latest.current.onFiles(latest.current.openDay, files);
    };
    document.addEventListener("dragover", over);
    document.addEventListener("dragleave", leave);
    document.addEventListener("drop", drop);
    document.addEventListener("paste", paste);
    return () => {
      document.removeEventListener("dragover", over);
      document.removeEventListener("dragleave", leave);
      document.removeEventListener("drop", drop);
      document.removeEventListener("paste", paste);
    };
  }, []);
  return dragging;
}
