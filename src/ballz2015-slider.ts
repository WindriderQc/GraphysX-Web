import type { AgentWorldEntityDefinition, AgentWorldJointDefinition, AgentWorldPhysics, AgentWorldVector3 } from "./agent-world-runtime";
import type { PhysicsBodyHandle, PhysicsEngine, PhysicsStateHandle } from "./physics/physics-engine";
import source from "../server/ballz2015-host.json";

const lift = source.elevator;
export const BALLZ2015_LIFT = "ballz2015-lift-floor";
export const BALLZ2015_LIFT_FOOT = "ballz2015-lift-foot";
export const BALLZ2015_LIFT_JOINT = "ballz2015-slider-joint";
export const BALLZ2015_LIFT_TEST_BALL = "ballz2015-lift-test-ball";
export const BALLZ2015_LIFT_TEST_DRIVER = "ballz2015-lift-test-driver";
export const BALLZ2015_LIFT_TAG = "ballz2015-lift";
export const BALLZ2015_LIFT_HALF_HEIGHT = lift.size[1] / 2;
export const BALLZ2015_FALL_Y = lift.footPosition[1] - 3;

export const liftPositionAtNativeZ = (z: number): AgentWorldVector3 => [
  lift.position[0] + (z - lift.position[2]) * lift.axis[0] / lift.axis[2],
  lift.position[1] + (z - lift.position[2]) * lift.axis[1] / lift.axis[2],
  -z,
];
const axisLength = Math.hypot(...lift.axis);
const [axisX, axisY, axisZ] = lift.axis.map(value => value / axisLength);
const requestAlongAxis = lift.requestedVelocity.reduce((sum, value, index) => sum + value * lift.axis[index] / axisLength, 0);
export const ballz2015LiftVelocity = { x: axisX * requestAlongAxis, y: axisY * requestAlongAxis, z: -axisZ * requestAlongAxis };

export const ballz2015LiftJoint: AgentWorldJointDefinition = {
  id: BALLZ2015_LIFT_JOINT,
  type: "prismatic",
  bodyA: BALLZ2015_LIFT,
  bodyB: BALLZ2015_LIFT_FOOT,
  anchorB: [
    lift.position[0] - lift.footPosition[0],
    lift.position[1] - lift.footPosition[1],
    lift.footPosition[2] - lift.position[2],
  ],
  axis: [axisX, axisY, -axisZ],
};

function originalInertia(mass: number, [x, y, z]: number[]): AgentWorldVector3 {
  const factor = .7 * mass / 12;
  return [factor * (y*y + z*z), factor * (x*x + z*z), factor * (x*x + y*y)];
}

// Linear damping in Rapier is an effective per-second rate. Newton's public
// damping coefficient has a different scale, so use the measured coast rate.
const damping = .5;

export function ballz2015LiftPhysics(linked = false): { platform: AgentWorldPhysics; foot: AgentWorldPhysics } {
  const mass = .5;
  const friction = linked ? .8 : .5 ** 2 / .55;
  const restitution = linked ? .36 : .4 ** 2 / .26;
  return {
    platform: {
      mode: "dynamic", mass, gravityScale: 0, material: "ground", friction, restitution,
      principalInertia: originalInertia(mass, lift.size), linearDamping: damping, angularDamping: damping,
      linearVelocity: [0, 0, 0], angularVelocity: [0, 0, 0],
    },
    foot: { mode: "static", material: "ground", friction: .5 ** 2 / friction, restitution: .4 ** 2 / restitution },
  };
}

export function ballz2015LiftTrial(linked: boolean): { platformPosition: AgentWorldVector3; ball: AgentWorldEntityDefinition } {
  // The sibling build uses its smaller ball with the contact callback enabled.
  // Start that trial near GATE1 so it can exercise the cutoff before slipping off.
  const radius = linked ? .02 : .1;
  const mass = linked ? 1 : 5;
  const platformPosition = liftPositionAtNativeZ(linked ? lift.gateZ - .4 : lift.position[2]);
  const [x, y, z] = platformPosition;
  return {
    platformPosition,
    ball: {
      id: linked ? BALLZ2015_LIFT_TEST_DRIVER : BALLZ2015_LIFT_TEST_BALL,
      type: "sphere",
      label: linked ? "Bille d’essai · porte haute" : "Bille d’essai · BallZ2015",
      geometry: { radius },
      transform: { position: [x, y + BALLZ2015_LIFT_HALF_HEIGHT + radius + .035, z] },
      material: { color: "#dfffe9", emissive: "#80cf93", emissiveIntensity: .35 },
      physics: {
        mode: "dynamic", material: "ball", mass, principalInertia: originalInertia(mass, [radius, radius, radius]),
        friction: linked ? .8 : .55, restitution: linked ? .25 : .26, linearDamping: damping, angularDamping: damping,
      },
    },
  };
}

/** The surviving active controller drives on contact and releases at GATE1. */
export class Ballz2015SliderDrive {
  private platform?: PhysicsBodyHandle;
  private ball?: PhysicsBodyHandle;
  private released = false;
  private readonly contacts: PhysicsStateHandle[] = [];

  step(physics: PhysicsEngine, platform: PhysicsBodyHandle, ball: PhysicsBodyHandle, platformZ: number): "driving" | "released" | undefined {
    if (platform !== this.platform || ball !== this.ball) {
      this.platform = platform;
      this.ball = ball;
      this.released = false;
    }
    if (this.released) return;
    physics.readContacts(ball, this.contacts);
    if (!this.contacts.includes(platform)) return;
    if (platformZ <= -lift.gateZ) {
      this.released = true;
      return "released";
    }
    physics.writeLinearVelocity(platform, ballz2015LiftVelocity, true);
    return "driving";
  }
}
