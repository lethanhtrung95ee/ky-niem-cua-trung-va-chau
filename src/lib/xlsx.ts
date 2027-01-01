import { strFromU8, unzipSync } from "fflate";

export type Cell = string | number | undefined;
/** A sheet as rows of cells, keyed by the titles in its first row. */
export type Row = Record<string, Cell>;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (xml: string) => xml.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) =>
  hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : ENTITIES[name] ?? all);
const attribute = (tag: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag);
  return m ? plain(m[1]) : undefined;
};
const texts = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => plain(m[1])).join("");

/** Reads the named sheets of an Excel file. A sheet that is not there is left out. Throws when it is not an Excel file. */
export function readSheets(file: Uint8Array, names: string[]): Map<string, Row[]> {
  const parts = unzipSync(file, { filter: (f) => /^xl\/(?:workbook\.xml|_rels\/|sharedStrings|worksheets\/[^/]+$)/.test(f.name) });
  const part = (path: string) => (parts[path] ? strFromU8(parts[path]) : "");
  const targets = new Map([...part("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\s([^>]*)>/g)].map((m) => [attribute(m[1], "Id"), attribute(m[1], "Target") ?? ""]));
  const shared = [...part("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const out = new Map<string, Row[]>();
  for (const [, tag] of part("xl/workbook.xml").matchAll(/<sheet\s([^>]*)>/g)) {
    const name = attribute(tag, "name") ?? "";
    if (!names.includes(name)) continue;
    const path = targets.get(attribute(tag, "r:id"))?.replace(/^\/?(?:xl\/)?/, "xl/") ?? "";
    out.set(name, rowsOf(part(path), shared));
  }
  return out;
}

function rowsOf(xml: string, shared: string[]): Row[] {
  const rows = [...xml.matchAll(/<row(?:\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/row>)/g)].map(([, inside = ""]) => {
    const cells = new Map<string, Cell>();
    for (const [, tag, content = ""] of inside.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const column = /^[A-Z]+/.exec(attribute(tag, "r") ?? "")?.[0], type = attribute(tag, "t"), value = /<v>([^<]*)<\/v>/.exec(content)?.[1];
      if (!column) continue;
      const cell = type === "s" ? shared[Number(value)] : type === "inlineStr" ? texts(content) : value === undefined || value === "" ? undefined : type === "str" ? plain(value) : Number(value);
      if (cell !== undefined && cell !== "") cells.set(column, cell);
    }
    return cells;
  });
  const titles = [...(rows[0] ?? [])];
  return rows.slice(1).filter((r) => r.size).map((r) => Object.fromEntries(titles.map(([column, title]) => [String(title), r.get(column)])));
}
