// Writes public/cities.txt, the list behind the place search. It is only needed to refresh that list:
//   npm install --prefix <some folder> all-the-cities
//   node scripts/make-cities.mjs <some folder>/node_modules/all-the-cities
// The data comes from GeoNames (CC BY 4.0). Vietnam is left out: src/lib/places.ts has it with accents.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const cities = createRequire(import.meta.url)(resolve(process.argv[2]));
const CANADA = { "01": "AB", "02": "BC", "03": "MB", "04": "NB", "05": "NL", "07": "NS", "08": "ON", "09": "PE", 10: "QC", 11: "SK", 12: "YT", 13: "NT", 14: "NU" };
const region = (c) => (c.country === "US" ? c.adminCode : c.country === "CA" ? (CANADA[c.adminCode] ?? "") : "");
const lines = cities
  .filter((c) => c.country !== "VN" && c.population >= (c.country === "US" ? 1000 : 15000))
  .sort((a, b) => b.population - a.population) // the search shows bigger places first
  .map((c) => [c.name, c.country, region(c), c.loc.coordinates[1].toFixed(3), c.loc.coordinates[0].toFixed(3)].join("\t"));
writeFileSync(new URL("../public/cities.txt", import.meta.url), `${[...new Set(lines)].join("\n")}\n`);
console.log(`${lines.length} places`);
