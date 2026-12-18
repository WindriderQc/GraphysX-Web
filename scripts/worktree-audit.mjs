import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";

const options = new Set(process.argv.slice(2));
if ([...options].some((arg) => !["--prs", "--json"].includes(arg))) {
  throw new Error("Usage: node scripts/worktree-audit.mjs [--prs] [--json]");
}

function git(...args) {
  return execFileSync("git", ["--no-optional-locks", ...args], {
    encoding: "utf8", maxBuffer: 32 * 1024 * 1024,
  });
}

const main = git("rev-parse", "--verify", "refs/remotes/origin/main^{commit}").trim();
function integrated(oid) {
  const result = spawnSync("git", ["merge-base", "--is-ancestor", oid, main]);
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  throw new Error(`Cannot check ancestry of ${oid}: ${result.error ?? result.stderr}`);
}

const prs = options.has("--prs") ? JSON.parse(execFileSync("gh", [
  "pr", "list", "--base", "main", "--state", "merged", "--limit", "500",
  "--json", "number,headRefOid,mergeCommit",
], { encoding: "utf8" })) : [];

const rows = [];
for (const block of git("worktree", "list", "--porcelain", "-z").split("\0\0").filter(Boolean)) {
  const fields = new Map(block.split("\0").map((line) => {
    const space = line.indexOf(" ");
    return space === -1 ? [line, true] : [line.slice(0, space), line.slice(space + 1)];
  }));
  const path = fields.get("worktree");
  const head = fields.get("HEAD");
  const branch = fields.get("branch")?.replace(/^refs\/heads\//, "") ?? "detached";
  const flags = ["locked", "prunable", "bare"].filter((key) => fields.has(key));
  if (rows.length === 0) flags.unshift("primary");
  const row = { path, head, branch, flags, integration: "unverified", changes: null, ignored: [] };
  rows.push(row);
  if (!existsSync(path) || flags.includes("bare") || flags.includes("prunable")) continue;
  try {
    if (realpathSync.native(git("-C", path, "rev-parse", "--show-toplevel").trim()) !== realpathSync.native(path)) {
      throw new Error("The registered path does not resolve to its own checkout");
    }
    const records = git("-C", path, "status", "--porcelain=v1", "-z", "--no-renames",
      "--untracked-files=normal", "--ignored=matching", "--ignore-submodules=none").split("\0").filter(Boolean);
    row.ignored = records.filter((record) => record.startsWith("!! ")).map((record) => record.slice(3));
    row.changes = records.length - row.ignored.length;
    if (integrated(head)) row.integration = "origin/main";
    else {
      const pr = prs.find((item) => item.headRefOid === head && item.mergeCommit && integrated(item.mergeCommit.oid));
      if (pr) row.integration = `PR #${pr.number}`;
    }
  } catch (error) {
    row.flags.push("inspection failed");
    process.stderr.write(`${path}: ${error.message}\n`);
    process.exitCode = 1;
  }
}
if (options.has("--json")) console.log(JSON.stringify(rows, null, 2));
else {
  for (const row of rows) {
    const label = row.flags.length ? ` [${row.flags.join(", ")}]` : "";
    console.log(`${row.path}${label}\n  ${row.branch} | ${row.integration} | changes: ${row.changes ?? "unknown"} | ignored: ${row.ignored.join(", ") || "—"}`);
  }
  console.log(`\n${rows.length} registered worktrees. Check session ownership and local data before removal.`);
}
