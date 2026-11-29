import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
export const ZOMBIE_ID = "archive-zombiekiller", ZOMBIE_PLAYER = "zombiekiller-player";
export const ZOMBIE_SOURCE = "/assets/ports/archive-zombiekiller.json";
export type ZombieSource = { schema: string; sourceFiles: { path: string; sha256: string; bytes: number }[]; counts: { humans: number; zombies: number }; assets: { url: string; sha256: string }[] };

export function buildZombieKiller(source: ZombieSource): AgentWorldDefinition {
  if (source.schema !== "graphysx.archive-zombiekiller/v1" || source.counts.humans !== 14 || source.counts.zombies !== 10) throw Error("Unexpected ZombieKiller source record");
  const entities: AgentWorldEntityDefinition[] = [];
  const box = (id: string, position: AgentWorldVector3, size: AgentWorldVector3, color: string, ground = false) => {
    entities.push({ id, label: id.replace("zk-", ""), type: "box", transform: { position }, geometry: { width: size[0], height: size[1], depth: size[2] },
      material: { color, roughness: .8, metalness: .12 }, physics: { mode: "static", material: ground ? "ground" : "wall", friction: .75 }, castShadow: true, receiveShadow: true, tags: ["zombiekiller", "prior-web-arena"] });
  };
  box("zk-floor", [0, .05, 0], [28, .22, 28], "#21363b", true);
  box("zk-north", [0, 1.4, -14], [28.5, 2.8, .65], "#354a4b"); box("zk-south", [0, 1.4, 14], [28.5, 2.8, .65], "#354a4b");
  box("zk-west", [-14, 1.4, 0], [.65, 2.8, 28.5], "#354a4b"); box("zk-east", [14, 1.4, 0], [.65, 2.8, 28.5], "#354a4b");
  box("zk-crypt-a", [-7.5, .9, -6], [2.2, 1.8, 2.2], "#876850"); box("zk-crypt-b", [6.5, .9, 5], [2.6, 1.8, 2], "#876850"); box("zk-crypt-c", [8, .9, -8], [1.8, 1.8, 1.8], "#876850");
  for (let line = -12; line <= 12; line += 4) for (const axis of ["x", "z"] as const) entities.push({ id: `zk-grid-${axis}-${line + 12}`, label: "Repère de sol actuel", type: "box", transform: { position: axis === "x" ? [line, .167, 0] : [0, .167, line] }, geometry: { width: axis === "x" ? .018 : 27, height: .012, depth: axis === "x" ? 27 : .018 }, material: { color: "#325657", emissive: "#284e4d", emissiveIntensity: .4 }, tags: ["zombiekiller", "adapted-guidance"] });
  entities.push({ id: ZOMBIE_PLAYER, label: "ZombieKiller · bille physique", type: "sphere", geometry: { radius: .88, radialSegments: 24 }, transform: { position: [0, 1.25, 11] },
    material: { opacity: .02, color: "#fff7e4" }, physics: { mode: "dynamic", material: "ball", mass: 1.7, friction: .8, restitution: .15, linearDamping: .1, angularDamping: .3 },
    steering: { driveMode: "torque", force: 12, angularSpeedCap: 14, jumpImpulse: 8, turnRateDegrees: 180, arrowId: "zk-inner-arrow" }, tags: ["player", "zombiekiller", "adapted-physics-scale"], castShadow: false });
  entities.push({ id: "zk-cage", parentId: ZOMBIE_PLAYER, label: "SuperCage.x · maillage d’origine", type: "model", asset: { id: "archive-suzanne2-super-cage", fitSize: 1.76 }, tags: ["zombiekiller", "native-cpp-model"], castShadow: true });
  entities.push({ id: "zk-inner-arrow", label: "FireArrow800 · visée indépendante", type: "model", asset: { id: "archive-ballfire", fitSize: 1.32 }, transform: { position: [0, 1.25, 11] }, tags: ["zombiekiller", "native-texture", "adapted-tvm-aim-mesh"] });
  const actors: NonNullable<NonNullable<AgentWorldDefinition["rules"]>["hunt"]>["actors"] = [];
  for (let i = 0; i < source.counts.humans + source.counts.zombies; i++) {
    const zombie = i >= source.counts.humans, role = zombie ? "zombie" : "human", id = `zk-${role}-${zombie ? i - source.counts.humans : i}`;
    // Deterministic authored placement is an adaptation. The old arena used random rejection.
    const column = i % 6, row = Math.floor(i / 6), spawn: AgentWorldVector3 = [-10 + column * 4, .55, -10 + row * 5];
    if (Math.hypot(spawn[0] + 7.5, spawn[2] + 6) < 2) spawn[0] += 1.8;
    if (Math.hypot(spawn[0] - 8, spawn[2] + 8) < 2.6) spawn[2] += 2;
    if (Math.hypot(spawn[0] - 6.5, spawn[2] - 5) < 2.5) spawn[0] -= 2;
    actors.push({ id, role, spawn });
    entities.push({ id, label: `${zombie ? "Infecté" : "Humain"} ${zombie ? i - source.counts.humans + 1 : i + 1} · sphère C++`, type: "sphere", geometry: { radius: .34, radialSegments: 16 }, transform: { position: spawn },
      material: { color: "#728fc4", roughness: .55, metalness: .16 }, physics: { mode: "dynamic", mass: .55, friction: .65, restitution: 0, linearDamping: .82, angularDamping: .95 },
      steering: { force: 4.6, speedCap: 3.4, headingDegrees: (i * 137.5) % 360 }, tags: ["zombiekiller", "hunt-actor", `hunt-${role}`, "cpp-sphere-web-hunt-adaptation"], castShadow: true });
    entities.push({ id: `${id}-infection-shell`, parentId: id, label: "Teinte d’infection actuelle", type: "sphere", geometry: { radius: .352, radialSegments: 16 }, material: { color: "#3c943c", emissive: "#124818", emissiveIntensity: .25, roughness: .65 }, visible: zombie, tags: ["zombiekiller", "hunt-zombie-visual", "adapted-guidance"], castShadow: true });
    for (const [visual, color] of [["human", "#ffce8e"], ["zombie", "#7ce982"]] as const) {
      entities.push({ id: `${id}-${visual}-marker`, parentId: id, label: visual === "human" ? "Flamme · humain" : "Flamme · infection", type: "emitter", transform: { position: [0, .1, 0] },
        emitter: { preset: "campfire", color, rate: 16, maxParticles: 18, lifetimeSeconds: .65, speed: .5, sizeScale: .16, volumeScale: .13, seed: 50 + i }, visible: visual === role, tags: ["zombiekiller", `hunt-${visual}-visual`, "adapted-flame-not-native-cycle"] });
      entities.push({ id: `${id}-${visual}-ring`, parentId: id, type: "torus", label: visual === "human" ? "Repère humain" : "Repère infecté", geometry: { radius: .43, tube: .035, radialSegments: 16 }, transform: { rotationDegrees: [90, 0, 0] },
        material: { color, emissive: color, emissiveIntensity: .65 }, visible: visual === role, tags: ["zombiekiller", `hunt-${visual}-visual`, "adapted-guidance"] });
    }
  }
  entities.push({ id: "zk-sun", type: "directional-light", intensity: 1.6, material: { color: "#e5eee8" }, transform: { position: [10, 30, 15] } },
    { id: "zk-fill", type: "ambient-light", intensity: .7, material: { color: "#b0d2df" } },
    { id: "zk-center-light", type: "point-light", intensity: 35, distance: 35, material: { color: "#f7b570" }, transform: { position: [0, 7, 0] } });
  return { schema: "graphysx.agent-world/v2", id: ZOMBIE_ID, label: "ZombieKiller · La chasse retrouvée", entities,
    environment: { background: "#10252c", ground: { visible: false, size: 60, color: "#132b30", grid: false, gridColor: "#597875" }, physics: { gravity: [0, -9.81, 0] } },
    rules: { schema: "graphysx.agent-rules/v1", subjectId: ZOMBIE_PLAYER, spawn: { entityId: ZOMBIE_PLAYER, position: [0, 1.25, 11] },
      hunt: { actors, bounds: [-13.5, 13.5, -13.5, 13.5], seed: 1979, wanderSeconds: 1 / 3, turnDegrees: 40, humanThrust: 3.4 / 4.6, infectionRadius: .85, infectionGraceSeconds: 3, squashRadius: 1.3, projectileLifeSeconds: 1, projectileHitRadius: .65 } } };
}
