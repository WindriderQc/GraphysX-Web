import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const sha = process.env.GRAPHYSX_RELEASE_SHA ?? "";
if (!/^[0-9a-f]{40}$/.test(sha)) {
  throw new Error("GRAPHYSX_RELEASE_SHA must be a full lowercase Git SHA");
}

const release = {
  schema: "graphysx.release/v1",
  sha,
  runId: process.env.GRAPHYSX_RELEASE_RUN_ID ?? null,
  generatedAt: new Date().toISOString(),
};

const target = path.resolve("dist", "release.json");
const entry = path.resolve("dist", "index.html");
const html = await readFile(entry, "utf8");
const marker = /(<meta name="graphysx-revision" content=")[0-9a-f]*(")/;
if (!marker.test(html)) throw new Error("The built entry is missing the graphysx-revision meta tag");
// Keep the revision with the page that was loaded, including tabs held open across deployments.
await writeFile(entry, html.replace(marker, (_, start, end) => start + sha + end), "utf8");
await writeFile(target, `${JSON.stringify(release, null, 2)}\n`, "utf8");
console.log(`Wrote ${target} for ${sha}`);
