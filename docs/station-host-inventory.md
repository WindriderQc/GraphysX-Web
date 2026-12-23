# Station — host inventory contract (`agentx.host-inventory/v1`)

Requested by GraphysX on 23 Dec 2026 for Nestor VR's districts: each machine's VMs, Docker stacks
and native services, live. GraphysX consumes it (`src/station/inventory.ts`); **Core implements it**
(Codex). Until Core answers, the station shows the services from the dated ecosystem map.

## Route

`GET /api/nerve-center/inventory/live`, same origin as the station page (Core relay), same envelope
as the other nerve-center routes: `{ ok: true, status: "success", data: <body> }`. The station polls
it every 10 s with the other live routes; a 404 or a refused body leaves the map's services in place.

## Body

```json
{
  "contract": "agentx.host-inventory/v1",
  "generatedAt": "2026-12-23T19:00:00.000Z",
  "expiresAt": "2026-12-23T19:00:30.000Z",
  "hosts": [
    {
      "id": "ugfrank",
      "observedAt": "2026-12-23T18:59:52.000Z",
      "freshness": "current",
      "stacks": [
        {
          "id": "ugfrank/agentx-canonical",
          "name": "AgentX",
          "kind": "compose",
          "state": "online",
          "members": [
            { "name": "agentx-canonical-core-1", "state": "running", "health": "healthy", "image": "agentx-canonical-core" }
          ]
        }
      ]
    }
  ]
}
```

| Field | Rule |
|---|---|
| `hosts[].id` | An ecosystem host id: `ugfrank`, `ugalien`, `ugbrutal` (others are ignored for now). One entry per host. |
| `hosts[].observedAt` | When that host's collector last read it. Older than 2 min, or `freshness` `stale`/`unobserved`, is shown as stale (grey lights, "Relevé périmé"). |
| `stacks[].id` | Stable, unique, `[a-z0-9][a-z0-9._:/-]{0,95}`, conventionally `<host>/<project-or-unit>`. Becomes the pod `stack:<id>`. |
| `stacks[].name` | Display name, ≤ 48 characters (default: the last segment of `id`). Friendly names welcome ("Immich", "Home Assistant"). |
| `stacks[].kind` | `compose` (a Docker Compose project, from the `com.docker.compose.project` label), `container` (a lone container), `native` (a systemd unit or Windows service worth showing), `vm` (Hyper-V/libvirt guest; drawn as a tetrahedron). |
| `stacks[].state` | `online` (all members running, none unhealthy), `degraded` (some), `offline` (none running), `unknown`. Core derives it. |
| `members[]` | `name` (≤ 96), `state` (`running`, `exited`, `paused`, `restarting`, `created`, `unknown`), `health` (`healthy`, `unhealthy`, `starting` or null), `image` (≤ 128, optional). |

Limits: 64 stacks per host, 64 members per stack (extra entries are dropped). Unknown values fall
back (`kind` → `container`, `state` → `unknown`); entries without a valid id or name are dropped.

## Not in the contract (on purpose)

No environment variables, command lines, ports, mounts, volumes, labels other than the project name,
IP addresses or credentials. The station shows names and states, nothing that helps an attacker.

## What exists on 23 Dec 2026 (survey, for Core's grouping)

- **UGFrank** (Docker, 31 containers): AgentX canonical (core, rag, data, benchmark, benchmark-runner,
  mongo, qdrant), Immich (server, machine-learning, redis, database), Home Assistant (+ postgres,
  mosquitto, matter-server), GraphysX (world, world-images, living-world, living-images,
  atelier-view), monitoring (prometheus, grafana, netdata), Plex, Leantime (+ mysql), SearXNG,
  Caddy (agentx-tls-caddy, agentx-island-view), Portainer, Redis.
- **UGAlien** (no containers; systemd): ollama, ollama-cpu, agentx-island-replay,
  agentx-fleet-gpu-exporter, agentx-fleet-node-exporter, the GitHub Actions runner. ComfyUI is
  observed by Core over HTTP.
- **UGBrutal** (Windows): the devX Hyper-V VM (`Get-VM`); its collector is the source.
- **devX** (VM): Docker installed, nothing running; Core reports its host collector offline.

`sampleInventory()` in `src/station/inventory.ts` is this survey in the contract's shape (used by
`?demo=1` and the tests).
