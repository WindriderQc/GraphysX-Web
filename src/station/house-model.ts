/**
 * The house on the Earth (lot V3D-F1): a doll's house with its roof off, floating over home's light.
 *
 * Drawn in plan metres (x east, z south, y up) and scaled by whoever places it. Walls and floors are
 * one mesh; lanterns stand in a row at the front door, the mailbox beside it, the day's ring around.
 * A lantern says its state by its light, its flame and a sign, never by colour alone. It carries a
 * number; labels give rooms and counts. A private title only shows on the lantern a hand points at,
 * and on a card that was opened.
 */
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh,
  MeshBasicMaterial, RingGeometry, SphereGeometry, SRGBColorSpace, Sprite, SpriteMaterial, Vector3, type Material,
} from "three";
import { dayTurn, deviceState, doorWords, eventArc, lanternsInOrder, sensorSuspect, type House, type HouseStatus, type Lantern } from "./house-data";

export type HouseTarget = { id: string; kind: "house" | "action" | "device" | "mailbox" | "day"; name: string; /** Said only to the hand that points at it. */ hint?: string; position: Vector3; size: number };
export interface HouseModel {
  group: Group;
  update(house: House | null, status: HouseStatus, nowMs: number): void;
  tick(seconds: number, nowMs: number): void;
  setReducedMotion(on: boolean): void;
  targets(): HouseTarget[];
  positionOf(id: string): Vector3 | null;
  summary(): Record<string, unknown>;
  dispose(): void;
}

const GREY = new Color("#6d7688");
const LANTERNS_SHOWN = 12;
const DAY_RADIUS = 6.4; // At least; a wider house pushes its ring, its door and its mailbox out.
/**
 * 1 January 2027, in the headset: "what do the lanterns' colours mean? It is confusing" (there were
 * five). Three: late, within a day, and the rest. « ! » is late too, « ? » an old date to look at again.
 */
const RESTING = "#8ea4bd";
export const LANTERN_LOOK: Record<Lantern, { colour: string; glow: number; sign: string; word: string }> = {
  late: { colour: "#ff6b52", glow: 1, sign: " !", word: "en retard" }, soon: { colour: "#ffb545", glow: 0.95, sign: "", word: "bientôt" },
  recheck: { colour: RESTING, glow: 0, sign: " ?", word: "à revoir" },
  calm: { colour: RESTING, glow: 0, sign: "", word: "plus tard" }, undated: { colour: RESTING, glow: 0, sign: "", word: "sans date" },
};

/** Boxes standing on their position, as one mesh with a colour per box. */
function solid(boxes: { position: readonly number[]; size: readonly number[]; color: string }[], grey: boolean): BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const tint = new Color();
  for (const box of boxes) {
    const part = new BoxGeometry(box.size[0], box.size[1], box.size[2]).toNonIndexed();
    part.translate(box.position[0], box.position[1] + box.size[1] / 2, box.position[2]);
    tint.set(box.color);
    if (grey) { const light = tint.getHSL({ h: 0, s: 0, l: 0 }).l; tint.setRGB(light, light, light).lerp(GREY, 0.5); }
    const at = part.attributes.position;
    for (let index = 0; index < at.count; index += 1) {
      positions.push(at.getX(index), at.getY(index), at.getZ(index));
      // Shaded once, by the side each face looks to: home is as readable by night as by day.
      const light = 0.62 + 0.38 * part.attributes.normal.getY(index) + 0.12 * part.attributes.normal.getX(index);
      colours.push(tint.r * light, tint.g * light, tint.b * light);
    }
    part.dispose();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  return geometry;
}

export function createHouseModel(): HouseModel {
  const group = new Group();
  group.name = "Station.House";
  const body = new Group();
  group.add(body);
  let owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(thing: T): T => { owned.push(thing); return thing; };
  let targets: (Omit<HouseTarget, "position"> & { at: Vector3 })[] = [];
  let flames: { material: MeshBasicMaterial; lantern: Lantern; phase: number }[] = [];
  let needle: Group | null = null;
  let reduced = false;
  let elapsed = 0;
  let seen: Record<string, unknown> = { status: "waiting" };

  function label(lines: string[], at: Vector3, width: number, colour = "#dfe8f7", large = 1): void {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(384 / large / large); // Fewer words, larger: the plate shrinks round them.
    canvas.height = lines.length > 1 ? 128 : 72;
    const context = canvas.getContext("2d");
    if (context) {
      context.fillStyle = "rgba(6, 12, 26, 0.78)";
      context.beginPath();
      context.roundRect(2, 2, canvas.width - 4, canvas.height - 4, 20);
      context.fill();
      context.textAlign = "center";
      context.textBaseline = "middle";
      lines.forEach((line, index) => {
        let size = index ? 34 : 42;
        do { context.font = `600 ${size}px Inter, system-ui, sans-serif`; size -= 2; } while (size > 20 && context.measureText(line).width > canvas.width - 32);
        context.fillStyle = index ? "#b8c3da" : colour;
        context.fillText(line, canvas.width / 2, lines.length > 1 ? 40 + index * 50 : 38, canvas.width - 32);
      });
    }
    const texture = own(new CanvasTexture(canvas));
    texture.colorSpace = SRGBColorSpace;
    const sprite = new Sprite(own(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false })));
    sprite.scale.set(width, (width * canvas.height) / canvas.width, 1);
    sprite.center.set(0.5, 0);
    sprite.position.copy(at);
    sprite.renderOrder = 6;
    body.add(sprite);
  }
  const material = (options: ConstructorParameters<typeof MeshBasicMaterial>[0]) => own(new MeshBasicMaterial(options));
  const mesh = (geometry: BufferGeometry, look: Material, at: Vector3) => {
    const part = new Mesh(own(geometry), look);
    part.position.copy(at);
    body.add(part);
    return part;
  };

  function clear(): void {
    body.clear();
    for (const thing of owned) thing.dispose();
    owned = [];
    targets = [];
    flames = [];
    needle = null;
  }

  function update(house: House | null, status: HouseStatus, nowMs: number): void {
    clear();
    seen = { status, demo: !!house?.demo, lanterns: [], lights: 0, mailbox: house?.mailbox ?? null, arcs: 0 };
    if (!house) return;
    const stale = status !== "available";
    const reach = (axis: 0 | 2, side: 1 | -1) => Math.max(...house.boxes.map((box) => side * box.position[axis] + box.size[axis] / 2));
    const front = Math.max(4.6, reach(2, 1) + 1.2);
    const mailX = Math.max(5.1, reach(0, 1) + 0.6);
    const back = Math.max(3, reach(2, -1));
    const dayRadius = Math.max(DAY_RADIUS, mailX + 1.2, Math.hypot(Math.max(reach(0, 1), reach(0, -1)), Math.max(back, reach(2, 1))) + 0.6);
    const walls = own(new MeshBasicMaterial({ vertexColors: true }));
    mesh(solid(house.boxes, stale), walls, new Vector3()).name = "Station.HouseWalls";
    for (const room of house.rooms) label([room.label], new Vector3(...room.position), 2.2);

    for (const device of house.devices) {
      const state = stale ? "unknown" : deviceState(device, nowMs);
      const at = new Vector3(...device.position);
      const on = state === "on" && device.kind !== "sensor";
      if (on && device.kind === "light") seen.lights = Number(seen.lights) + 1;
      // On: a full bright ball with its halo. Off: a dark ball. Unknown: a flat grey ring, not a lamp.
      const suspect = state !== "unknown" && sensorSuspect(device);
      if (suspect) label(["?"], at.clone().setY(at.y + 0.25), 0.9, "#ffb545");
      if (state === "unknown") mesh(new RingGeometry(0.09, 0.15, 20), material({ color: "#7d879b", side: DoubleSide }), at).rotation.x = -Math.PI / 2;
      else mesh(new SphereGeometry(on ? 0.15 : 0.11, 14, 10), material({ color: on ? "#ffe2a0" : suspect ? "#ffb545" : device.kind === "sensor" ? "#8fb8ff" : "#39414f" }), at);
      if (on) mesh(new SphereGeometry(0.42, 14, 10), material({ color: "#ffb84d", transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false }), at);
      targets.push({ id: `house:device:${device.id}`, kind: "device", name: device.label, at, size: 0.5 });
    }

    // Lanterns in a row before the front door, the most pressing in the middle's left, then on.
    const inOrder = house.actions ? lanternsInOrder(house.actions, nowMs) : [];
    const shown = inOrder.slice(0, LANTERNS_SHOWN);
    const step = Math.min(2.1, 9 / Math.max(1, shown.length));
    shown.forEach(({ action, lantern }, index) => {
      const x = (index - (shown.length - 1) / 2) * step;
      const look = LANTERN_LOOK[lantern];
      mesh(new CylinderGeometry(0.03, 0.03, 0.7, 6), material({ color: "#56607a" }), new Vector3(x, 0.35, front));
      const at = new Vector3(x, 0.86, front);
      const flame = material({ color: stale ? GREY : look.colour });
      mesh(new CylinderGeometry(0.15, 0.12, 0.3, 8), flame, at);
      mesh(new ConeGeometry(0.2, 0.14, 8), material({ color: "#2c3448" }), at.clone().setY(1.08));
      if (look.glow && !stale) {
        const halo = material({ color: look.colour, transparent: true, opacity: 0.3 * look.glow, blending: AdditiveBlending, depthWrite: false });
        mesh(new SphereGeometry(0.42, 14, 10), halo, at);
        flames.push({ material: halo, lantern, phase: index * 1.7 });
      }
      // « Nestor », « Nestor », « À la main »: where a task came from filled the view and said nothing.
      const number = index + 1;
      label([`${number}${look.sign}`], new Vector3(x, 1.24, front), Math.min(1.5, step * 0.92), stale ? "#aab3c5" : look.glow ? look.colour : "#dfe8f7", 1.35);
      (seen.lanterns as string[]).push(lantern);
      targets.push({ id: `house:action:${action.id}`, kind: "action", name: `Tâche ${number} · ${look.word}`, hint: `${number} · ${action.title}`, at, size: 0.55 });
    });
    // One sign at the door for all of them, on the ground before the lanterns.
    const more = inOrder.length - shown.length;
    label([...doorWords(house, nowMs), ...(more ? [`${shown.length} lanternes, et ${more} de plus`] : [])].slice(0, 2), new Vector3(0, -0.2, front + 1), 3);

    // One mailbox with its number, never one object per letter.
    const boxAt = new Vector3(mailX, 0.95, 2.6);
    mesh(new CylinderGeometry(0.05, 0.05, 0.8, 6), material({ color: "#56607a" }), new Vector3(mailX, 0.4, 2.6));
    mesh(new BoxGeometry(0.5, 0.36, 0.72), material({ color: stale || house.mailbox === null ? "#5b6477" : house.mailbox ? "#d98a2b" : "#3e6a78" }), boxAt);
    label([house.mailbox === null ? "?" : String(house.mailbox), house.mailbox === null ? "non lu" : "à trier"], new Vector3(mailX, 1.25, 2.6), 1.7, "#ffce85");
    targets.push({ id: "house:mailbox", kind: "mailbox", name: "Boîte aux lettres", at: boxAt, size: 0.7 });

    // The day's ring: midnight to the north, clockwise; events are arcs, the needle is now.
    const flat = (from: number, to: number, inner: number, outer: number, look: MeshBasicMaterial, y: number) => {
      const ring = mesh(new RingGeometry(inner, outer, Math.max(6, Math.ceil((to - from) * 96)), 1, Math.PI / 2 - to * Math.PI * 2, (to - from) * Math.PI * 2), look, new Vector3(0, y, 0));
      ring.rotation.x = -Math.PI / 2;
      return ring;
    };
    flat(0, 1, dayRadius - 0.04, dayRadius + 0.04, material({ color: "#54627f", side: DoubleSide }), 0);
    const on = (turn: number, radius: number, y = 0) => new Vector3(Math.sin(turn * Math.PI * 2) * radius, y, -Math.cos(turn * Math.PI * 2) * radius);
    for (const hour of [0, 6, 12, 18]) label([`${hour} h`], on(hour / 24, dayRadius + 1, 0.05), 2, "#c3d0ea", 1.3);
    let nearest: number | null = null;
    for (const event of house.day ?? []) {
      const arc = eventArc(event, nowMs);
      if (!arc) continue;
      seen.arcs = Number(seen.arcs) + 1;
      const past = Date.parse(event.endAt) <= nowMs;
      if (!past && (nearest === null || arc.from < nearest)) nearest = arc.from;
      flat(arc.from, Math.max(arc.to, arc.from + 0.008), dayRadius - 0.2, dayRadius + 0.2, material({ color: stale ? "#6d7688" : past ? "#3f4d68" : "#7fb0ff", side: DoubleSide }), 0.02);
    }
    needle = new Group();
    const hand = new Mesh(own(new ConeGeometry(0.16, 0.6, 4)), material({ color: stale ? "#8e98ad" : "#ffffff" }));
    hand.rotation.x = Math.PI / 2; // Points inward or outward along the hand's own −z.
    hand.position.set(0, 0.06, -(dayRadius - 0.55));
    hand.rotation.x = -Math.PI / 2;
    needle.add(hand);
    body.add(needle);
    needle.rotation.y = -dayTurn(nowMs) * Math.PI * 2;
    targets.push({ id: "house:day", kind: "day", name: "La journée", at: on(nearest ?? dayTurn(nowMs), dayRadius, 0.05), size: 0.8 });
    label(house.demo ? ["La maison", "DÉMO"] : stale ? ["La maison", "lecture ancienne"] : ["La maison"], new Vector3(0, 3.1, -back), 2.6); // Clear of midnight, on the ring behind it.
    targets.push({ id: "house", kind: "house", name: "La maison", at: new Vector3(0, 3.4, -back), size: 1.2 });
  }

  const world = (at: Vector3) => body.localToWorld(at.clone());
  return {
    group, update,
    tick(seconds, nowMs) {
      elapsed += seconds;
      if (needle) needle.rotation.y = -dayTurn(nowMs) * Math.PI * 2;
      for (const flame of flames) {
        // Late: the flame falters. Soon: it burns steady.
        flame.material.opacity = flame.lantern === "late" && !reduced ? 0.2 + 0.16 * Math.abs(Math.sin(elapsed * 5 + flame.phase) * Math.sin(elapsed * 2.3 + flame.phase)) : 0.3;
      }
    },
    setReducedMotion(on) { reduced = on; },
    targets: () => targets.map(({ at, ...target }) => ({ ...target, position: world(at) })),
    positionOf(id) { const found = targets.find((target) => target.id === id); return found ? world(found.at) : null; },
    summary: () => ({ ...seen }),
    dispose() { clear(); group.removeFromParent(); },
  };
}
