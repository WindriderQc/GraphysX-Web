import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { VERIFY_SMOKES, resolveVerifyOptions } from "../scripts/verify-manifest.mjs";
import { selectVerification, verificationExecution } from "../scripts/verify-impact.mjs";
import { findDeploymentBase } from "../scripts/plan-verification.mjs";

const names = (plan) => plan.smokes.map((smoke) => smoke.name);

describe("verification by changed area", () => {
  it("covers XML cross-references and recovered sprites through their real viewers and Studio", () => {
    const files = [
      "src/archive-xml-worlds-app.ts", "src/archive-xml-worlds-scene.ts", "scripts/archive-xml-source.mjs",
      "scripts/vendor-xml-worlds.mjs", "public/assets/ports/archive-xml-worlds-v2.json",
      "src/agent-world-native-particles.ts", "src/native-particles-app.ts", "scripts/vendor-emitter-animation.mjs",
      "server/native-particles-v2.json", "public/assets/ports/native-particles-v3.json",
      "public/assets/particles/native-v2/clumpy_blurry.png", "public/assets/particles/native-v2/flash3.png",
      "scripts/fixtures/emitter-animation/clumpy_blurry.dds", "scripts/fixtures/emitter-animation/flash3.dds",
      "scripts/fixtures/emitter-animation/sdk-rendered.json", "scripts/fixtures/emitter-animation/sdk-textures.json",
    ];
    assert.ok(files.every(file => selectVerification([file]).mode === "targeted"));
    const plan = selectVerification(files);
    assert.equal(plan.deploy, true);
    assert.deepEqual(new Set(names(plan)), new Set([
      "xml-worlds", "xml-worlds-lifecycle", "stockroom-scenes", "native-particles", "native-particles-lifecycle", "emitter-animation",
      "studio-simple", "my-creations", "roundtrip", "standalone", "product-assets", "asset-guard",
    ]));
    for (const shared of ["src/agent-world-particles.ts", "src/agent-world-runtime.ts", "scripts/product-assets.mjs"]) {
      assert.equal(selectVerification([...files, shared]).mode, "full", shared);
    }
  });
  it("covers native game compositions and keeps shared flight runtime and packaging on the full gate", () => {
    assert.equal(selectVerification(["docs/revival-census.json"]).mode, "static");
    assert.equal(selectVerification(["docs/revival-census.json"]).deploy, false);
    for (const file of ["src/ballz18-scene.ts", "src/ballz18-app.ts", "src/ballz18-contacts.ts"]) {
      const plan = selectVerification([file]);
      assert.equal(plan.deploy, true, file);
      for (const check of ["ballz18", "ballz18-contacts", "ballz18-sky", "ballz18-lifecycle", "native-gameplay", "roundtrip"]) {
        assert.ok(names(plan).includes(check), file + " must run " + check);
      }
    }
    const scoped = [
      "src/native-games-app.ts", "src/native-games-scene.ts", "src/ballz-2011-scene.ts", "src/ballz-2011-axes.ts", "src/suzanne-airplane-scene.ts",
      "src/scene3d-host-scene.ts", "src/scene3d-contacts.ts", "src/content/suzanne-airframe-faces.json", "scripts/vendor-suzanne-extremes.mjs",
      "src/content/suzanne-airplane.json", "scripts/vendor-suzanne-airplane.mjs", "scripts/fixtures/suzanne-airplane/spline.txt",
    ];
    for (const file of scoped) {
      const plan = selectVerification([file]);
      assert.equal(plan.mode, "targeted", file);
      assert.equal(plan.deploy, true, file);
      assert.deepEqual(new Set(names(plan)), new Set([
        "ballz-2011", "native-gameplay", "native-gameplay-lifecycle", "native-gameplay-arduino-intro", "native-gameplay-arduino-effects", "native-gameplay-arduino-contacts", "native-gameplay-suzanne-contacts",
        "blender-gates", "archive-host-recovery", "studio-simple", "my-creations", "roundtrip",
        "standalone", "product-assets", "asset-guard",
      ]));
    }
    for (const file of ["src/agent-world-runtime.ts", "src/platform-host.ts", "src/platform-editor.ts", "scripts/product-assets.mjs"]) {
      assert.equal(selectVerification([...scoped, file]).mode, "full", file);
    }
  });
  it("covers every Device Lab composition and keeps shared runtime, input and deployment outside its isolated rule", () => {
    assert.equal(selectVerification(["public/assets/ports/device-lab-v2.json"]).mode, "targeted");
    assert.equal(selectVerification(["public/assets/ports/device-lab-v3.json"]).mode, "full");
    assert.equal(selectVerification(["docs/revival-status.json"]).mode, "static");
    assert.equal(selectVerification(["docs/revival-status.json"]).deploy, false);
    for (const file of ["src/device-lab-app.ts", "src/device-lab-scene.ts", "src/device-lab-unity-app.ts", "src/device-lab-unity-scene.ts", "src/device-lab-unity-bindings.ts", "src/device-lab.css", "public/assets/ports/unity-device-scenes.json", "scripts/vendor-unity-devices.mjs", "scripts/fixtures/unity-devices/SerialComm.unity"]) {
      const plan = selectVerification([file]); assert.equal(plan.mode, "targeted", file); assert.equal(plan.deploy, true);
      assert.deepEqual(new Set(names(plan)), new Set(["device-lab", "device-lab-unity", "device-lab-unity-lifecycle", "studio-simple", "my-creations", "roundtrip", "standalone", "product-assets", "asset-guard"]));
    }
    for (const file of ["src/device-lab-input.ts", "src/input-device-lab.ts", "src/device-lab-unclassified.ts", "src/agent-world-runtime.ts", "src/platform-host.ts", "src/main.ts", "scripts/product-assets.mjs"]) assert.equal(selectVerification(["src/device-lab-unity-app.ts", file]).mode, "full", file);
    const storage = names(selectVerification(["server/scene-document.mjs"]));
    assert.ok(storage.every(name => names(selectVerification(["src/device-lab-unity-app.ts", "server/scene-document.mjs"])).includes(name)), "existing storage coverage must remain in the union");
  });
  it("covers ZombieKiller's isolated UI and keeps shared hunt and camera behavior on the full gate", () => {
    for (const file of ["src/zombiekiller-app.ts", "src/zombiekiller.css"]) {
      const plan = selectVerification([file]);
      assert.equal(plan.mode, "targeted"); assert.equal(plan.deploy, true);
      for (const check of ["zombiekiller", "zombiekiller-lifecycle", "studio-simple", "my-creations", "roundtrip", "standalone", "product-assets", "asset-guard"]) assert.ok(names(plan).includes(check));
    }
    for (const shared of ["src/zombiekiller-scene.ts", "src/agent-world-hunt.ts", "src/hunt-controls.ts", "src/platform-host.ts", "src/agent-world-runtime.ts", "src/main.ts"]) {
      assert.equal(selectVerification(["src/zombiekiller-app.ts", shared]).mode, "full");
    }
  });
  it("covers CubZ's authored menu, all keys and Studio handoff without narrowing shared runtime changes", () => {
    for (const file of ["src/cubz-menu-app.ts", "src/cubz-menu-scene.ts", "src/cubz-menu-buttons.ts", "src/cubz-menu.css"]) {
      const plan = selectVerification([file]);
      assert.equal(plan.mode, "targeted"); assert.equal(plan.deploy, true);
      for (const check of ["cubz-menu", "cubz-buttons", "cubz-studio-framing", "cubx-atmel", "studio-simple", "my-creations", "roundtrip", "standalone", "product-assets", "asset-guard"]) assert.ok(names(plan).includes(check));
    }
    for (const shared of ["src/agent-world-runtime.ts", "src/agent-world-motion.ts", "src/platform-host.ts", "src/platform-editor.ts", "src/visible-scene-bounds.ts", "src/main.ts", "src/cubz-unclassified.ts"]) {
      assert.equal(selectVerification(["src/cubz-menu-buttons.ts", shared]).mode, "full");
    }
    assert.equal(selectVerification(["scripts/audit-cubz-buttons.mjs"]).mode, "static");
  });
  it("covers the isolated NACRE mission without narrowing shared XR or audio changes", () => {
    for (const file of ["src/quest3-scene.ts", "src/quest3-showcase.ts", "src/quest3-showcase.css", "src/nacre-mission.ts", "src/nacre-diagnostics.ts", "public/assets/quest3/audio/reactor-loop.wav"]) {
      const plan = selectVerification([file]);
      assert.equal(plan.mode, "targeted", file);
      assert.equal(plan.deploy, true, file);
      assert.deepEqual(names(plan), ["quest3", "quest3-controls", "quest3-diagnostics", "standalone", "product-assets", "asset-guard"], file);
    }
    for (const file of ["scripts/build-quest3-assets.mjs", "scripts/build-nacre-audio.mjs"]) {
      const plan = selectVerification([file]);
      assert.equal(plan.deploy, false);
      assert.deepEqual(names(plan), ["quest3", "product-assets"]);
    }
    for (const file of ["src/xr/platform-vr.ts", "src/agent-world-audio.ts", "src/agent-world-runtime.ts"]) {
      assert.equal(selectVerification(["src/nacre-mission.ts", file]).mode, "full");
    }
  });

  it("checks Ballsy's isolated page and keeps shared rendering and build configuration conservative", () => {
    const page = selectVerification(["ballsy.html", "src/ballsy-main.ts", "src/ballsy-input.ts", "src/ballsy-scene.ts", "src/ballsy.css"]);
    assert.equal(page.mode, "targeted");
    assert.equal(page.deploy, true);
    assert.deepEqual(names(page), ["ballsy-setup", "ballsy-entrypoints", "ballsy-camera-finish", "ballsy-contact-visual", "ballsy-shared-vr", "ballsy-giant", "ballsy-volcano", "ballsy", "standalone", "product-assets", "asset-guard"]);
    const cameraFinish = page.smokes.find(smoke => smoke.name === "ballsy-camera-finish");
    assert.equal(cameraFinish.localOnly, true);
    assert.ok(verificationExecution(page.smokes).local.includes(cameraFinish));
    assert.deepEqual(names(selectVerification(["scripts/fixtures/ballsy-race-pilot.mjs"])), ["ballsy-camera-finish"]);
    const sharedVr = page.smokes.find(smoke => smoke.name === "ballsy-shared-vr");
    assert.equal(sharedVr.localOnly, true);
    assert.equal(sharedVr.script, "scripts/smoke-ballsy-shared-vr-product.mjs");
    assert.ok(verificationExecution(page.smokes).local.includes(sharedVr));
    for (const file of ["ballsy-giant.html", "src/ballsy-giant.css"]) assert.deepEqual(names(selectVerification([file])), names(page));
    const relay = selectVerification(["scripts/serve-ballsy.mjs"]);
    assert.equal(relay.deploy, false);
    assert.deepEqual(names(relay), ["ballsy-shared-vr", "ballsy-giant"]);
    for (const file of ["server/ballsy-rooms.mjs", "server/ballsy-protocol.mjs", "server/ballsy-route.mjs", "server/ballsy-protocol.d.mts"]) {
      const shippedRelay = selectVerification([file]);
      assert.equal(shippedRelay.deploy, true);
      assert.deepEqual(new Set(names(shippedRelay)), new Set([...names(page), "store-auth", "live-sessions-security"]));
    }
    assert.equal(selectVerification(["src/platform-host.ts"]).mode, "full");
    assert.equal(selectVerification(["vite.config.ts"]).mode, "full");
    assert.equal(selectVerification(["docs/BALLSY_ROADMAP.md"]).deploy, false);
  });

  it("ships the Cyber Race page with its own smoke and keeps its local tools off the site", () => {
    const page = selectVerification(["cyber-race.html", "src/cyber-race/main.ts", "src/cyber-race/world.ts", "src/cyber-race/story.ts"]);
    assert.equal(page.mode, "targeted");
    assert.equal(page.deploy, true);
    assert.ok(names(page).includes("cyber-race"));
    const tools = selectVerification(["scripts/package-cyber-race.mjs", "scripts/extract-cyber-race-film.mjs", "scripts/install-cyber-race-gamx.mjs", "scripts/gamx/Start-CyberRace.ps1", "docs/CYBER_RACE.md"]);
    assert.equal(tools.mode, "static");
    assert.equal(tools.deploy, false);
    assert.deepEqual(names(tools), []);
    // A neighbouring file is not swept into either rule.
    assert.equal(selectVerification(["src/cyber-racer.ts"]).mode, "full");
  });

  it("reruns every slime journey for a shared module, and only a page's own for its markup", () => {
    const baseline = names(selectVerification(["slime-lab.html"])).filter((name) => !name.startsWith("slime-"));
    const slime = (files) => names(selectVerification(files)).filter((name) => name.startsWith("slime-"));
    for (const module of ["src/slime-lab/main.ts", "src/slime-lab/round.ts", "src/slime-lab/season.ts", "src/slime-lab/clearing.ts", "src/slime-lab/lesson.ts", "src/slime-lab/school.ts", "src/slime-lab/lists.ts", "src/slime-lab/constellations.ts", "src/slime-lab/starsky.ts", "src/slime-lab/recap.ts", "src/slime-lab/traits.ts", "src/slime-lab/weather.ts", "src/slime-lab/emblems.ts"]) {
      const plan = selectVerification([module]);
      assert.deepEqual([plan.mode, plan.deploy], ["targeted", true]);
      assert.deepEqual(slime([module]), ["slime-lab", "slime-game", "slime-lesson", "slime-subjects", "slime-nights"], module);
      assert.deepEqual(names(plan).filter((name) => !name.startsWith("slime-")), baseline, "and nothing else than the baseline");
    }
    assert.deepEqual(slime(["slime-lab.html"]), ["slime-lab"]);
    assert.deepEqual(slime(["slime-et-marmottes.html"]), ["slime-game", "slime-lesson", "slime-subjects", "slime-nights"]);
    assert.equal(selectVerification(["slime-et-marmottes.html"]).deploy, true);
    assert.deepEqual(slime(["scripts/smoke-slime-game.mjs"]), ["slime-game"]);
    assert.deepEqual(slime(["scripts/smoke-slime-lesson.mjs"]), ["slime-lesson"]);
    assert.deepEqual(slime(["scripts/smoke-slime-subjects.mjs"]), ["slime-subjects"]);
    assert.deepEqual(slime(["scripts/smoke-slime-nights.mjs"]), ["slime-nights"]);
    const words = selectVerification(["docs/SLIME_GAME.md", "docs/SLIME_LAB.md", "docs/SLIME_LISTS_REVIEW.md", "test/slime-lab-season.test.mjs", "test/slime-lab-stones.test.mjs", "test/slime-lab-lesson.test.mjs", "test/slime-lab-classroom.test.mjs", "test/slime-lab-subjects.test.mjs", "test/slime-lab-lists.test.mjs", "test/slime-lab-constellations.test.mjs", "test/slime-lab-traits.test.mjs"]);
    assert.deepEqual([words.mode, words.deploy], ["static", false]);
  });

  it("runs no 3D checks and does not deploy documentation or verification tooling", () => {
    const plan = selectVerification(["README.md", "docs/CI_PERFORMANCE.md", "CLAUDE.md", "test/README.md", "test/verify-impact.test.mjs", "scripts/verify.mjs", "scripts/verify-impact.mjs", "scripts/with-verify-lock.mjs", "scripts/plan-verification.mjs", ".github/workflows/ci.yml"]);
    assert.equal(plan.mode, "static");
    assert.equal(plan.deploy, false);
    assert.deepEqual(names(plan), []);
    assert.deepEqual(verificationExecution(plan.smokes), { hosted: [], local: [] });
    const options = resolveVerifyOptions(["--checks=none"], {});
    assert.deepEqual(options.smokes, []);
    assert.equal(options.noBuild, false);
    assert.equal(options.fullRelease, false);
  });

  it("keeps the headless world service off the site, checked by Node tests and the island journeys", () => {
    const plan = selectVerification(["world-service/island-world.ts", "world-service/living-island.ts", "world-service/server.mjs", "world-service/world.toml", "vite.world-service.config.ts"]);
    assert.equal(plan.deploy, false);
    assert.deepEqual(names(plan), ["island-recording-lifecycle", "island-world", "island-living"]);
    assert.ok(names(selectVerification(["src/island-world-feed.ts"])).includes("island-world"), "the viewer's adapter selects it too");
    assert.ok(names(selectVerification(["src/island-world-feed.ts"])).includes("island-living"), "and the living island's journey");
    // The runtime it bundles is shared with the site and keeps its own rule.
    assert.equal(selectVerification(["world-service/island-world.ts", "src/agent-world-runtime.ts"]).mode, "full");
    assert.equal(selectVerification(["src/world-service.ts"]).mode, "full");
  });

  it("checks arrival guidance without testing every game or the collaboration system", () => {
    const plan = selectVerification(["src/kidx-mission-guide.ts"]);
    assert.equal(plan.mode, "targeted");
    assert.equal(plan.deploy, true);
    assert.deepEqual(new Set(names(plan)), new Set(["kidx-guidance-arrival", "kidx-guidance-attempt", "kidx-guidance-laboratory", "standalone", "product-assets", "asset-guard"]));
  });

  it("limits broad KidX changes to KidX and the short integration checks", () => {
    const plan = selectVerification(["src/kidx-app.css", "src/ev3-mission-strip.ts", "public/assets/kidx/first-drive-mat.svg"]);
    assert.ok(names(plan).includes("kidx-interactive-program"));
    assert.ok(names(plan).includes("ev3-program-layout-compact"));
    assert.ok(!names(plan).includes("live-sessions-browser"));
    assert.ok(!names(plan).includes("world1"));
    assert.equal(plan.mode, "targeted");
  });

  it("targets voice contracts, corrected scene speech and Family for LLMx transport changes", () => {
    for (const file of ["src/llmx-conversation.ts", "src/llmx-conversation-client.ts", "src/llmx-audio.ts", "src/llmx-speech-queue.ts", "src/llmx-transport.ts", "scripts/llmx-server.mjs", "scripts/serve-llmx.mjs", "server/llmx-target.mjs", "server/llmx-target.d.mts"]) {
      const plan = selectVerification([file]);
      assert.equal(plan.mode, "targeted", file);
      assert.equal(plan.deploy, true, file);
      assert.deepEqual(new Set(names(plan)), new Set(["llmx-conversation-session", "llmx-conversation-turns", "llmx-conversation-replay", "llmx-creation-actions", "llmx-creation-family", "llmx-world", "llmx", "standalone", "product-assets", "asset-guard"]), file);
    }
  });

  it("covers every room journey and the face's native-world consumers for LLMx-only edits", () => {
    for (const file of ["src/llmx-app.ts", "src/llmx.css", "src/llmx-face-pose.ts", "src/llmx-face-forge.json", "src/llmx-face-finish.ts", "src/agent-world-face.ts", "src/llmx-preview.ts", "llmx-preview.html"]) {
      const plan = selectVerification([file]);
      assert.equal(plan.mode, "targeted", file);
      for (const smoke of VERIFY_SMOKES.filter(smoke => smoke.name === 'llmx' || smoke.name.startsWith('llmx-'))) assert.ok(names(plan).includes(smoke.name), file + ': ' + smoke.name);
      for (const name of ["agent-mcp", "scene-command-validation", "roundtrip", "standalone", "product-assets", "asset-guard"]) assert.ok(names(plan).includes(name), file + ': ' + name);
      assert.ok(!names(plan).includes("live-sessions-browser"), file);
      assert.ok(!names(plan).includes("ballz"), file);
    }
    assert.equal(selectVerification(["src/llmx-audio.ts", "src/platform-host.ts"]).mode, "full");
    assert.equal(selectVerification(["src/llmx-face-pose.ts", "package-lock.json"]).mode, "full");
  });

  it("unions mixed changes and includes collaboration only when that area changed", () => {
    const plan = selectVerification(["src/ballz-play.ts", "server/live-sessions.mjs"]);
    assert.ok(names(plan).includes("ballz"));
    assert.ok(names(plan).includes("live-sessions-browser"));
    assert.ok(!names(plan).includes("kidx-guidance-arrival"));
    assert.equal(new Set(names(plan)).size, plan.smokes.length);
  });

  it("runs the complete suite for shared engine, dependencies and unclassified executable files", () => {
    for (const file of ["src/platform-host.ts", "src/platform-theme.ts", "src/agent-world-runtime.ts", "package-lock.json", "vite.config.ts", "scripts/smoke-harness.mjs", "src/new-shared-module.ts"]) {
      const plan = selectVerification(["README.md", file]);
      assert.equal(plan.mode, "full", file);
      assert.deepEqual(plan.smokes, VERIFY_SMOKES, file);
    }
    assert.deepEqual(selectVerification(["README.md"], { full: true }).smokes, VERIFY_SMOKES);
  });

  it("reruns a changed smoke itself without deploying test-only changes", () => {
    const plan = selectVerification(["scripts/smoke-kidx-guidance.mjs"]);
    assert.deepEqual(names(plan), ["kidx-guidance-arrival", "kidx-guidance-attempt", "kidx-guidance-laboratory"]);
    assert.equal(plan.deploy, false);
    assert.deepEqual(names(selectVerification(["scripts/smoke-kidx-guidance-arrival.mjs"])), ["kidx-guidance-arrival"]);
    const ev3 = selectVerification(["scripts/smoke-ev3-lab.mjs"]);
    assert.deepEqual(names(ev3), ["ev3-lab-scene", "ev3-lab-drive", "ev3-lab-program"]);
    assert.equal(ev3.deploy, false);
    assert.deepEqual(names(selectVerification(["scripts/smoke-ev3-lab-drive.mjs"])), ["ev3-lab-drive"]);
    const debrief = selectVerification(["scripts/smoke-kidx-debrief.mjs"]);
    assert.deepEqual(names(debrief), ["kidx-debrief-review", "kidx-debrief-turns", "kidx-debrief-outcomes"]);
    assert.equal(debrief.deploy, false);
    const node = verificationExecution(selectVerification(["scripts/smoke-results.mjs"]).smokes);
    assert.deepEqual(node.hosted.map(smoke => smoke.name), ["results"]);
    assert.deepEqual(node.local, []);
  });

  it("requires the integration checks for deployment config changes", () => {
    const plan = selectVerification([".github/workflows/deploy.yml"]);
    assert.equal(plan.deploy, true);
    assert.ok(names(plan).includes("standalone"));
    assert.ok(!names(plan).includes("live-sessions-browser"));
    const http = selectVerification(['scripts/smoke-live-release.mjs']);
    assert.equal(http.mode, 'targeted');
    assert.equal(http.deploy, true);
    assert.deepEqual(verificationExecution(http.smokes).hosted.map(smoke => smoke.name), ['product-assets', 'asset-guard']);
  });

  it("reruns every LLMx creation scenario for their shared helper and only the changed wrapper otherwise", () => {
    const checks = ["llmx-creation-actions", "llmx-creation-math", "llmx-creation-library", "llmx-creation-family"];
    const shared = selectVerification(["scripts/smoke-llmx-creation.mjs"]);
    assert.equal(shared.mode, "targeted");
    assert.equal(shared.deploy, false);
    assert.deepEqual(names(shared), checks);
    for (const check of checks) {
      const wrapper = selectVerification([`scripts/smoke-${check}.mjs`]);
      assert.deepEqual(names(wrapper), [check]);
      assert.equal(wrapper.deploy, false);
      assert.deepEqual(names(selectVerification(["scripts/smoke-llmx-creation.mjs", `scripts/smoke-${check}.mjs`])), checks);
    }
    assert.deepEqual(resolveVerifyOptions([`--checks=${checks.join(",")}`], {}).smokes, shared.smokes);
  });

  it("reruns every conversation scenario when its shared controller fixture changes", () => {
    const checks = ["llmx-conversation-session", "llmx-conversation-turns", "llmx-conversation-replay"];
    assert.deepEqual(names(selectVerification(["scripts/smoke-llmx-conversation.mjs"])), checks);
    for (const check of checks) {
      assert.deepEqual(names(selectVerification([`scripts/smoke-${check}.mjs`])), [check]);
    }
    assert.deepEqual(resolveVerifyOptions([`--checks=${checks.join(",")}`], {}).smokes.map(smoke => smoke.name), checks);
  });

  it("retains every selected check in exactly one execution location and preserves real runner arguments", () => {
    for (const files of [[], ["README.md"], ["src/kidx-mission-guide.ts"], ["src/kidx-app.ts"], ["src/platform-host.ts"]]) {
      const plan = selectVerification(files);
      const execution = verificationExecution(plan.smokes);
      const executed = [execution.hosted, execution.local].flatMap(checks =>
        resolveVerifyOptions([`--checks=${checks.map(smoke => smoke.name).join(',') || 'none'}`], {}).smokes);
      assert.deepEqual(new Set(executed), new Set(plan.smokes));
      assert.equal(executed.length, plan.smokes.length);
    }
  });

  it("keeps full/unknown selections browser-free on GitHub while retaining their visual coverage locally", () => {
    const full = verificationExecution(selectVerification(['src/platform-host.ts']).smokes);
    assert.deepEqual(new Set(full.hosted.map(smoke => smoke.name)), new Set([
      'scene-command-validation', 'product-assets', 'asset-guard', 'previews',
      'store-auth', 'live-sessions', 'live-sessions-security', 'live-undo', 'results', 'dna',
    ]));
    for (const name of ['llmx', 'llmx-creation-family', 'live-sessions-browser', 'great-slide']) {
      assert.ok(full.local.some(smoke => smoke.name === name));
    }
    assert.deepEqual(verificationExecution([{ name: 'future-visual-check' }]).hosted, []);
    for (const workflow of ['ci', 'deploy']) {
      const source = readFileSync(new URL(`../.github/workflows/${workflow}.yml`, import.meta.url), 'utf8');
      assert.doesNotMatch(source, /playwright install|fromJSON\(needs.plan.outputs.matrix\)|max-parallel:/);
    }
  });

  it("rejects misspelled check lists and conflicting filters before any check runs", () => {
    for (const value of ["", "none,standalone", "kidx-guidanc", "standalone,", "standalone,unknown"]) {
      assert.throws(() => resolveVerifyOptions([`--checks=${value}`], {}), /--checks/);
    }
    for (const other of ["--shard=1/4", "--tier=apps", "--base=https://example.com"]) {
      assert.throws(() => resolveVerifyOptions(["--checks=kidx-guidance-arrival", other], {}), /cannot be combined/);
    }
  });
});

describe("production comparison baseline", () => {
  it("ignores successful docs-only workflows, failures, other branches and non-ancestors", async () => {
    const sha = (digit) => digit.repeat(40);
    const runs = [
      { id: 6, head_sha: sha("6"), head_branch: "main", conclusion: "success" },
      { id: 5, head_sha: sha("5"), head_branch: "main", conclusion: "success" },
      { id: 4, head_sha: sha("4"), head_branch: "main", conclusion: "failure" },
      { id: 3, head_sha: sha("3"), head_branch: "feature", conclusion: "success" },
      { id: 2, head_sha: sha("2"), head_branch: "main", conclusion: "success" },
      { id: 1, head_sha: sha("1"), head_branch: "main", conclusion: "success" },
    ];
    const requests = [];
    const result = await findDeploymentBase({ runId: 6, ancestor: (value) => value !== sha("2"), request: async (url) => {
      requests.push(url);
      if (url.startsWith("/actions/workflows")) return { workflow_runs: runs };
      if (url.includes("/5/")) return { jobs: [{ name: "deploy", conclusion: "skipped" }] };
      assert.ok(url.includes("/1/"), "only a prior real deployment may be selected");
      return { jobs: [{ name: "deploy", conclusion: "success" }] };
    } });
    assert.equal(result, sha("1"));
    assert.equal(requests.length, 3);
  });

  it("returns no baseline when none of the recent successful workflows activated production", async () => {
    const base = await findDeploymentBase({ runId: 2, ancestor: () => true, request: async (url) => url.startsWith("/actions/workflows")
      ? { workflow_runs: [{ id: 1, head_sha: "a".repeat(40), head_branch: "main", conclusion: "success" }] }
      : { jobs: [{ name: "deploy", conclusion: "skipped" }] } });
    assert.equal(base, null);
  });

  it("includes both sides of renames and all accumulated commits since the baseline", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "graphysx-impact-"));
    const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    try {
      git("init"); git("config", "user.name", "Impact test"); git("config", "user.email", "impact@example.invalid");
      mkdirSync(path.join(dir, "src")); mkdirSync(path.join(dir, "docs"));
      writeFileSync(path.join(dir, "src/platform-host.ts"), "original\n");
      git("add", "."); git("commit", "-m", "baseline");
      const base = git("rev-parse", "HEAD");
      git("mv", "src/platform-host.ts", "docs/moved.md"); git("commit", "-m", "unshipped change");
      writeFileSync(path.join(dir, "README.md"), "later docs\n");
      git("add", "README.md"); git("commit", "-m", "later change");
      const head = git("rev-parse", "HEAD");
      const moduleUrl = new URL("../scripts/plan-verification.mjs", import.meta.url).href;
      const output = execFileSync(process.execPath, ["--input-type=module", "-e", `import { changedFilesSince } from ${JSON.stringify(moduleUrl)}; console.log(JSON.stringify(changedFilesSince(${JSON.stringify(base)}, ${JSON.stringify(head)})));`], { cwd: dir, encoding: "utf8" });
      const files = JSON.parse(output);
      assert.deepEqual(new Set(files), new Set(["src/platform-host.ts", "docs/moved.md", "README.md"]));
      assert.equal(selectVerification(files).mode, "full");
    } finally {
      assert.equal(path.dirname(path.resolve(dir)), path.resolve(tmpdir()));
      assert.match(path.basename(dir), /^graphysx-impact-/);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
