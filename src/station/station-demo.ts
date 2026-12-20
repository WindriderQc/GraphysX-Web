/**
 * `?demo=1`: made-up data to try the station in the headset without Core (satellites and their
 * screens, lit reactors). Everything here is fictitious and the page says so in large letters;
 * it is never used when Core is the source (`?live=core`).
 */

const DEMO_JOBS: [id: string, name: string, scope: "host" | "fleet", hostId: string | null, cadence: number, result: string, observed: boolean][] = [
  ["demo:courriels", "Tri des courriels (démo)", "host", "ugfrank", 3600, "success", true],
  ["demo:sonde", "Sonde réseau (démo)", "host", "ugfrank", 60, "success", true],
  ["demo:modeles", "Préchauffe des modèles (démo)", "host", "ugalien", 900, "failure", true],
  ["demo:benchmark", "Banc d'essai nocturne (démo)", "host", "ugalien", 86400, "success", true],
  ["demo:copies", "Copies vers le NAS (démo)", "host", "ugbrutal", 21600, "missed", true],
  ["demo:jeux", "Mise à jour des jeux (démo)", "host", "ugbrutal", 604800, "unknown", false],
  ["demo:sauvegarde", "Sauvegarde de la flotte (démo)", "fleet", null, 86400, "success", true],
  ["demo:sante", "Santé des machines (démo)", "fleet", null, 300, "success", true],
  ["demo:memoire", "Revue de la mémoire (démo)", "fleet", null, 86400, "failure", true],
  ["demo:nuages", "Carte des nuages (démo)", "fleet", null, 10800, "success", true],
];

/** An orbit-live payload, dated now, valid an hour. */
export function demoOrbits(nowMs: number): unknown {
  const iso = (ms: number) => new Date(ms).toISOString();
  return {
    contract: "agentx.orbit-live/v1",
    generatedAt: iso(nowMs),
    expiresAt: iso(nowMs + 3_600_000),
    satellites: DEMO_JOBS.map(([id, name, scope, hostId, cadence, result, observed], index) => {
      const offset = ((index * 0.37) % 1) * cadence * 1000;
      return {
        id, name, scope, hostId, cadenceSeconds: cadence, observed,
        lastRunAt: observed ? iso(nowMs - offset) : null,
        lastResult: observed ? result : "unknown",
        nextRunAt: observed ? iso(nowMs - offset + cadence * 1000) : null,
      };
    }),
  };
}

/** GPU rows in Core's gpu-status shape, gently moving. */
export function demoGpus(nowMs: number): unknown {
  const wave = (phase: number) => 0.5 + 0.5 * Math.sin(nowMs / 9000 + phase);
  const card = (index: number, name: string, phase: number, vramTotal: number) => ({
    index, name, utilization: Math.round(15 + wave(phase) * 80), temperature: Math.round(45 + wave(phase) * 38),
    vramUsed: Math.round(vramTotal * (0.2 + wave(phase + 1) * 0.7)), vramTotal,
  });
  const sampledAt = new Date(nowMs).toISOString();
  return [
    { hostId: "ugfrank", telemetry: { status: "fresh", sampledAt }, gpus: [card(0, "RTX 3080 Ti", 0, 12288)] },
    { hostId: "ugalien", telemetry: { status: "fresh", sampledAt }, gpus: [card(0, "RTX 3090", 1.3, 24576), card(1, "RTX 3090", 2.6, 24576)] },
    { hostId: "ugbrutal", telemetry: { status: "fresh", sampledAt }, gpus: [card(0, "RTX 5070 Ti", 4, 16384)] },
  ];
}
