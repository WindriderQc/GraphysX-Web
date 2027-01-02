import { VERIFY_SMOKES } from "./verify-manifest.mjs";

const KIDX = VERIFY_SMOKES.filter((s) => /^(ev3-|kidx-)/.test(s.name)).map((s) => s.name);
const STORE = VERIFY_SMOKES.filter((s) => s.tier === "deep" && s.name !== "top20").map((s) => s.name);
const GAMES = ["ballz", "games", "archive-cup", "archive-levels", "spiral", "world1", "great-slide", "map1", "level1-2011", "suzanne-machinery", "suzanne1", "suzanne2", "level3", "ballz18-sky"];
const BASELINE = ["standalone", "product-assets", "asset-guard"];
const NODE_ONLY = new Set(["scene-command-validation", "product-assets", "asset-guard", "previews", "store-auth", "live-sessions", "live-sessions-security", "live-undo", "results", "dna"]);

function family(...prefixes) {
  return prefixes.flatMap((prefix) => {
    const checks = VERIFY_SMOKES.filter((smoke) => smoke.name === prefix || smoke.name.startsWith(`${prefix}-`)).map((smoke) => smoke.name);
    if (!checks.length) throw new Error(`Unknown impact family: ${prefix}`);
    return checks;
  });
}

// Narrow rules precede family rules. Unknown executable/shared files select the full
// suite. This is an explicit coverage map, not a guess based on import reachability.
const RULES = [
  // The revival records are documentation read by Node audit contracts.
  { match: /^docs\/revival-(?:census|status)\.json$/, checks: [], label: "documented revival inventory (Node audit contracts)", deploy: false },
  { match: /^(?:(?!(?:src|public)\/).+\.md|test\/.*\.test\.mjs|\.gitignore|\.gitattributes)$/, checks: [], label: "documentation or Node tests", deploy: false },
  { match: /^scripts\/(?:verify(?:-[\w-]+)?|with-verify-lock|plan-verification|counts)\.(?:mjs|json)$/, checks: [], label: "verification tooling", deploy: false },
  // The headless world service is a Node program built by its own Vite config; it is not part
  // of the published site and its contract is test/world-service.test.mjs. The island viewer
  // reads its stream, replay and images, so the island-world and island-living journeys check
  // it locally. Changes to the shared runtime it bundles still select their own (full) rules.
  { match: /^(?:world-service\/|vite\.world-service\.config\.ts$)/, checks: ["island-world", "island-living", "island-recording-lifecycle"], label: "headless world service (Node tests and the island journeys, not published)", deploy: false },
  { match: /^\.github\/workflows\/(?:ci|staging)\.yml$/, checks: [], label: "CI configuration", deploy: false },
  // Cyber Race is a standalone page with its own renderer, outside the shared runtime but
  // published beside the product at /cyber-race.html. Its files select its own smoke and
  // deploy; its local packaging tools (Playnite/GamX, film clips) never reach the site.
  { match: /^(?:cyber-race\.html|src\/cyber-race\/[\w-]+\.ts)$/, checks: ["cyber-race"], label: "Cyber Race page (published at /cyber-race.html)", deploy: true },
  // The Math Lab page (math-lab.html) and its block reader, a port of AgentX's parser. The stage
  // it draws with keeps the broad LLMx rule; the grammar (math-expression.ts) stays a shared file.
  { match: /^(?:math-lab\.html|src\/math-(?:block|lab-[\w-]+)\.(?:ts|css)|src\/math-lab\.css)$/, checks: ["math-lab"], label: "Math Lab page (published at /math-lab.html)", deploy: true },
  // Nestor VR: the AgentX station, a standalone WebXR page published at /station.html.
  { match: /^(?:station\.html|src\/station\/[\w-]+\.ts)$/, checks: ["station"], label: "Nestor VR station page (published at /station.html)", deploy: true },
  // Slime lab (bare-hand throws and a slingshot) and the game built on it, Slime et Marmottes: two
  // standalone WebXR pages over the same modules, published at /slime-lab.html and
  // /slime-et-marmottes.html. A module reruns both journeys; a page's own markup only its own.
  { match: /^slime-lab\.html$/, checks: ["slime-lab"], label: "Slime lab page (published at /slime-lab.html)", deploy: true },
  { match: /^slime-et-marmottes\.html$/, checks: ["slime-game", "slime-lesson", "slime-subjects", "slime-nights"], label: "Slime et Marmottes page (published at /slime-et-marmottes.html)", deploy: true },
  { match: /^src\/slime-lab\/[\w-]+\.ts$/, checks: ["slime-lab", "slime-game", "slime-lesson", "slime-subjects", "slime-nights"], label: "Slime lab modules (shared by /slime-lab.html and /slime-et-marmottes.html)", deploy: true },
  { match: /^(?:ballsy(?:-giant)?\.html|src\/ballsy-[\w-]+\.(?:ts|css)|src\/ballsy\.css)$/, checks: ["ballsy", "ballsy-volcano", "ballsy-giant", "ballsy-setup", "ballsy-entrypoints", "ballsy-camera-finish", "ballsy-contact-visual", "ballsy-shared-vr"], label: "Ballsy local two-player course", deploy: true },
  { match: /^scripts\/fixtures\/ballsy-race-pilot\.mjs$/, checks: ["ballsy-camera-finish"], label: "Ballsy physical race QA driver", deploy: false },
  { match: /^scripts\/(?:(?:package-cyber-race|extract-cyber-race-film|install-cyber-race-gamx)\.mjs|gamx\/[\w-]+\.ps1)$/, checks: [], label: "Cyber Race local packaging tools", deploy: false },
  { match: /^(?:src\/(?:quest3-(?:showcase|scene)\.ts|quest3-showcase\.css|nacre-(?:mission|diagnostics)\.ts)|public\/assets\/quest3\/)/, checks: family("quest3"), label: "NACRE scene and mission", deploy: true },
  { match: /^scripts\/(?:build-quest3-assets|build-nacre-audio)\.mjs$/, checks: ["quest3", "product-assets"], label: "NACRE offline asset generators", deploy: false },
  { match: /^scripts\/smoke-release-continuity\.mjs$/, checks: [], label: "manual two-build browser smoke", deploy: false },
  { match: /^(?:\.github\/workflows\/deploy\.yml|scripts\/(?:prepare-release-assets|write-release-metadata|smoke-live-release)\.mjs|ops\/)/, checks: BASELINE, label: "deployment configuration", deploy: true },
  // Conversation changes affect opening/replay, corrected scene speech and profile
  // switching. The native renderer/host, schema and dependencies keep their broad rules.
  { match: /^(?:src\/llmx-(?:audio|conversation(?:-client)?|speech-queue|transport)\.ts|scripts\/(?:llmx-server|serve-llmx)\.mjs|server\/llmx-target\.(?:mjs|d\.mts))$/, checks: [...family("llmx-conversation"), "llmx-creation-actions", "llmx-creation-family", "llmx-world", "llmx"], label: "LLMx conversation and voice transport", deploy: true },
  // The face asset/pose/finish are also consumed by agent-world-face.ts, so include
  // native-world round trips and the external-agent journey, not only the room UI.
  { match: /^(?:src\/(?:llmx[-.]|agent-world-face\.ts$)|llmx-preview\.html$)/, checks: [...family("llmx"), "agent-mcp", "scene-command-validation", "roundtrip"], label: "LLMx room and voxel face", deploy: true },
  { match: /^src\/ballz18-(?:app|scene|contacts)\.ts$/, checks: [...family("ballz18"), "native-gameplay", "studio-simple", "roundtrip"], label: "Unity Level01 contacts, both routes and Studio persistence", deploy: true },
  { match: /^src\/kidx-mission-guide\.ts$/, checks: family("kidx-guidance"), label: "KidX arrival guidance", deploy: true },
  { match: /^src\/kidx-(?:pdf-reader|library|document-catalog)\.(?:ts|json)$/, checks: family("kidx-workshop"), label: "KidX documents", deploy: true },
  { match: /^src\/kidx-code(?:-lab)?\.ts$/, checks: family("kidx-interactive", "kidx-challenges", "kidx-guidance"), label: "KidX code laboratory", deploy: true },
  { match: /^(?:src\/(?:kidx-|ev3-)|public\/assets\/kidx\/|scripts\/kidx-)/, checks: KIDX, label: "KidX workshop", deploy: true },
  { match: /^src\/island[-.]/, checks: family("island"), label: "Clawblox island viewer", deploy: true },
  { match: /^(?:src\/archive-shadow-room2-scene\.ts|src\/content\/shadow-room2\.json|scripts\/vendor-shadow-room2\.mjs)$/, checks: ["archive-host-recovery", "meshlight", "studio-simple", "roundtrip"], label: "Room2 source composition and Studio", deploy: true },
  { match: /^(?:src\/(?:impreza-(?:app|scene)\.ts|impreza\.css|racinx-link\.ts|motor-park\.ts|content\/motor-park\.json)|public\/assets\/(?:ports\/archive-park-|vehicles\/park-v1-))/, checks: ["motor-park", "impreza", "studio-simple", "roundtrip", "product-assets"], label: "Impreza and archive driving compositions", deploy: true },
  // CubZ owns only its authored document and application surface. Its ordinary v2
  // runtime, host and motion sampler retain the full-suite fallback below.
  { match: /^src\/(?:cubx-workshop(?:-(?:app|scene))?\.(?:ts|css)|content\/cubx-font\.json)$/, checks: ["cubx-workshop", "cubx-atmel", "studio-simple", "roundtrip"], label: "CubX native animation and lettering workshop", deploy: true },
  { match: /^src\/(?:cubz-menu(?:-(?:app|scene|buttons))?\.(?:ts|css)|content\/cubz-button-references\.json)$/, checks: ["cubz-menu", "cubz-buttons", "cubz-studio-framing", "cubx-atmel", "cubx-workshop", "studio-simple", "my-creations", "roundtrip"], label: "CubZ authored mechanical menu and Studio handoff", deploy: true },
  { match: /^scripts\/(?:audit-cubz-buttons|vendor-cubz-button-references)\.mjs$/, checks: [], label: "read-only CubZ source verification and export", deploy: false },
  { match: /^scripts\/audit-atmel-rtc\.mjs$/, checks: [], label: "read-only Atmel firmware verification", deploy: false },
  { match: /^scripts\/audit-scene3d-layouts\.mjs$/, checks: [], label: "read-only Scene3D layout verification", deploy: false },
  { match: /^scripts\/audit-world1-gate-hosts\.mjs$/, checks: [], label: "read-only World1 and BonedGate source verification", deploy: false },
  { match: /^src\/(?:scene3d-race-options\.ts|content\/scene3d-layout-sources\.json)$/, checks: ["scene3d-race-options", "native-gameplay", "roundtrip"], label: "Scene3D authored race options and Studio persistence", deploy: true },
  { match: /^(?:src\/(?:atmel-rtc\.ts|content\/atmel-(?:rtc|io-controls)-source\.json|cubx-atmel-app\.ts)|scripts\/vendor-atmel-io-controls\.mjs|public\/assets\/ports\/atmel-io-(?:open|closed)-v1\.json)$/, checks: ["device-lab", "cubx-atmel", "studio-simple", "roundtrip"], label: "Atmel firmware simulation and archive entry", deploy: true },
  { match: /^(?:src\/archive-xml-worlds-(?:app|scene)\.ts|public\/assets\/ports\/archive-xml-(?:worlds(?:-v2)?|dominus-bush-v1)\.json|scripts\/(?:archive-xml-source|vendor-xml-worlds)\.mjs)$/, checks: [...family("xml-worlds"), "stockroom-scenes", "studio-simple", "my-creations", "roundtrip"], label: "archived XML documents and Studio handoff", deploy: true },
  { match: /^(?:src\/(?:stockroom-scenes\.ts|content\/stockroom-scenes\.json|agent-world-legacy-xml\.ts)|public\/assets\/ports\/stockroom-(?:airplane|boned-gate|piston-trigger|finish-line|suzanne-(?:arena|piston|piston-stand|rotator-cube))-native-v1\.json|scripts\/vendor-stockroom-scenes\.mjs)$/, checks: ["stockroom-scenes", "blender-gates", "scenenet-xml", ...family("xml-worlds"), "studio-simple", "roundtrip", "product-assets"], label: "native StockRoom and BallZ2015 XML, restored poses and movement", deploy: true },
  { match: /^(?:src\/(?:archive-world1-scene\.ts|content\/world1-(?:native-materials|assembly)\.json)|public\/assets\/worlds\/world1-(?:[^/]+-(?:v2|assembly-v1)\.json|materials\/[^/]+)|scripts\/vendor-world1-materials\.mjs)$/, checks: [...family("world1"), "archive-cup", "roundtrip", "product-assets"], label: "native World1 meshes and textures", deploy: true },
  { match: /^(?:src\/archive-gate-studies(?:-app)?\.ts|src\/content\/blender-gate-studies\.json|public\/assets\/ports\/blender-gate-[\w-]+\.json|scripts\/vendor-blender-gates\.py)$/, checks: ["blender-gates", "studio-simple", "roundtrip", "product-assets"], label: "authored Blender gate studies", deploy: true },
  { match: /^scripts\/vendor-archive-alternatives\.mjs$/, checks: [...family("xml-worlds", "native-gameplay"), "product-assets"], label: "archived XML bush and ArduinoGUI relief conversion", deploy: false },
  { match: /^(?:src\/(?:archive-ring-field-app\.ts|ballz2015-(?:course(?:-app)?\.ts|course\.css|records\.ts|host-(?:scene|explorer)\.ts)|content\/ballz-ring-field\.json)|server\/ballz2015-(?:pickup|course|host)\.json)$/, checks: ["ballz-ring-field", "ballz2015-course", "ballz2015-host", "ballz2015-early", "studio-simple", "roundtrip"], label: "recovered BallZ ring placements, course, host pieces and Studio handoff", deploy: true },
  { match: /^(?:src\/(?:ballz2015-early-scene\.ts|content\/ballz2015-early\.json)|public\/assets\/ports\/(?:ballz2015-(?:ref-cube|finish)-native|world1-corridor-native)\.json|scripts\/vendor-ballz2015-early\.mjs)$/, checks: ["ballz2015-early", "ballz2015-host", "product-assets"], label: "earlier BallZ2015 C++ composition and native Corridor", deploy: true },
  { match: /^(?:src\/content\/ballz2015-actors\.json|public\/assets\/ports\/ballz2015-gate1-v1\.json|scripts\/(?:vendor-ballz2015-actors\.mjs|fixtures\/prototypes\/ballz2015-gate-actors-tv3d\.json))$/, checks: ["ballz2015-host", "ballz2015-course", "blender-gates", "world1", "roundtrip", "product-assets"], label: "recovered BallZ2015 actors and native motion evidence", deploy: true },
  { match: /^(?:src\/archive-(?:ballz-tracks-scene|tracks-app|legacy-ballz-hosts)\.ts|src\/content\/legacy-ballz-hosts\.json|public\/assets\/ports\/archive-ballz-(?:level1-ballz2015|tracks-v[23])\.json|scripts\/vendor-(?:ballz2015-level1|atmel-track-assembly|legacy-ballz-hosts)\.mjs)$/, checks: [...family("ballz-tracks"), "roundtrip", "product-assets"], label: "native BallZ track studies and source assemblies", deploy: true },
  { match: /^(?:src\/ballz2015-bigway(?:-panel)?\.ts|scripts\/(?:vendor-ballz2015-bigway\.mjs|fixtures\/prototypes\/bigway-serialization-example\.xml))$/, checks: ["ballz2015-host", "ballz2015-course", "roundtrip"], label: "BigWay formation capture, XML and Studio handoff", deploy: true },
  { match: /^(?:src\/ballz2015-slider\.ts|scripts\/(?:audit-ballz2015-slider\.mjs|probe-ballz2015-slider-(?:newton\.cs|rapier\.mjs)|fixtures\/prototypes\/ballz2015-slider-newton\.json))$/, checks: ["ballz2015-host", "ballz2015-course", "joints", "roundtrip"], label: "BallZ2015 slider contacts and Studio handoff", deploy: true },
  { match: /^src\/arduino-intro-picker\.ts$/, checks: ["native-gameplay-arduino-intro", "revival", "studio-simple", "my-creations", "roundtrip"], label: "ArduinoGUI level picker and Studio handoff", deploy: true },
  { match: /^public\/assets\/ports\/arduino-native\/(?:Metal03_[ABC]_normal\.bmp|metal03-variants-v1\.json)$/, checks: ["native-gameplay-arduino-effects", "product-assets"], label: "ArduinoGUI Level 3 archived relief assets", deploy: true },
  // The native descriptor file is the archived preset adapter. The shared emitter
  // solver and scene validation keep their own coverage rules.
  { match: /^(?:src\/(?:agent-world-native-particles|native-particles-app)\.ts|public\/assets\/ports\/native-particles-v[23]\.json|server\/native-particles-v2\.json|public\/assets\/particles\/native-v2\/(?:clumpy_blurry|flash3)\.png|scripts\/vendor-emitter-animation\.mjs|scripts\/fixtures\/emitter-animation\/(?:(?:clumpy_blurry|flash3)\.dds|sdk-(?:rendered|textures)\.json))$/, checks: [...family("native-particles"), "emitter-animation", "studio-simple", "my-creations", "roundtrip"], label: "archived particle presets, source sprites and Studio handoff", deploy: true },
  // These apps compose ordinary saved entities and use the existing host and motion runtime.
  // Shared physics, editor, camera and asset-packaging changes retain the full fallback.
  { match: /^(?:src\/(?:native-games-(?:app|scene)|ballz-2011-(?:scene|axes)|arduino-native-scene|suzanne-airplane-scene|scene3d-host-scene|scene3d-contacts|scene3d-cubx-scene)\.ts|src\/native-games\.css|src\/content\/(?:suzanne-airplane|suzanne-airframe-faces|scene3d-cubx)\.json|scripts\/vendor-suzanne-(?:airplane|cubx|extremes)\.mjs|scripts\/fixtures\/(?:suzanne-airplane\/[^/]+|suzanne-cubx-motion\.json))$/, checks: ["ballz-2011", ...family("native-gameplay"), "blender-gates", "archive-host-recovery", "studio-simple", "my-creations", "roundtrip"], label: "native game compositions, source evidence and Studio handoff", deploy: true },
  // Device Lab owns only its authored documents, provenance data and application UI.
  // Shared input, runtime, camera host, assets pipeline and main retain the full fallback.
  { match: /^(?:src\/device-lab-(?:app|scene|unity-(?:app|scene|bindings))\.ts|src\/device-lab\.css|public\/assets\/ports\/(?:unity-device-scenes|device-lab(?:-v2)?)\.json|scripts\/vendor-(?:unity-devices|device-lab)\.mjs|scripts\/fixtures\/unity-devices\/[^/]+)$/, checks: [...family("device-lab"), "studio-simple", "my-creations", "roundtrip"], label: "Device Lab compositions, native evidence and Studio handoff", deploy: true },
  // Only the ZombieKiller application surface is isolated here. Its scene, hunt rules,
  // shared camera host and controller helpers keep the conservative full-suite fallback.
  { match: /^src\/(?:zombiekiller-app\.ts|zombiekiller\.css)$/, checks: [...family("zombiekiller"), "studio-simple", "my-creations", "roundtrip"], label: "ZombieKiller application and Studio handoff", deploy: true },
  { match: /^src\/(?:ballz-|archive-ballz-levels\.ts)/, checks: GAMES, label: "BallZ games", deploy: true },
  { match: /^(?:src\/results-client\.ts|server\/results-store\.mjs)$/, checks: ["results", "results-browser"], label: "results", deploy: true },
  { match: /^server\/ballsy-[\w-]+\.(?:mjs|d\.mts)$/, checks: ["ballsy", "ballsy-volcano", "ballsy-giant", "ballsy-setup", "ballsy-entrypoints", "ballsy-camera-finish", "ballsy-contact-visual", "ballsy-shared-vr", "store-auth", "live-sessions-security"], label: "shipped Ballsy relay and command vocabulary", deploy: true },
  { match: /^scripts\/serve-ballsy(?:-[\w-]+)?\.mjs$/, checks: ["ballsy-giant", "ballsy-shared-vr"], label: "local Ballsy preview launcher", deploy: false },
  { match: /^(?:server\/|src\/(?:live-|scene-store-))/, checks: [...STORE, "scene-command-validation", "media"], label: "store and collaboration", deploy: true },
];

export function selectVerification(changedFiles, { full = false } = {}) {
  const selected = new Set();
  const reasons = [];
  let deploy = false;
  for (const original of changedFiles) {
    const file = original.replaceAll("\\", "/");
    const smoke = VERIFY_SMOKES.find((s) => s.script === file);
    if (smoke) {
      selected.add(smoke.name);
      reasons.push({ file, rule: `changed check: ${smoke.name}` });
      continue;
    }
    // Split scenario wrappers import these shared harnesses. A harness change reruns
    // its complete family, while a wrapper-only change still selects just that wrapper.
    const harness = /^scripts\/smoke-(llmx-creation|llmx-conversation|ev3-lab|kidx-(?:missions|workshop|challenges|interactive|guidance|debrief))\.mjs$/.exec(file);
    if (harness) {
      for (const name of family(harness[1])) selected.add(name);
      reasons.push({ file, rule: `changed scenario family: ${harness[1]}` });
      continue;
    }
    const rule = RULES.find((candidate) => candidate.match.test(file));
    reasons.push({ file, rule: rule?.label ?? "shared or unclassified file: full suite" });
    if (!rule) full = true;
    deploy ||= rule?.deploy ?? true;
    for (const name of rule?.checks ?? []) selected.add(name);
  }
  if (deploy) for (const name of BASELINE) selected.add(name);
  for (const name of selected) {
    if (!VERIFY_SMOKES.some((smoke) => smoke.name === name)) throw new Error(`Unknown impact check: ${name}`);
  }
  const smokes = VERIFY_SMOKES.filter((smoke) => full || selected.has(smoke.name));
  return { mode: full ? "full" : smokes.length ? "targeted" : "static", deploy, smokes, reasons };
}

// Hosted CI executes only known Node contracts. Everything else stays in the local
// visual plan, including newly added checks; a full selection never opts into WebGL.
export function verificationExecution(smokes) {
  return {
    hosted: smokes.filter((smoke) => NODE_ONLY.has(smoke.name)),
    local: smokes.filter((smoke) => !NODE_ONLY.has(smoke.name)),
  };
}
