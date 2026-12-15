import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const option = (name, fallback) => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const archive = option("archive", "C:/Users/Yanik/codes/GraphysX");
const stockroom = option("stockroom", "E:/Media/Datalake/StockRoom");
const backup = "Archive/bckup/BallZ2015.bckup/Media";
const cases = [
  { id: "ballz2015", file: `${backup}/Suzanne1.obj`, root: archive, sha256: "79bbed2a175ee6e56e5e54eb12d21ab1bd7c23d8a22aa10e580bbfa3aef74f38", count: 12 },
  { id: "stockroom", file: "Anneaux.xml", root: stockroom, sha256: "bdb2fb40828462db42cb8fe1aaf2bafb84bc78e01e5ee61000ab28e45ba16bc8", count: 3 },
  { id: "draft", file: `${backup}/Anneaux.xml`, root: archive, sha256: "4211777da68fd841e1a97729cfbbeff3522b453d13cf012227a1c89e3a10197c", count: 60 },
];

const sources = cases.map(({ id, file, root, sha256, count }) => {
  const bytes = readFileSync(path.join(root, file));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, file);
  // The modified tinyobj loader reads raw v positions, including line-only objects.
  // The XML loader walks every child in order, including coincident records.
  const pattern = file.endsWith(".obj") ? /^v (\S+) (\S+) (\S+)$/gm : /<point x="([^"]+)" y="([^"]+)" z="([^"]+)"\s*\/>/g;
  const points = [...bytes.toString().matchAll(pattern)].map(([, x, y, z]) => [Number(x), Number(y), Number(z)]);
  assert.equal(points.length, count, file);
  assert.ok(points.flat().every(Number.isFinite), file);
  return { id, file, sha256, points };
});

const output = new URL("../src/content/ballz-ring-field.json", import.meta.url);
const generated = JSON.stringify(sources, null, 2) + "\n";
if (process.argv.includes("--check")) assert.equal(readFileSync(output, "utf8").replaceAll("\r\n", "\n"), generated);
else writeFileSync(output, generated);
console.log("Verified 12 OBJ positions and 63 XML positions against three pinned source files.");
