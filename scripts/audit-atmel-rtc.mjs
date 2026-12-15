import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

const argument = name => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const root = argument("datalake") ?? "E:/Media/Datalake";
const sevenZip = argument("sevenzip") ?? (process.platform === "win32" ? "C:/Program Files/7-Zip/7z.exe" : "7z");
const source = JSON.parse(readFileSync(new URL("../src/content/atmel-rtc-source.json", import.meta.url), "utf8"));
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

for (const archive of source.archives) {
  const filename = path.join(root, source.root, archive.file);
  assert.equal(sha256(readFileSync(filename)), archive.sha256, archive.file);
  for (const member of archive.members) {
    const bytes = execFileSync(sevenZip, ["x", "-so", "--", filename, member.path], { maxBuffer: 2 ** 20 });
    assert.equal(sha256(bytes), member.sha256, member.path);
  }
}
console.log(`Verified ${source.archives.length} original Atmel firmware containers and ${source.archives.flatMap(archive => archive.members).length} source members.`);
