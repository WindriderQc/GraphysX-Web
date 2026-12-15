import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

const data = JSON.parse(readFileSync(new URL("../src/content/scene3d-layout-sources.json", import.meta.url), "utf8"));
const folder = process.argv.find(arg => arg.startsWith("--datalake="))?.slice("--datalake=".length) ?? "E:/Media/Datalake";
for (const file of data.files) {
  const source = readFileSync(path.join(folder, data.root, file.path));
  assert.equal(createHash("sha256").update(source).digest("hex"), file.sha256, file.path);
  if (file.path === "SetRaceScreen.layout") {
    for (const option of data.raceOptions) {
      assert.ok(source.toString("utf8").includes(`value="${option.label.replaceAll("&", "&amp;")}"`), option.label);
    }
  }
}
console.log(`Verified ${data.files.length} original layouts and ${data.raceOptions.length} Scene3D selector labels.`);
