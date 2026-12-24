# GraphysX Web — session contract

Read `README.md` for entry points and commands, `HANDOFF.md` for current priorities, and
search `progress.md` for specific history. This file is the short list
of rules that exist because breaking them has already cost real sessions real hours.

## Concurrency on this machine (several sessions share it, and this tree)

- Before editing, inspect `git status`, `git worktree list` and known active tasks. A clean
  branch is not an ownership release. Work in a separate `codex/` branch/worktree when
  another task owns the checkout; never reset, stash or absorb its changes.
- Reuse the task's checkout on resume. When isolation is needed, put the new checkout
  under a dedicated worktrees directory and record its path in the task.
- **One full gate at a time, machine-wide.** `npm run verify` software-rasterises WebGL on
  ~70% of the cores. The lock is machine-global (`verify-guard.mjs`), so it now covers
  worktrees too. Queue politely with `npm run verify -- --wait`; never `--force-lock` unless
  you have verified the holder is dead. Measured cost of overlap: five of six runs losing a
  random smoke to `net::ERR_CONNECTION_RESET`.
- **Heavy browser work outside the gate takes the same lock.** 4K captures, render probes and
  frame-rate measurements also software-render on most cores: wrap them in
  `node scripts/with-verify-lock.mjs -- <command>`. Measured 2026-10-29: an unlocked 4K capture
  stretched a concurrent journey from 89 s to 133 s.
- **Match local validation to the change.** Use unit/contract tests and scoped lint for
  Node-only tooling; check links and commands for documentation. Use focused browser smokes
  for an affected journey and a full gate for changes spanning shared runtime behavior.
  **GitHub runs static checks and selected Node contracts, never WebGL journeys.**
  Visual checks run locally on the affected product revision, with inspected captures.
  The impact plan lists local coverage separately; shared/unknown changes select the full
  local plan. A green GitHub run is not visual acceptance. Docs and Node-only tooling do
  not need 3D tests. See `docs/CI_PERFORMANCE.md`; do not add hosted renderers, a mandatory
  self-hosted runner or a second release system to enforce this division.
- **Compare the same revision and scope.** If a local smoke fails outside the diff, inspect
  machine contention and `gh run list` before changing product code. A clean CI run is useful
  evidence only for the revision it tested; an older green deployment does not validate
  today's local changes.
- **Stage by explicit path. Never `git add -A`.** Concurrent sessions' work has been swept
  into unrelated commits three recorded times — once leaving `main` briefly broken (a smoke
  landed without its feature).
- `dist/` is shared and NOT covered by the verify lock: do not run a bare `npm run build`
  while a gate is running.

## Verification discipline

- Never pipe a gate through `tail`/`head` — `$?` becomes the pipe's and the summary is
  truncated. Redirect to a file, read the `=== verify summary ===` block.
- **Never weaken an assertion or extend a timeout to make a smoke pass.** Diagnose. Strict
  assertions have caught every real bug this project has records of.
- **Screenshot anything visual before shipping it.** Green assertions have coexisted with a
  hovering crowd, a camera buried inside a mesh (twice), and mis-scaled worlds. `output/`
  screenshots are the evidence; look at them.
- Prefer measurement to derivation: probe the composed scene through the public API
  (deterministic `api.step`) rather than deriving coordinates from source data. The
  drop-grid pattern in `progress.md` (`level1-r1`) is the template.
- Before working a defect-register or roadmap entry, **check it against HEAD** — three
  register bugs and one whole Horizon-3 item were already fixed while still listed open.
  Use two search methods before declaring anything absent.

## Product invariants (the short version)

- Every editor control and showroom interaction is an ordinary `api.*` call. No bespoke host
  code holding scene state. There is one implementation of the API now — `agent-world-api.ts`.
  The second one lived on the legacy route and retired with it.
- Entity types thread through the full map in `HANDOFF.md` ("Adding an entity type").
- One shared frame loop. Never a second `requestAnimationFrame`.
- Recovered archive material is adapted behind v2 vocabulary, never rewritten, and
  provenance records keep `faithful` / `adapted` / `absent` honest — placements you invented
  go under `adapted` even when they were informed by recovered data.

## Delivery and cleanup

- Follow the task's authorized delivery level. A push to `main` starts production deployment;
  LAN staging is manual. See the workflows and `ops/README-staging.md`, not historical plans.
- Report local changes, commits, push/PR, CI, merge and deployed behavior separately.
  Publication uses the impact plan relative to the last successful production deployment.
  Hosted CI proves Node contracts/build; the post-activation HTTP check proves the published
  identity and exact entry files. Record local visual evidence separately for visual changes.
- Remove only this task's temporary processes and worktrees. Before normal `git worktree remove`
  or `git branch -d`, prove the work is saved/integrated and no session uses it; inspect tracked,
  untracked and ignored files. Preserve `.graphysx-store/` and useful `output/` receipts. If
  ownership or data preservation is uncertain, retain the path and explain why at closeout.
- From a surviving checkout, run `git fetch origin main` and `npm run worktrees:audit -- --prs`.
  The report checks ancestry and the exact head of recently merged PRs against `origin/main`.
  A clean, integrated checkout can still serve a running process or supply another checkout's
  dependency junction. Check both before retiring it.
- Move durable local data outside the checkout and record its new path. Remove the finished
  checkout with `git worktree remove -- <path>` and verify it disappeared from
  `git worktree list`. Close the task with either the archive location (if any) or the
  retained path, its owner and the outstanding step. Finishing a PR alone leaves its folder on disk.
