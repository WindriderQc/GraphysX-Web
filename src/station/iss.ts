import {
  BoxGeometry, BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Line, LineBasicMaterial, Mesh, MeshStandardMaterial,
  Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Sprite, SpriteMaterial, TextureLoader, Vector3, DoubleSide,
} from "three";
// Core relays only the entry and its declared static module dependencies.
import * as sat from "satellite.js";

/**
 * The real ISS on its real orbit (Nestor VR, requested after the first headset test).
 *
 * Core supplies the stored satellite feed. Standalone pages use the same SBQC proxy of
 * Celestrak as Family ISS Live. In both cases the TLE is propagated with SGP4
 * (satellite.js) at wall-clock time. A TLE older than 48 hours is shown as stale (dimmed and
 * labelled); without one the ISS is not drawn at all, never guessed.
 *
 * Adapted for the station's scene: the altitude is drawn three times higher than true so the
 * ISS clears the clouds and can be seen (the real 420 km would be 1.6 m above a 24 m Earth),
 * and the model is enlarged to be visible; both are decoration around a faithful position
 * (latitude, longitude and orbit plane are SGP4's).
 */

export const ISS_TLE_URL = "https://specialblend.ca/api/tle";
export const ISS_STALE_HOURS = 48;
export const ISS_ALTITUDE_EXAGGERATION = 3;
const EARTH_RADIUS_KM = 6371;
const MINUTES_PER_ORBIT = 93;

export type IssStatus = "loading" | "fresh" | "stale" | "unavailable";
export interface IssReading {
  status: IssStatus;
  epoch: string | null;
  ageHours: number | null;
  latDeg: number | null;
  lonDeg: number | null;
  altKm: number | null;
}

/** Parse a TLE body (optional name line, then lines 1 and 2). */
export function parseTle(text: string): { line1: string; line2: string; epochMs: number } | null {
  if (typeof text !== "string") return null;
  const lines = text.trim().split(/\r?\n/).map((line) => line.trimEnd()).filter((line) => line.trim());
  const line1 = lines.find((line) => line.startsWith("1 "));
  const line2 = lines.find((line) => line.startsWith("2 "));
  if (!line1 || !line2 || line1.length < 69 || line2.length < 69) return null;
  const year2 = Number(line1.slice(18, 20));
  const day = Number(line1.slice(20, 32));
  if (!Number.isFinite(year2) || !Number.isFinite(day)) return null;
  const year = year2 < 57 ? 2000 + year2 : 1900 + year2;
  const epochMs = Date.UTC(year, 0, 1) + (day - 1) * 86400000;
  return { line1, line2, epochMs };
}

/** Earth-fixed (x to longitude 0, y to 90° E, z north) to the station's Earth frame. */
function earthFrame(x: number, y: number, z: number, out: Vector3): Vector3 {
  return out.set(x, z, -y);
}

/** A local radius for a distance from the Earth's centre, with the altitude exaggerated. */
export function drawnRadius(distanceKm: number, earthRadiusLocal: number): number {
  const altitude = Math.max(0, distanceKm - EARTH_RADIUS_KM);
  return earthRadiusLocal * (1 + (ISS_ALTITUDE_EXAGGERATION * altitude) / EARTH_RADIUS_KM);
}

function label(text: string): Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) {
    context.font = "600 30px Inter, system-ui, sans-serif";
    context.fillStyle = "#ffe7a8";
    context.textBaseline = "middle";
    context.shadowColor = "rgba(0,0,0,0.9)";
    context.shadowBlur = 6;
    context.fillText(text, 8, 32);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.center.set(0, 0.5);
  return sprite;
}

type IssSource = "core" | "sbqc";

/** Core's latest feed is newest first. Keep both lines from the same ISS observation. */
export async function readIssTle(source: IssSource): Promise<string | null> {
  if (source === "sbqc") {
    const response = await fetch(ISS_TLE_URL, { headers: { accept: "text/plain" } });
    return response.ok ? response.text() : null;
  }
  const response = await fetch("/api/data-toolbox/live-data/satellites/latest?limit=100", {
    mode: "same-origin", headers: { accept: "application/json" },
  });
  if (!response.ok) return null;
  const body = await response.json();
  if (body?.status !== "success" || !Array.isArray(body.data)) return null;
  for (const row of body.data) {
    const payload = row?.payload;
    if (String(payload?.noradId) !== "25544") continue;
    const { tle1, tle2 } = payload;
    if (typeof tle1 !== "string" || typeof tle2 !== "string") continue;
    if (!/^1 25544[A-Z ]/.test(tle1) || !tle2.startsWith("2 25544 ") || /[\r\n]/.test(tle1 + tle2)) continue;
    const text = `${tle1}\n${tle2}`;
    if (parseTle(text)) return text;
  }
  return null;
}

export interface RealIss {
  /** Add to the Earth's group (local units, unrotated): the module applies the Earth's rotation. */
  group: Group;
  setTle(text: string, nowMs: number): Promise<boolean>;
  load(nowMs: number, source: IssSource): Promise<boolean>;
  /** Place the ISS for this instant and this Earth orientation. */
  update(nowMs: number, earthRotation: Quaternion): void;
  reading(): IssReading;
  /** Show or hide its floating name (hidden when its card is open up close). */
  setTagVisible(visible: boolean): void;
  /** Where the ISS is drawn, in world space, or null. */
  worldPosition(): [number, number, number] | null;
  dispose(): void;
}

export function createRealIss(earthRadiusLocal: number, modelSize = 0.17, imageUrl?: string): RealIss {
  const group = new Group();
  group.name = "Station.RealIss";
  group.visible = false;
  const body = new Group();
  const hull = new MeshStandardMaterial({ color: "#d9dde4", roughness: 0.5, metalness: 0.4 });
  const panel = new MeshStandardMaterial({ color: "#c9a24a", emissive: "#3a2a08", roughness: 0.35, metalness: 0.6, side: DoubleSide });
  const truss = new Mesh(new BoxGeometry(modelSize, modelSize * 0.04, modelSize * 0.04), hull);
  const core = new Mesh(new BoxGeometry(modelSize * 0.08, modelSize * 0.08, modelSize * 0.45), hull);
  body.add(truss, core);
  const wingGeometry = new PlaneGeometry(modelSize * 0.16, modelSize * 0.34);
  for (const x of [-0.42, -0.26, 0.26, 0.42]) {
    const wing = new Mesh(wingGeometry, panel);
    wing.position.x = x * modelSize;
    wing.rotation.x = Math.PI / 2;
    body.add(wing);
  }
  const disposables: { dispose(): void }[] = [];
  let pictureMode = false;
  const basis = new Matrix4();
  const radial = new Vector3();
  const along = new Vector3();
  const across = new Vector3();
  // The SBQC observatory's ISS picture (third headset test: "we had our real, beautiful one"),
  // on a fixed card (fourth headset test: a billboard turning with the head reads as a label, not
  // a spacecraft). The card lies across the track, facing away from the Earth, so it is seen
  // face on from orbit; the box model stays only if the picture cannot load.
  if (imageUrl) {
    new TextureLoader().load(imageUrl, (map) => {
      map.colorSpace = SRGBColorSpace;
      const width = modelSize * 1.1;
      const geometry = new PlaneGeometry(width, width * (248 / 623));
      const material = new MeshBasicMaterial({ map, transparent: true, alphaTest: 0.05, side: DoubleSide, depthWrite: false });
      const picture = new Mesh(geometry, material);
      // Drawn after the clouds and the atmosphere (renderOrder 1 and 2), which otherwise wash it
      // out whenever the Earth is behind it (eighth headset test).
      picture.renderOrder = 4;
      for (const child of [...body.children]) if (child !== tag) child.visible = false;
      body.add(picture);
      pictureMode = true;
      tag.position.set(0, 0, modelSize * 0.45);
      disposables.push(map, material, geometry);
    }, undefined, () => { /* The box model stays. */ });
  }
  const tag = label("ISS · en direct");
  tag.scale.set(modelSize * 2.4, modelSize * 0.6, 1);
  tag.position.y = modelSize * 0.5;
  body.add(tag);
  group.add(body);
  const pathMaterial = new LineBasicMaterial({ color: "#ffd27a", transparent: true, opacity: 0.35, depthWrite: false });
  const pathGeometry = new BufferGeometry();
  const pathPositions = new Float32Array((MINUTES_PER_ORBIT + 1) * 3);
  pathGeometry.setAttribute("position", new Float32BufferAttribute(pathPositions, 3));
  const path = new Line(pathGeometry, pathMaterial);
  path.frustumCulled = false;
  group.add(path);

  let satrec: sat.SatRec | null = null;
  let epochMs: number | null = null;
  let status: IssStatus = "loading";
  let lastTraceAt = -Infinity;
  const current: IssReading = { status, epoch: null, ageHours: null, latDeg: null, lonDeg: null, altKm: null };
  const point = new Vector3();
  const next = new Vector3();

  function eciToLocal(position: { x: number; y: number; z: number }, gmst: number, rotation: Quaternion, out: Vector3): Vector3 {
    const cosG = Math.cos(gmst), sinG = Math.sin(gmst);
    const x = position.x * cosG + position.y * sinG;
    const y = -position.x * sinG + position.y * cosG;
    const distance = Math.hypot(position.x, position.y, position.z);
    return earthFrame(x, y, position.z, out).normalize().multiplyScalar(drawnRadius(distance, earthRadiusLocal)).applyQuaternion(rotation);
  }

  function propagate(nowMs: number): { x: number; y: number; z: number } | null {
    if (!satrec) return null;
    const result = sat.propagate(satrec, new Date(nowMs));
    const position = result && typeof result.position === "object" ? result.position : null;
    return position && Number.isFinite(position.x) ? position : null;
  }

  return {
    group,
    async setTle(text, nowMs) {
      const parsed = parseTle(text);
      if (!parsed) return false;
      const record = sat.twoline2satrec(parsed.line1, parsed.line2);
      if (!record || record.error) return false;
      satrec = record;
      lastTraceAt = -Infinity;
      epochMs = parsed.epochMs;
      status = nowMs - parsed.epochMs > ISS_STALE_HOURS * 3600000 ? "stale" : "fresh";
      return true;
    },
    async load(nowMs, source) {
      try {
        const text = await readIssTle(source);
        if (text && await this.setTle(text, nowMs)) return true;
      } catch { /* No TLE: the ISS is not drawn. */ }
      if (!satrec) status = "unavailable";
      return false;
    },
    update(nowMs, earthRotation) {
      const position = propagate(nowMs);
      if (!position) {
        group.visible = false;
        Object.assign(current, { status, latDeg: null, lonDeg: null, altKm: null });
        return;
      }
      if (epochMs !== null) status = nowMs - epochMs > ISS_STALE_HOURS * 3600000 ? "stale" : "fresh";
      const date = new Date(nowMs);
      const gmst = sat.gstime(date);
      eciToLocal(position, gmst, earthRotation, point);
      body.position.copy(point);
      // Facing along its track, wings across.
      const ahead = propagate(nowMs + 20000);
      if (ahead && pictureMode) {
        // Positions are in the Earth's frame (its centre at the origin): radial is "up" there.
        eciToLocal(ahead, gmst, earthRotation, next);
        radial.copy(point).normalize();
        along.copy(next).sub(point).normalize();
        across.crossVectors(along, radial).normalize();
        along.crossVectors(radial, across);
        body.quaternion.setFromRotationMatrix(basis.makeBasis(across, along, radial));
      } else if (ahead) {
        body.lookAt(group.localToWorld(eciToLocal(ahead, gmst, earthRotation, next)));
      }
      // The orbit trace changes slowly: once every 30 s keeps the frame budget for the headset.
      const retrace = nowMs - lastTraceAt > 30000 || nowMs < lastTraceAt;
      if (retrace) lastTraceAt = nowMs;
      for (let minute = 0; retrace && minute <= MINUTES_PER_ORBIT; minute += 1) {
        const sample = propagate(nowMs + (minute - MINUTES_PER_ORBIT / 2) * 60000);
        if (sample) eciToLocal(sample, gmst, earthRotation, next).toArray(pathPositions, minute * 3);
      }
      if (retrace) pathGeometry.attributes.position.needsUpdate = true;
      const stale = status === "stale";
      hull.opacity = panel.opacity = stale ? 0.45 : 1;
      hull.transparent = panel.transparent = stale;
      pathMaterial.opacity = stale ? 0.15 : 0.35;
      group.visible = true;
      const geodetic = sat.eciToGeodetic(position, gmst);
      Object.assign(current, {
        status,
        epoch: epochMs === null ? null : new Date(epochMs).toISOString(),
        ageHours: epochMs === null ? null : Math.round(((nowMs - epochMs) / 3600000) * 10) / 10,
        latDeg: Math.round(sat.degreesLat(geodetic.latitude) * 100) / 100,
        lonDeg: Math.round(sat.degreesLong(geodetic.longitude) * 100) / 100,
        altKm: Math.round(geodetic.height),
      });
    },
    reading: () => ({ ...current, status }),
    setTagVisible(visible) { tag.visible = visible; },
    worldPosition: () => (group.visible ? body.getWorldPosition(new Vector3()).toArray() as [number, number, number] : null),
    dispose() {
      for (const item of [hull, panel, pathMaterial, pathGeometry, wingGeometry, truss.geometry, core.geometry, tag.material, tag.material.map!, ...disposables]) item.dispose();
      group.removeFromParent();
    },
  };
}
