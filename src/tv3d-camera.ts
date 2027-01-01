import type { Box3, Vector3 } from "three";

type Point = [number, number, number];

// TV3D uses the supplied heading even with bAddRotation=true. Convert +Z to Web -Z.
export function tv3dAroundMesh(center: Point, degrees: number, radius: number, altitude = 0): Point {
  const angle = degrees * Math.PI / 180;
  return [center[0] + radius * Math.cos(angle), center[1] + altitude, center[2] - radius * Math.sin(angle)];
}

// ChaseCamera with progressive speed 2 approaches the center on each render.
// The selector switches skies on the first intersection with the icon bounds.
export function chaseSkyIcon(eye: Vector3, center: Vector3, bounds: Box3, seconds: number): boolean {
  eye.lerp(center, Math.min(1, 2 * seconds));
  return bounds.containsPoint(eye);
}
