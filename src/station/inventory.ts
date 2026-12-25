/**
 * What runs on each machine, live (23 Dec: "VM or docker for all hosts"): Core's
 * `GET /api/nerve-center/inventory/live`, contract `agentx.host-inventory/v1`, specified in
 * docs/station-host-inventory.md. One pod per stack (a compose project, a lone container, a native
 * service or a virtual machine); the containers of a stack are read in its fiche.
 *
 * Parsing is strict and bounded: an entry that does not fit is dropped, never guessed at.
 */
import { unwrapCoreEnvelope } from "./station-data";

export const INVENTORY_CONTRACT = "agentx.host-inventory/v1";
export const INVENTORY_HOSTS = ["ugfrank", "ugalien", "ugbrutal"] as const;
const MAX_STACKS = 64;
const MAX_MEMBERS = 64;
const ID = /^[a-z0-9][a-z0-9._:/-]{0,95}$/;

export type StackKind = "compose" | "container" | "native" | "vm";
export type StackState = "online" | "degraded" | "offline" | "unknown";
export type MemberState = "running" | "exited" | "paused" | "restarting" | "created" | "unknown";
export interface InventoryMember { name: string; state: MemberState; health: "healthy" | "unhealthy" | "starting" | null; image: string | null }
export interface InventoryStack { id: string; name: string; kind: StackKind; state: StackState; members: InventoryMember[] }
export interface InventoryHost { id: string; observedAt: string | null; stale: boolean; stacks: InventoryStack[] }
export interface HostInventory { generatedAt: string; hosts: InventoryHost[] }

const STACK_KINDS: readonly StackKind[] = ["compose", "container", "native", "vm"];
const STACK_STATES: readonly StackState[] = ["online", "degraded", "offline", "unknown"];
const MEMBER_STATES: readonly MemberState[] = ["running", "exited", "paused", "restarting", "created", "unknown"];
const HEALTH = ["healthy", "unhealthy", "starting"] as const;

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number): string | null => (typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null);
const isoTime = (value: unknown): string | null => (typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null);
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);

/** A Core answer (enveloped or not) as an inventory, or null when it is not one. */
export function parseHostInventory(value: unknown, now = Date.now()): HostInventory | null {
  const data = unwrapCoreEnvelope(value);
  if (!record(data) || data.contract !== INVENTORY_CONTRACT || !Array.isArray(data.hosts)) return null;
  const generatedAt = isoTime(data.generatedAt);
  if (!generatedAt) return null;
  const hosts: InventoryHost[] = [];
  for (const entry of data.hosts) {
    if (!record(entry) || typeof entry.id !== "string" || !(INVENTORY_HOSTS as readonly string[]).includes(entry.id)) continue;
    if (hosts.some((host) => host.id === entry.id) || !Array.isArray(entry.stacks)) continue;
    const observedAt = isoTime(entry.observedAt);
    // A host's reading older than two minutes (or that says so) is shown as stale, not as current.
    const stale = !observedAt || entry.freshness === "stale" || entry.freshness === "unobserved" || now - Date.parse(observedAt) > 120_000;
    const stacks: InventoryStack[] = [];
    for (const raw of entry.stacks.slice(0, MAX_STACKS)) {
      if (!record(raw) || typeof raw.id !== "string" || !ID.test(raw.id) || stacks.some((stack) => stack.id === raw.id)) continue;
      const name = text(raw.name, 48) ?? raw.id.split("/").pop() ?? raw.id;
      const members: InventoryMember[] = [];
      for (const member of Array.isArray(raw.members) ? raw.members.slice(0, MAX_MEMBERS) : []) {
        if (!record(member)) continue;
        const memberName = text(member.name, 96);
        if (!memberName) continue;
        members.push({
          name: memberName,
          state: oneOf(member.state, MEMBER_STATES, "unknown"),
          health: HEALTH.includes(member.health as (typeof HEALTH)[number]) ? (member.health as InventoryMember["health"]) : null,
          image: text(member.image, 128),
        });
      }
      stacks.push({ id: raw.id, name, kind: oneOf(raw.kind, STACK_KINDS, "container"), state: oneOf(raw.state, STACK_STATES, "unknown"), members });
    }
    hosts.push({ id: entry.id, observedAt, stale, stacks });
  }
  return { generatedAt, hosts };
}

/** The pod light for a stack: its state, or "unknown" when the host's reading is stale. */
export function stackColour(stack: InventoryStack, host: InventoryHost): string {
  if (host.stale) return "#8e98ad";
  return { online: "#46d68c", degraded: "#f5b83d", offline: "#ff5d6c", unknown: "#8e98ad" }[stack.state];
}

const STATE_WORDS: Record<StackState, string> = { online: "En marche", degraded: "Dégradé", offline: "Arrêté", unknown: "État inconnu" };
const KIND_WORDS: Record<StackKind, string> = { compose: "Pile Docker", container: "Conteneur", native: "Service natif", vm: "Machine virtuelle" };

/**
 * The same inventory a moment later: a host nobody has read for two minutes turns stale by itself,
 * whether or not a new answer came. Returns the inventory itself when nothing changed.
 */
export function agedInventory(inventory: HostInventory, now: number): HostInventory {
  const old = (host: InventoryHost) => !host.stale && (!host.observedAt || now - Date.parse(host.observedAt) > 120_000);
  if (!inventory.hosts.some(old)) return inventory;
  return { ...inventory, hosts: inventory.hosts.map((host) => (old(host) ? { ...host, stale: true } : host)) };
}

const CARD_MEMBERS = 4; // The card has six lines: the kind, the count, then these.
const ailing = (member: InventoryMember): number => (member.state !== "running" ? 0 : member.health === "unhealthy" ? 1 : member.health === "starting" ? 2 : 3);

/** A stack's fiche: its state, its kind and its members, what ails first, and how many are not named. */
export function stackCard(stack: InventoryStack, host: InventoryHost): { title: string; status: string; colour: string; lines: string[] } {
  const running = stack.members.filter((member) => member.state === "running").length;
  const members = [...stack.members].sort((a, b) => ailing(a) - ailing(b));
  const named = members.length > CARD_MEMBERS ? CARD_MEMBERS - 1 : members.length;
  const lines = [
    `${KIND_WORDS[stack.kind]} · ${host.id === "ugfrank" ? "UGFrank" : host.id === "ugalien" ? "UGAlien" : "UGBrutal"}`,
    stack.members.length ? `${running}/${stack.members.length} en marche` : "",
    ...members.slice(0, named).map((member) => `${member.state === "running" ? (member.health === "unhealthy" ? "▲" : "●") : "○"} ${member.name}${member.health && member.health !== "healthy" ? ` · ${member.health === "unhealthy" ? "malade" : "démarre"}` : ""}`),
    members.length > named ? `… et ${members.length - named} autres${members.slice(named).every((member) => ailing(member) === 3) ? ", en marche" : ""}` : "",
  ].filter(Boolean);
  return {
    title: stack.name,
    status: host.stale ? "Relevé périmé" : STATE_WORDS[stack.state],
    colour: stackColour(stack, host),
    lines,
  };
}

/**
 * What ran on the machines on 23 Dec 2026 (docker ps on UGFrank, services on UGAlien, devX on
 * UGBrutal), in the contract's shape: the demo's inventory (`?demo=1`) and the tests' fixture.
 * Never shown as live: the demo says it is a demo.
 */
export function sampleInventory(now: number): unknown {
  const at = new Date(now).toISOString();
  const up = (...names: string[]) => names.map((name) => ({ name, state: "running", health: "healthy" }));
  return {
    contract: INVENTORY_CONTRACT,
    generatedAt: at,
    expiresAt: new Date(now + 30_000).toISOString(),
    hosts: [
      {
        id: "ugfrank", observedAt: at, freshness: "current", stacks: [
          { id: "ugfrank/agentx-canonical", name: "AgentX", kind: "compose", state: "online", members: up("core", "rag", "data", "benchmark", "benchmark-runner", "mongo", "qdrant") },
          { id: "ugfrank/agentx-immich", name: "Immich", kind: "compose", state: "online", members: up("immich-server", "machine-learning", "redis", "database") },
          { id: "ugfrank/home-assistant", name: "Home Assistant", kind: "compose", state: "online", members: up("home-assistant", "postgres", "mosquitto", "matter-server") },
          { id: "ugfrank/graphysx", name: "GraphysX", kind: "compose", state: "online", members: up("world", "world-images", "living-world", "living-images", "atelier-view") },
          { id: "ugfrank/monitoring", name: "Supervision", kind: "compose", state: "online", members: up("prometheus", "grafana", "netdata") },
          { id: "ugfrank/plex", name: "Plex", kind: "container", state: "online", members: up("plex") },
          { id: "ugfrank/leantime", name: "Leantime", kind: "compose", state: "online", members: up("leantime", "mysql") },
          { id: "ugfrank/searxng", name: "SearXNG", kind: "container", state: "online", members: [{ name: "searxng", state: "running", health: null }] },
          { id: "ugfrank/edge", name: "Caddy · îles", kind: "compose", state: "online", members: [{ name: "agentx-tls-caddy", state: "running", health: null }, { name: "agentx-island-view", state: "running", health: null }] },
          { id: "ugfrank/portainer", name: "Portainer", kind: "container", state: "online", members: [{ name: "portainer", state: "running", health: null }] },
          { id: "ugfrank/redis", name: "Redis", kind: "container", state: "online", members: [{ name: "redis", state: "running", health: null }] },
        ],
      },
      {
        id: "ugalien", observedAt: at, freshness: "current", stacks: [
          { id: "ugalien/ollama", name: "Ollama", kind: "native", state: "online", members: [{ name: "ollama.service", state: "running" }] },
          { id: "ugalien/ollama-cpu", name: "Ollama CPU", kind: "native", state: "online", members: [{ name: "ollama-cpu.service", state: "running" }] },
          { id: "ugalien/island-replay", name: "Îles · relecture", kind: "native", state: "online", members: [{ name: "agentx-island-replay.service", state: "running" }] },
          { id: "ugalien/exporters", name: "Sondes", kind: "native", state: "online", members: [{ name: "agentx-fleet-gpu-exporter.service", state: "running" }, { name: "agentx-fleet-node-exporter.service", state: "running" }] },
          { id: "ugalien/ci-runner", name: "Runner CI", kind: "native", state: "online", members: [{ name: "actions.runner.WindriderQc-AgentX", state: "running" }] },
        ],
      },
      {
        id: "ugbrutal", observedAt: at, freshness: "current", stacks: [
          { id: "ugbrutal/devx", name: "devX", kind: "vm", state: "online", members: [{ name: "devX", state: "running" }] },
        ],
      },
    ],
  };
}
