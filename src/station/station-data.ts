/**
 * Data the station shows, parsed defensively. Pure: no DOM, no three.js.
 *
 * GPU telemetry: the shape AgentX's `gpu_status` read returns (per host: freshness, sample time
 * and GPUs with utilisation, video memory and temperature). Core serves it at
 * `GET /api/nerve-center/inference/gpu-status`; lot NVR-B2 confirms the HTTP shape when it
 * relays the page. A stale or silent host carries no numbers: the reactor goes grey.
 */
export type GpuReading = {
  index: number;
  name: string;
  utilizationPct: number;
  vramUsedMiB: number;
  vramTotalMiB: number;
  temperatureC: number;
};
export type GpuHost = { hostId: string; state: "fresh" | "stale" | "noData"; sampledAt: string | null; gpus: GpuReading[] };
export type GpuStatus = { hosts: GpuHost[] };

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export function parseGpuStatus(value: unknown): GpuStatus | null {
  if (!record(value) || !Array.isArray(value.hosts)) return null;
  const hosts: GpuHost[] = [];
  for (const entry of value.hosts) {
    if (!record(entry)) return null;
    const hostId = typeof entry.hostId === "string" ? entry.hostId.toLowerCase() : null;
    const state = entry.state;
    if (!hostId || !/^[a-z0-9._-]{1,64}$/.test(hostId)) return null;
    if (state !== "fresh" && state !== "stale" && state !== "noData") return null;
    const gpus: GpuReading[] = [];
    if (state === "fresh") {
      if (!Array.isArray(entry.gpus)) return null;
      for (const gpu of entry.gpus) {
        if (!record(gpu) || !finite(gpu.index) || !finite(gpu.utilizationPct) || !finite(gpu.vramUsedMiB)
          || !finite(gpu.vramTotalMiB) || !finite(gpu.temperatureC) || gpu.vramTotalMiB <= 0) return null;
        gpus.push({
          index: gpu.index,
          name: typeof gpu.name === "string" ? gpu.name.slice(0, 80) : "GPU",
          utilizationPct: Math.min(100, Math.max(0, gpu.utilizationPct)),
          vramUsedMiB: Math.max(0, gpu.vramUsedMiB),
          vramTotalMiB: gpu.vramTotalMiB,
          temperatureC: gpu.temperatureC,
        });
      }
    }
    hosts.push({ hostId, state, sampledAt: typeof entry.sampledAt === "string" ? entry.sampledAt : null, gpus });
  }
  return { hosts };
}

/** How a reactor looks for one GPU reading; `null` (no fresh reading) is a grey, unlit reactor. */
export type ReactorLook = { intensity: number; colour: string; vramFraction: number; label: string };

export function reactorLook(gpu: GpuReading | null): ReactorLook {
  if (!gpu) return { intensity: 0.08, colour: "#9aa8be", vramFraction: 0, label: "Sans télémétrie" };
  const load = gpu.utilizationPct / 100;
  const temperature = gpu.temperatureC;
  const colour = temperature >= 80 ? "#ff667a" : temperature >= 70 ? "#ffb13b" : temperature >= 55 ? "#ffe08a" : "#4ff2ff";
  return {
    intensity: 0.22 + load * 0.78,
    colour,
    vramFraction: Math.min(1, gpu.vramUsedMiB / gpu.vramTotalMiB),
    label: `${gpu.name} · ${Math.round(gpu.utilizationPct)} % · ${Math.round(temperature)} °C · VRAM ${Math.round((gpu.vramUsedMiB / gpu.vramTotalMiB) * 100)} %`,
  };
}

/** The GPU reading for a host and card index, only when that host is fresh. */
export function gpuFor(status: GpuStatus | null, hostId: string, index: number): GpuReading | null {
  const host = status?.hosts.find((entry) => entry.hostId === hostId);
  if (!host || host.state !== "fresh") return null;
  return host.gpus.find((gpu) => gpu.index === index) ?? null;
}
