import type { PlatformHost } from "./platform-host";

export const HEAD_START_SECONDS = 3;
export const RIVAL = "garage-rival";
export const duelId = (track: string) => "archive-impreza-duel-" + track;

// Runs on the shared host frame in the Garage and on reopened Studio copies.
// A saved car without the explicit tag and the race roster stays manual.
export function driveGarageRival(host: PlatformHost) {
  const world = host.world.getClock().worldId;
  const track = world === duelId("oval") ? "oval" : world === duelId("valley") ? "valley"
    : world === duelId("ramps") ? "ramps" : null;
  if (!track) return;
  const run = host.api.rules.standings()?.find(entry => entry.subjectId === RIVAL)?.run;
  if (!run) return;
  const car = host.api.query({ids:[RIVAL]})[0];
  if (!car?.tags.includes("garage-rival") || !car.steering?.vehicle || car.physics?.collider.effective !== "convex-hull") return;
  if (run.phase !== "running" || run.elapsedSeconds < HEAD_START_SECONDS) {
    host.api.steerLive(RIVAL, {thrust:0, turn:0, brake:1});
    return;
  }
  const body = host.world.getEntityObject(RIVAL);
  if (!body) return;
  const {x,z} = body.position, q = body.quaternion;
  let tx: number, tz: number;
  if (track === "oval") {
    // Target a point ahead on the inside lane of the recessed TVM road.
    const angle = Math.atan2(-(z + .965) / 36.5, x / 26.3) + .26;
    tx = 26.3 * Math.cos(angle);
    tz = -.965 - 36.5 * Math.sin(angle);
  } else {
    const gate = host.world.getEntityObject(run.nextCheckpointId ?? "rally-gate-" + (run.checkpointCount + 1));
    if (!gate) { host.api.steerLive(RIVAL,{thrust:0,turn:0,brake:1}); return; }
    tx = gate.position.x - (track === "ramps" ? 3.4 : 0);
    tz = gate.position.z;
  }
  const heading = Math.atan2(2 * (q.x*q.z + q.w*q.y), 1 - 2 * (q.x*q.x + q.y*q.y));
  const error = Math.atan2(x - tx, z - tz) - heading;
  const turn = Math.max(-1, Math.min(1, -2.9 * Math.sin(error)));
  const limit = track === "oval" ? 7 : run.checkpointIndex === 4 ? 18 : 9;
  const thrust = track === "ramps" || car.steering.vehicle.speed < limit ? 1 : 0;
  host.api.steerLive(RIVAL, {turn, thrust, brake:0});
}
