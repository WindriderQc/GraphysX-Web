import type { Collider, RigidBody, World } from "@dimforge/rapier3d-compat";
import RAPIER from "./rapier-runtime";
import type { PhysicsQuaternion, PhysicsVector3 } from "./physics-engine";

export interface CanContactBody {
  body: RigidBody;
  colliders: readonly { collider: Collider }[];
  trigger: boolean;
}

export interface CanContactSettings {
  scale: number;
  radius: number;
  halfHeight: number;
}

// dgNarrowPhaseCollision.cpp aligns a tangent to the slip direction.
// dgContact.cpp uses kinetic friction above 0.3 source units/s along
// that tangent. Its dynamic coefficient is 0.5 for the recovered pairs.
const SLIP_SPEED = .3;
// Web fit over the three 60 s drops, loaded platform witnesses and
// recorded lap. Use two Newton contact tolerances for the previous
// solve, and reach the kinetic coefficient at 1.8 source units/s.
const LOADED_GAP = 2 / 1024;
const SLIP_RAMP = 5;
const STATIC_FRICTION = .9;
const KINETIC_FRICTION = .5;
const VELOCITY_TOLERANCE = 1e-4;
const CONTACT_REST_SPEED = .001;

type CanMotion = {
  position: PhysicsVector3;
  rotation: PhysicsQuaternion;
  velocity: PhysicsVector3;
  angular: PhysicsVector3;
};

function magnitude(v: PhysicsVector3): number {
  return Math.hypot(v.x, v.y, v.z);
}

function distance(a: PhysicsVector3, b: PhysicsVector3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function worldContactPoint(collider: Collider, point: PhysicsVector3): PhysicsVector3 {
  const q = collider.rotation(), p = collider.translation();
  const x = 2 * (q.y * point.z - q.z * point.y);
  const y = 2 * (q.z * point.x - q.x * point.z);
  const z = 2 * (q.x * point.y - q.y * point.x);
  return {
    x: p.x + point.x + q.w * x + q.y * z - q.z * y,
    y: p.y + point.y + q.w * y + q.z * x - q.x * z,
    z: p.z + point.z + q.w * z + q.x * y - q.y * x,
  };
}

function tangentSpeed(body: RigidBody, other: RigidBody, point: PhysicsVector3, normal: PhysicsVector3): number {
  const a = body.velocityAtPoint(point), b = other.velocityAtPoint(point);
  const x = a.x - b.x, y = a.y - b.y, z = a.z - b.z;
  const normalSpeed = x * normal.x + y * normal.y + z * normal.z;
  return Math.hypot(x - normalSpeed * normal.x, y - normalSpeed * normal.y, z - normalSpeed * normal.z);
}

function slidingFriction(weightedSlip: number, impulse: number): number {
  const fraction = Math.min(1, Math.max(0, (weightedSlip / impulse - 1) / SLIP_RAMP));
  return Math.sqrt(STATIC_FRICTION - (STATIC_FRICTION - KINETIC_FRICTION) * fraction);
}

// An established sliding ball/can/support contact has two calibrated partners
// with the same authored collider coefficient. The source kinetic coefficient
// can therefore be approached on both pairs by adjusting the cylinder alone.
// Initial strikes, sticking patches, peer cylinders and edited materials retain
// the ordinary calibrated mixed-contact response.
function coupledSlidingFriction(
  world: World, record: CanContactBody, settings: CanContactSettings, ball: Collider,
): number | undefined {
  const collider = record.colliders[0].collider;
  if (!(ball.shape instanceof RAPIER.Ball) || Math.abs(collider.friction() ** 2 - STATIC_FRICTION) > 1e-5) return;
  let valid = true, supported = false, supportPatch = false, touchingBall = false;
  let impulseSum = 0, weightedSlip = 0;
  world.contactPairsWith(collider, other => {
    if (other.isSensor()) return;
    const parent = other.parent();
    if (!parent) return;
    const isBall = other.handle === ball.handle;
    world.contactPair(collider, other, (manifold, flipped) => {
      if (!parent.isFixed() && !isBall && manifold.numSolverContacts()) valid = false;
      const normal = manifold.normal();
      const horizontal = parent.isFixed() && Math.abs(normal.y) > .7;
      if (horizontal) {
        for (let i = 0; i < manifold.numSolverContacts(); i++) {
          if (manifold.solverContactDist(i) <= .002 * settings.scale) supportPatch = true;
        }
      }
      const first = flipped ? other : collider, second = flipped ? collider : other;
      for (let i = 0; i < manifold.numContacts(); i++) {
        const impulse = manifold.contactImpulse(i);
        if (impulse <= 0 || manifold.contactDist(i) > LOADED_GAP * settings.scale) continue;
        if ((!parent.isFixed() && !isBall) || Math.abs(other.friction() ** 2 - KINETIC_FRICTION) > 1e-5) {
          valid = false;
          continue;
        }
        const local1 = manifold.localContactPoint1(i), local2 = manifold.localContactPoint2(i);
        if (!local1 || !local2) {
          valid = false;
          continue;
        }
        const p1 = worldContactPoint(first, local1), p2 = worldContactPoint(second, local2);
        const point = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2, z: (p1.z + p2.z) / 2 };
        const slip = tangentSpeed(record.body, parent, point, normal) / (SLIP_SPEED * settings.scale);
        if (slip <= 1) valid = false;
        impulseSum += impulse;
        weightedSlip += impulse * slip;
        touchingBall ||= isBall;
        supported ||= horizontal;
      }
    });
  });
  if (valid && supportPatch && supported && touchingBall) return slidingFriction(weightedSlip, impulseSum);
}

function upright(rotation: PhysicsQuaternion): boolean {
  const { x, y, z, w } = rotation;
  // The cylinder's local Y axis must be vertical, with either cap downward.
  return Math.hypot(2 * (x * y - w * z), 2 * (y * z + w * x)) < 1e-5;
}

function hasContact(world: World, collider: Collider): boolean {
  let touching = false;
  world.contactPairsWith(collider, other => {
    if (other.isSensor()) return;
    world.contactPair(collider, other, manifold => {
      if (manifold.numSolverContacts() > 0) touching = true;
    });
  });
  return touching;
}

// The center of mass must project onto the flat core of the fixed face.
// A cap can extend beyond the edge while its contact polygon supports it.
function supportsCenter(support: Collider, point: PhysicsVector3): boolean {
  const shape = support.shape;
  if (!(shape instanceof RAPIER.Cuboid || shape instanceof RAPIER.RoundCuboid)) return false;
  const q = support.rotation();
  if (!upright(q)) return false;
  const p = support.translation();
  const x = point.x - p.x, y = point.y - p.y, z = point.z - p.z;
  // Rotate the cylinder center into the support's local frame.
  const localX = (1 - 2 * (q.y ** 2 + q.z ** 2)) * x
    + 2 * (q.x * q.y + q.w * q.z) * y + 2 * (q.x * q.z - q.w * q.y) * z;
  const localZ = 2 * (q.x * q.z + q.w * q.y) * x
    + 2 * (q.y * q.z - q.w * q.x) * y + (1 - 2 * (q.x ** 2 + q.y ** 2)) * z;
  return Math.abs(localX) <= shape.halfExtents.x && Math.abs(localZ) <= shape.halfExtents.z;
}

function flatSupport(world: World, collider: Collider, point: PhysicsVector3, settings: CanContactSettings): boolean {
  const angles: number[] = [];
  let support: Collider | undefined;
  let mixed = false;
  world.contactPairsWith(collider, other => {
    if (other.isSensor()) return;
    world.contactPair(collider, other, manifold => {
      if (!manifold.numSolverContacts()) return;
      const normal = manifold.normal();
      if (!other.parent()?.isFixed() || Math.abs(normal.y) < .999
        || (support && support.handle !== other.handle)) {
        mixed = true;
        return;
      }
      support = other;
      for (let i = 0; i < manifold.numSolverContacts(); i++) {
        const p = manifold.solverContactPoint(i);
        const x = p.x - point.x, z = p.z - point.z;
        if (Math.hypot(x, z) > settings.scale * 1e-3) angles.push(Math.atan2(z, x));
      }
    });
  });
  if (mixed || !support || angles.length < 3 || !supportsCenter(support, point)) return false;
  // The contact polygon must surround the center of mass. Unsupported
  // overhangs, walls, moving cans and the two-cell seam keep the solver result.
  angles.sort((a, b) => a - b);
  return angles.every((angle, i) =>
    (i + 1 < angles.length ? angles[i + 1] - angle : angles[0] + 2 * Math.PI - angle) < Math.PI - .05);
}

function motion(body: RigidBody, collider: Collider, world: World, scale: number): CanMotion | null {
  if (body.isSleeping() || !body.isDynamic()) return null;
  const rotation = body.rotation();
  const velocity = body.linvel();
  const angular = body.angvel();
  if (!upright(rotation)
    || Math.hypot(velocity.x, velocity.z) >= VELOCITY_TOLERANCE * scale
    || magnitude(angular) >= VELOCITY_TOLERANCE
    || velocity.y >= -CONTACT_REST_SPEED * scale || hasContact(world, collider)) return null;
  return {
    position: body.translation(), rotation, velocity, angular,
  };
}

/** One fixed Rapier step for the opted-in archived cans. All overrides are
 * transient, and the collision partners, transforms and material values in
 * the authored document remain the ordinary engine definitions.
 */
export function prepareCanContactStep(
  world: World,
  cans: ReadonlyMap<CanContactBody, CanContactSettings>,
  bodies: Iterable<CanContactBody>,
  dt: number,
): { restoreFriction(): void; finish(): void } {
  const canHandles = new Map([...cans].map(([record]) => [record.body.handle, record]));
  const otherMovers = [...bodies].filter(record =>
    !record.trigger && !cans.has(record) && !record.body.isFixed());
  const loads = new Map<CanContactBody, { impulse: number; weightedSlip: number; sticking: boolean }>();
  const protectedCans = new Set<CanContactBody>();
  const previous = new Map<CanContactBody, CanMotion>();
  const coupled = new Map<Collider, number>();

  for (const [record, settings] of cans) {
    const body = record.body;
    const collider = record.colliders[0].collider;
    if (body.isSleeping() || !body.isDynamic()) continue;
    const state = motion(body, collider, world, settings.scale);
    if (state) previous.set(record, state);
    const velocity = body.linvel();
    const spinTravel = magnitude(body.angvel()) * Math.hypot(settings.radius, settings.halfHeight) * dt;
    // Preserve the calibrated ball/can pair when another moving body can
    // participate in this tick. Rapier exposes a single collider coefficient.
    const approaching = [];
    for (const other of otherMovers) {
      const prediction = distance(velocity, other.body.linvel()) * dt + spinTravel + .003 * settings.scale;
      if (other.colliders.some(({ collider: target }) => collider.contactCollider(target, prediction))) {
        protectedCans.add(record);
        approaching.push(other);
      }
    }
    if (approaching.length === 1 && approaching[0].colliders.length === 1) {
      const coefficient = coupledSlidingFriction(world, record, settings, approaching[0].colliders[0].collider);
      if (coefficient !== undefined) coupled.set(collider, coefficient);
    }
    world.contactPairsWith(collider, other => {
      if (other.isSensor()) return;
      const parent = other.parent();
      if (!parent) return;
      const peer = canHandles.get(parent.handle);
      if (!parent.isFixed() && !peer) {
        protectedCans.add(record);
        return;
      }
      world.contactPair(collider, other, (manifold, flipped) => {
        const n = manifold.normal();
        const first = flipped ? other : collider, second = flipped ? collider : other;
        const threshold = SLIP_SPEED * Math.max(settings.scale, peer ? cans.get(peer)!.scale : settings.scale);
        for (let i = 0; i < manifold.numContacts(); i++) {
          // Use the raw points with a measured normal impulse in the previous
          // solve. Speculative, unloaded contacts have no established regime.
          // Raw and solver contact indices are independent.
          const impulse = manifold.contactImpulse(i);
          if (manifold.contactDist(i) > LOADED_GAP * settings.scale || impulse <= 0) continue;
          const local1 = manifold.localContactPoint1(i), local2 = manifold.localContactPoint2(i);
          if (!local1 || !local2) continue;
          const p1 = worldContactPoint(first, local1), p2 = worldContactPoint(second, local2);
          const point = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2, z: (p1.z + p2.z) / 2 };
          const slip = tangentSpeed(body, parent, point, n);
          // Each awake cylinder contributes its loaded patch to both
          // participants. A moving pair thus has two observations, a fixed
          // support one. Keep static friction if any loaded point sticks.
          for (const can of peer ? [record, peer] : [record]) {
            const load = loads.get(can) ?? { impulse: 0, weightedSlip: 0, sticking: false };
            load.impulse += impulse;
            load.weightedSlip += impulse * slip / threshold;
            load.sticking ||= slip <= threshold;
            loads.set(can, load);
          }
        }
      });
    });
  }

  const overridden = new Map<Collider, number>();
  for (const [record, load] of loads) {
    if (load.sticking || protectedCans.has(record)) continue;
    const collider = record.colliders[0].collider;
    const friction = collider.friction();
    const coefficient = slidingFriction(load.weightedSlip, load.impulse);
    if (friction > coefficient) {
      overridden.set(collider, friction);
      collider.setFriction(coefficient);
    }
  }
  for (const [collider, coefficient] of coupled) {
    const friction = collider.friction();
    if (friction > coefficient) {
      overridden.set(collider, friction);
      collider.setFriction(coefficient);
    }
  }
  return {
    restoreFriction() {
      for (const [collider, friction] of overridden) collider.setFriction(friction);
    },
    finish() {
      let changed = false;
      for (const [record, state] of previous) {
        const body = record.body;
        if (body.isSleeping() || !body.isDynamic()) continue;
        const settings = cans.get(record)!;
        const collider = record.colliders[0].collider;
        if (!flatSupport(world, collider, state.position, settings)) continue;
        // Newton's measured cap contacts nearly cancel their lateral impulses
        // on a supported vertical arrival. Preserve that response, leaving the
        // solver's vertical rebound and all oblique/mixed impacts intact.
        const p = body.translation();
        const v = body.linvel();
        const w = body.angvel();
        if (Math.hypot(v.x, v.z, w.x, w.y, w.z) || p.x !== state.position.x || p.z !== state.position.z) {
          body.setLinvel({ x: state.velocity.x, y: v.y, z: state.velocity.z }, false);
          body.setAngvel(state.angular, false);
          body.setTranslation({
            x: state.position.x + state.velocity.x * dt,
            y: p.y,
            z: state.position.z + state.velocity.z * dt,
          }, false);
          body.setRotation(state.rotation, false);
          changed = true;
        }
      }
      if (changed) world.propagateModifiedBodyPositionsToColliders();
    },
  };
}
