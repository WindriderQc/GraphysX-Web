/**
 * `?demo=1`: a made-up house, labelled DÉMO. The plan, the devices, the actions and the events are
 * invented; the owner's real plan lives in his instance and never in this public repository.
 */
import type { House } from "./house-data";

const WALL = "#c9d3e2";
const FLOOR: [string, string][] = [["#8a6b4f", "Salon"], ["#6f7f8f", "Cuisine"], ["#5f6f9a", "Bureau"], ["#7a6a92", "Chambre"]];

export function demoHouse(nowMs: number): House {
  const iso = (ms: number) => new Date(ms).toISOString();
  const hour = 3_600_000;
  // Four rooms of 4 by 3 m, roof removed; walls 1.1 m high so that every room shows from above.
  const centres: [number, number][] = [[-2, 1.5], [2, 1.5], [-2, -1.5], [2, -1.5]];
  const wall = (x: number, z: number, w: number, d: number) => ({ position: [x, 0.1, z] as [number, number, number], size: [w, 1.1, d] as [number, number, number], color: WALL });
  return {
    observedAt: iso(nowMs), approximate: true, demo: true,
    boxes: [
      { position: [0, -0.15, 0], size: [9.4, 0.15, 7.4], color: "#3b4a3f" },
      ...centres.map(([x, z], index) => ({ position: [x, 0, z] as [number, number, number], size: [3.9, 0.1, 2.9] as [number, number, number], color: FLOOR[index][0] })),
      wall(0, -3, 8.12, 0.12), wall(-4, 0, 0.12, 6.12), wall(4, 0, 0.12, 6.12),
      wall(-2.6, 3, 2.92, 0.12), wall(2.6, 3, 2.92, 0.12), // The front door stands open between them.
      wall(-2.9, 0, 2.2, 0.1), wall(2.9, 0, 2.2, 0.1), wall(0, -1.9, 0.1, 2.2), wall(0, 1.1, 0.1, 1.4),
    ],
    rooms: centres.map(([x, z], index) => ({ id: FLOOR[index][1].toLowerCase(), label: FLOOR[index][1], position: [x, 1.3, z] })),
    devices: [
      { id: "demo-salon", label: "Lampe du salon", roomId: "salon", kind: "light", state: "on", reading: null, reportedAt: iso(nowMs - 4 * 60_000), position: [-2.8, 1, 2.2] },
      { id: "demo-cuisine", label: "Plafonnier de la cuisine", roomId: "cuisine", kind: "light", state: "off", reading: null, reportedAt: iso(nowMs - 9 * 60_000), position: [2.4, 1, 1.9] },
      { id: "demo-bureau", label: "Lampe du bureau", roomId: "bureau", kind: "light", state: "on", reading: null, reportedAt: iso(nowMs - 2 * 60_000), position: [-2.6, 1, -2.1] },
      { id: "demo-chambre", label: "Température de la chambre", roomId: "chambre", kind: "sensor", state: "on", reading: "20,5 °C", reportedAt: iso(nowMs - 6 * 60_000), position: [2.8, 1, -2] },
      { id: "demo-prise", label: "Prise muette", roomId: "bureau", kind: "switch", state: "on", reading: null, reportedAt: iso(nowMs - 40 * hour), position: [-1, 1, -0.8] },
    ],
    actions: [
      { id: "demo-1", category: "Maison", title: "Changer le filtre (démo)", dueAt: iso(nowMs - 26 * hour), source: "Nestor" },
      { id: "demo-2", category: "Papiers", title: "Renouveler le permis (démo)", dueAt: iso(nowMs + 5 * hour), source: "Courriel" },
      { id: "demo-3", category: "Famille", title: "Réserver la patinoire (démo)", dueAt: iso(nowMs + 90 * hour), source: "Nestor" },
      { id: "demo-4", category: "Atelier", title: "Trier les vis (démo)", dueAt: null, source: null },
    ],
    mailbox: 37,
    day: [
      { startAt: iso(nowMs - 3 * hour), endAt: iso(nowMs - 2 * hour), title: "Rendez-vous passé (démo)" },
      { startAt: iso(nowMs + 1.5 * hour), endAt: iso(nowMs + 2.5 * hour), title: "Pratique de hockey (démo)" },
      { startAt: iso(nowMs + 4 * hour), endAt: iso(nowMs + 4.5 * hour), title: "Appel (démo)" },
    ],
  };
}
