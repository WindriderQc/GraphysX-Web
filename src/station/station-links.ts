import {
  AdditiveBlending, CubicBezierCurve3, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, SphereGeometry, TubeGeometry, Vector3,
  type BufferGeometry, type Group, type Material,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The network's links, drawn as light (24 Dec headset test: "thin lit curves that really touch their
 * boxes; tell the Internet, the cable and the Wi-Fi apart"). Each kind has its own colour and its own
 * form, so it reads without the colour too: the Internet a thick warm line, a cable a thin blue one,
 * Wi-Fi a string of dots with nothing solid. Each solid end carries a small plug where it enters its box.
 *
 * Everything of one kind is one mesh: five draw calls for the whole network.
 */
export type LinkKind = "internet" | "cable" | "wifi";
/** An end of a link: where it touches its box, and the way it leaves it. */
export type LinkEnd = { at: Vector3; out: Vector3; id: string };
export type NetworkLink = { kind: LinkKind; from: LinkEnd; to: LinkEnd };

export const LINK_LOOK: Readonly<Record<LinkKind, { colour: string; radius: number }>> = {
  internet: { colour: "#ffe2a0", radius: 0.0038 },
  cable: { colour: "#6fd3ff", radius: 0.0021 },
  wifi: { colour: "#c6f280", radius: 0.0042 }, // A dot's radius.
};
const DOT_SPACING = 0.034;
const PLUG_RADIUS = 0.0065;

/** The curve between two ends: it leaves and enters square to its boxes, and bends softly between. */
export function linkCurve(link: NetworkLink): CubicBezierCurve3 {
  const reach = Math.min(0.32, link.from.at.distanceTo(link.to.at) * 0.42);
  return new CubicBezierCurve3(
    link.from.at.clone(),
    link.from.at.clone().addScaledVector(link.from.out, reach),
    link.to.at.clone().addScaledVector(link.to.out, reach),
    link.to.at.clone(),
  );
}

/** Draws the links into `group`. Geometries and materials go through the model's own keepers. */
export function drawLinks(group: Group, links: readonly NetworkLink[], keep: <T extends BufferGeometry>(geometry: T) => T, own: <T extends Material>(material: T) => T): void {
  const matrix = new Matrix4();
  const beads = (name: string, points: Vector3[], radius: number, colour: string) => {
    const mesh = new InstancedMesh(keep(new SphereGeometry(radius, 8, 6)), own(new MeshBasicMaterial({ color: colour })), points.length);
    mesh.name = name;
    points.forEach((point, index) => mesh.setMatrixAt(index, matrix.makeTranslation(point.x, point.y, point.z)));
    mesh.computeBoundingSphere();
    group.add(mesh);
  };
  for (const kind of ["internet", "cable"] as const) {
    const { colour, radius } = LINK_LOOK[kind];
    const own_ = links.filter((link) => link.kind === kind);
    if (own_.length === 0) continue;
    const curves = own_.map(linkCurve);
    const line = (thickness: number) => {
      const parts = curves.map((curve) => new TubeGeometry(curve, 28, thickness, 6));
      const merged = keep(mergeGeometries(parts));
      parts.forEach((part) => part.dispose());
      return merged;
    };
    const core = new Mesh(line(radius), own(new MeshBasicMaterial({ color: colour })));
    core.name = `Station.Links:${kind}`;
    // A faint sheath of light around it, so the thin line glows instead of reading as a wire.
    const glow = new Mesh(line(radius * 3.2), own(new MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.13, blending: AdditiveBlending, depthWrite: false })));
    glow.name = `Station.LinkGlow:${kind}`;
    group.add(core, glow);
    beads(`Station.LinkPlugs:${kind}`, own_.flatMap((link) => [link.from.at, link.to.at]), PLUG_RADIUS, colour);
  }
  const dots = links.filter((link) => link.kind === "wifi").flatMap((link) => {
    const curve = linkCurve(link);
    return curve.getSpacedPoints(Math.max(2, Math.round(curve.getLength() / DOT_SPACING)));
  });
  if (dots.length > 0) beads("Station.Links:wifi", dots, LINK_LOOK.wifi.radius, LINK_LOOK.wifi.colour);
}
