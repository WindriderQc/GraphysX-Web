import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

test("audit distinguishes integration, local evidence and an unfinished locked checkout", (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), "graphysx-worktree-audit-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, "primary");
  const linked = path.join(root, "linked checkout");
  mkdirSync(repo);
  const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=Test", "-c",
    "user.email=test@example.invalid", "-c", "commit.gpgSign=false", ...args], { cwd });
  git(repo, "init", "-q", "-b", "main");
  writeFileSync(path.join(repo, ".gitignore"), "output/\n");
  git(repo, "add", ".gitignore");
  git(repo, "commit", "-qm", "Initial commit");
  git(repo, "update-ref", "refs/remotes/origin/main", "HEAD");
  git(repo, "worktree", "add", "-qb", "feature", linked);
  git(linked, "commit", "--allow-empty", "-qm", "Pending work");
  git(repo, "worktree", "lock", linked);
  mkdirSync(path.join(repo, "output"));
  writeFileSync(path.join(repo, "output", "receipt"), "local proof");
  writeFileSync(path.join(linked, "draft"), "unfinished");

  const audit = fileURLToPath(new URL("../scripts/worktree-audit.mjs", import.meta.url));
  const [primary, feature] = JSON.parse(execFileSync(process.execPath, [audit, "--json"], { cwd: repo }));
  assert.deepEqual(primary.flags, ["primary"]);
  assert.equal(primary.integration, "origin/main");
  assert.equal(primary.changes, 0);
  assert.deepEqual(primary.ignored, ["output/"]);
  assert.deepEqual(feature.flags, ["locked"]);
  assert.equal(feature.integration, "unverified");
  assert.equal(feature.changes, 1);
});
