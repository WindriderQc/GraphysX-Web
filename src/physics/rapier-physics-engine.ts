import type {
  Collider,
  ColliderDesc,
  ImpulseJoint,
  KinematicCharacterController,
  RigidBody,
  RigidBodyDesc,
  World,
} from "@dimforge/rapier3d-compat";
import RAPIER from "./rapier-runtime";
import { RapierVehicleFleet } from "./rapier-vehicles";
import { prepareCanContactStep, type CanContactSettings } from "./rapier-can-contacts";
import { validateVehicleDefinition } from "../../server/vehicle-definition.mjs";
import {
  createRapierConvexHullColliderDesc,
  createRapierTrimeshColliderDesc,
} from "./rapier-mesh-primitives";
import type {
  PhysicsAabb,
  PhysicsBodyDefinition,
  PhysicsBodyHandle,
  PhysicsCharacterDefinition,
  PhysicsCharacterHandle,
  PhysicsCharacterMove,
  PhysicsEngine,
  PhysicsEngineState,
  PhysicsJointDefinition,
  PhysicsJointHandle,
  PhysicsMaterialDefinition,
  PhysicsQuaternion,
  PhysicsShapeDefinition,
  PhysicsSleepState,
  PhysicsStateHandle,
  PhysicsStepOptions,
  PhysicsTransform,
  PhysicsVector3,
  PhysicsVehicleDefinition,
  PhysicsVehicleInput,
  PhysicsVehicleReadout,
} from "./physics-engine";

export interface RapierPhysicsEngineOptions {
  gravity?: PhysicsVector3;
  allowSleep?: boolean;
  defaultMaterial?: PhysicsMaterialDefinition;
}

const FALLBACK_MATERIAL: PhysicsMaterialDefinition = {
  id: "default",
  friction: 0.18,
  restitution: 0.28,
};

const IDENTITY_ROTATION: PhysicsQuaternion = { x: 0, y: 0, z: 0, w: 1 };
const MAX_AABB = Number.MAX_VALUE;
const PLANE_AXIS_EPSILON = 1e-10;
/** A contact point this close (metres) counts as touching; farther ones are speculative. */
const CONTACT_TOUCH_DISTANCE = 0.01;
/** Saved states name the exact solver build: Rapier snapshots do not cross versions. */
const STATE_FORMAT = `rapier3d-compat/${RAPIER.version()}`;

type FiniteShapeBounds = {
  kind: "finite";
  center: PhysicsVector3;
  halfExtents: PhysicsVector3;
};

type PlaneShapeBounds = { kind: "plane" };
type ShapeBounds = FiniteShapeBounds | PlaneShapeBounds;

type RapierColliderRecord = {
  collider: Collider;
  bounds: ShapeBounds;
};

type RapierBodyRecord = {
  body: RigidBody;
  colliders: RapierColliderRecord[];
  /** Trigger colliders stay sensors whatever {@link RapierPhysicsEngine.setBodyCollision} says. */
  trigger: boolean;
};

type ResolvedCharacterDefinition = Required<Omit<PhysicsCharacterDefinition, "position">>;

type RapierCharacterRecord = {
  body: RigidBody;
  collider: Collider;
  controller: KinematicCharacterController;
  definition: ResolvedCharacterDefinition;
};

type RapierJointRecord = {
  joint: ImpulseJoint;
  first: PhysicsBodyHandle;
  second: PhysicsBodyHandle;
};

type PreparedShape = {
  descriptor: ColliderDesc;
  bounds: ShapeBounds;
  massWeight: number;
};

/**
 * Rapier implementation of the engine-neutral AgentWorld physics seam.
 *
 * Construction is asynchronous because the compat build initializes a WASM module. Callers
 * receive an instance only after that module is ready; no partially initialized world escapes.
 * Collider coefficients are the square roots of authored coefficients and every collider uses
 * Rapier's Multiply rule, yielding GraphysX's geometric mean for each contacting surface pair.
 */
export class RapierPhysicsEngine implements PhysicsEngine {
  private world: World;
  private readonly bodies = new Map<PhysicsBodyHandle, RapierBodyRecord>();
  private readonly characters = new Map<PhysicsCharacterHandle, RapierCharacterRecord>();
  private readonly joints = new Map<PhysicsJointHandle, RapierJointRecord>();
  private readonly forcedBodies = new Set<RigidBody>();
  private readonly bounceLimits = new Map<RapierBodyRecord, number>();
  private readonly rotationLimited = new Map<RapierBodyRecord, number>();
  private readonly landingBodies = new Set<RapierBodyRecord>();
  private readonly canContacts = new Map<RapierBodyRecord, CanContactSettings>();
  private readonly materials = new Map<string, PhysicsMaterialDefinition>();
  private readonly defaultMaterial: PhysicsMaterialDefinition;
  private readonly allowSleep: boolean;
  private readonly vehicles = new RapierVehicleFleet(() => this.world, handle => this.recordFor(handle).body);
  private accumulator = 0;
  private disposed = false;

  constructor(options: RapierPhysicsEngineOptions = {}) {
    const gravity = options.gravity ?? { x: 0, y: -9.81, z: 0 };
    assertVector(gravity, "Gravity");
    this.world = new RAPIER.World(toRapierVector(gravity));
    this.allowSleep = options.allowSleep ?? true;
    this.defaultMaterial = normalizeMaterial(options.defaultMaterial ?? FALLBACK_MATERIAL);
    this.materials.set(this.defaultMaterial.id, this.defaultMaterial);
  }

  static async create(options: RapierPhysicsEngineOptions = {}): Promise<RapierPhysicsEngine> {
    return new RapierPhysicsEngine(options);
  }

  createBody(definition: PhysicsBodyDefinition): PhysicsBodyHandle {
    this.assertLive();
    const material = definition.material
      ? this.ensureMaterial(definition.material)
      : this.defaultMaterial;
    const { bodyDescriptor, dynamic, trigger, mass, preparedShapes, hasAuthoredInertia, rotationReduction } = prepareBody(definition, this.allowSleep);
    const massWeightTotal = preparedShapes.reduce((total, shape) => total + shape.massWeight, 0);

    const body = this.world.createRigidBody(bodyDescriptor);
    const colliders: RapierColliderRecord[] = [];
    try {
      for (const prepared of preparedShapes) {
        const descriptor = prepared.descriptor
          .setSensor(trigger)
          .setFriction(Math.sqrt(material.friction))
          .setRestitution(Math.sqrt(material.restitution))
          .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply)
          .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Multiply);

        if (dynamic && !hasAuthoredInertia) {
          // Assign the requested total mass across compound shapes by approximate volume.
          // Rapier then derives each collider's inertia and includes shape offsets correctly.
          const weight = massWeightTotal > 0 ? prepared.massWeight / massWeightTotal : 1 / preparedShapes.length;
          descriptor.setMass(mass * weight);
        } else {
          descriptor.setDensity(0);
        }

        colliders.push({
          collider: this.world.createCollider(descriptor, body),
          bounds: prepared.bounds,
        });
      }
      // With zero-density colliders Rapier defers additional mass until stepping.
      // A force applied on the first tick must already see the authored mass.
      if (hasAuthoredInertia) body.recomputeMassPropertiesFromColliders();
    } catch (error) {
      this.world.removeRigidBody(body);
      throw error;
    }

    const handle = Object.freeze({}) as PhysicsBodyHandle;
    const record = { body, colliders, trigger };
    this.bodies.set(handle, record);
    if (definition.scene3dLanding && !trigger && definition.shapes.length === 1
      && definition.shapes[0].kind === (dynamic ? "convex" : "box")) this.landingBodies.add(record);
    if (definition.bounceThreshold && !trigger) this.bounceLimits.set(record, definition.bounceThreshold);
    if (dynamic && rotationReduction !== undefined) this.rotationLimited.set(record, rotationReduction);
    const can = definition.shapes[0];
    if (dynamic && definition.newtonCanContactScale !== undefined && definition.shapes.length === 1
      && can.kind === "cylinder" && can.radiusTop === can.radiusBottom && !can.offset && !can.rotation) {
      this.canContacts.set(record, { scale: definition.newtonCanContactScale, radius: can.radiusTop, halfHeight: can.height / 2 });
    }
    return handle;
  }

  resetEmptyWorld(): void {
    this.assertLive();
    if (this.bodies.size || this.characters.size || this.joints.size) return;
    const previous = this.world;
    this.world = new RAPIER.World(toRapierVector(previous.gravity));
    this.accumulator = 0;
    previous.free();
  }

  removeBody(handle: PhysicsBodyHandle): void {
    this.assertLive();
    const record = this.recordFor(handle);
    for (const [jointHandle, joint] of [...this.joints]) {
      if (joint.first === handle || joint.second === handle) this.removeJoint(jointHandle);
    }
    this.forcedBodies.delete(record.body);
    this.bounceLimits.delete(record);
    this.rotationLimited.delete(record);
    this.landingBodies.delete(record);
    this.canContacts.delete(record);
    this.vehicles.remove(handle);
    this.world.removeRigidBody(record.body);
    this.bodies.delete(handle);
  }

  createJoint(first: PhysicsBodyHandle, second: PhysicsBodyHandle, definition: PhysicsJointDefinition): PhysicsJointHandle {
    this.assertLive();
    if (first === second) throw new Error("A physics joint requires two different bodies");
    const firstBody = this.recordFor(first).body;
    const secondBody = this.recordFor(second).body;
    const data = createJointData(definition);
    const joint = this.world.createImpulseJoint(data, firstBody, secondBody, true);
    // Jointed bodies commonly meet at their anchor. Letting their colliders solve that
    // intentional contact as a penetration can lock an otherwise free hinge in place.
    // A sliding body can run into its fixed support at the end of travel.
    joint.setContactsEnabled(definition.kind === "prismatic");
    const handle = Object.freeze({}) as PhysicsJointHandle;
    this.joints.set(handle, { joint, first, second });
    return handle;
  }

  configureVehicle(handle: PhysicsBodyHandle, definition: PhysicsVehicleDefinition | null): void { this.vehicles.configure(handle, definition); }
  driveVehicle(handle: PhysicsBodyHandle, input: PhysicsVehicleInput): void { this.recordFor(handle); this.vehicles.drive(handle, input); }
  readVehicle(handle: PhysicsBodyHandle): PhysicsVehicleReadout | null { this.recordFor(handle); return this.vehicles.read(handle); }

  removeJoint(handle: PhysicsJointHandle): void {
    this.assertLive();
    const record = this.joints.get(handle);
    if (!record) throw new Error("Unknown or removed physics joint handle");
    if (record.joint.isValid()) this.world.removeImpulseJoint(record.joint, true);
    this.joints.delete(handle);
  }

  // Ball/ground and ball/plane both use calibrated pairs. Their geometric
  // mean leaves plane/ground at 0.3125 friction and 0.18 restitution.
  // Adjust only an isolated landing, preserving authored edits and strikes.
  private prepareLandings(dt: number): () => void {
    const changed = new Map<Collider, [number, number]>();
    const original = (c: Collider) => Math.abs(c.friction() ** 2 - .3125) < 1e-6
      && Math.abs(c.restitution() ** 2 - .18) < 1e-6;
    this.world.propagateModifiedBodyPositionsToColliders();
    for (const plane of this.landingBodies) {
      if (!plane.body.isDynamic() || plane.body.isSleeping()) continue;
      const hull = plane.colliders[0].collider;
      if (!original(hull)) continue;
      const velocity = plane.body.linvel();
      // Only query the rest of a Suzanne scene near the floor.
      let floor: Collider | undefined;
      const travel = Math.hypot(velocity.x, velocity.y, velocity.z) * dt + .02;
      for (const ground of this.landingBodies) {
        if (!ground.body.isFixed()) continue;
        const surface = ground.colliders[0].collider;
        const hit = hull.contactCollider(surface, travel);
        if (hit && hit.normal1.y < -.999 && original(surface)) {
          floor = surface;
          break;
        }
      }
      if (!floor) continue;
      let mixed = false;
      for (const other of this.bodies.values()) {
        if (other === plane || other.trigger) continue;
        const v = other.body.linvel();
        const reach = Math.hypot(v.x - velocity.x, v.y - velocity.y, v.z - velocity.z) * dt + .02;
        if (other.colliders.some(({ collider }) => collider !== floor && hull.contactCollider(collider, reach))) {
          mixed = true;
          break;
        }
      }
      if (mixed) continue;
      changed.set(hull, [hull.friction(), hull.restitution()]);
      hull.setFriction(.55 / floor.friction());
      hull.setRestitution(.4 / floor.restitution());
    }
    return () => {
      for (const [hull, [friction, restitution]] of changed) {
        hull.setFriction(friction);
        hull.setRestitution(restitution);
      }
    };
  }

  // Rapier JS exposes collider coefficients, not a per-contact restitution override.
  // Multiplication allows either endpoint to suppress a slow rebound.
  // Preserve both endpoints of fast pairs, including shared track colliders.
  private stepWithBounceThreshold(dt: number): void {
    const muted = new Map<Collider, number>();
    const fast = new Set<Collider>();
    this.world.propagateModifiedBodyPositionsToColliders();
    for (const [actor, threshold] of this.bounceLimits) {
      if (!actor.body.isDynamic() || actor.body.isSleeping()) continue;
      const velocity = actor.body.linvel();
      for (const { collider } of actor.colliders) {
        for (const [other, limit] of this.bounceLimits) {
          if (other === actor) continue;
          const v = other.body.linvel();
          const x = velocity.x - v.x, y = velocity.y - v.y, z = velocity.z - v.z;
          // One tick of travel plus two Unity contact offsets.
          const distance = Math.hypot(x, y, z) * dt + .02;
          for (const target of other.colliders) {
            const normal = collider.contactCollider(target.collider, distance)?.normal1;
            if (!normal) continue;
            const approach = x * normal.x + y * normal.y + z * normal.z;
            if (approach <= 0) continue;
            if (approach <= Math.max(threshold, limit)) {
              muted.set(collider, collider.restitution());
              muted.set(target.collider, target.collider.restitution());
            } else {
              fast.add(collider);
              fast.add(target.collider);
            }
          }
        }
      }
    }
    for (const collider of fast) muted.delete(collider);
    for (const collider of muted.keys()) collider.setRestitution(0);
    try { this.world.step(); }
    finally { for (const [collider, value] of muted) collider.setRestitution(value); }
  }

  step(deltaSeconds: number, options: PhysicsStepOptions = {}): void {
    this.assertLive();
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
      throw new Error("Physics delta must be a finite non-negative number");
    }
    if (deltaSeconds === 0) return;

    const fixedTimeStep = positive(options.fixedTimeStep ?? 1 / 60, "Fixed time step");
    const maxSubSteps = Math.max(1, Math.floor(positive(options.maxSubSteps ?? 4, "Maximum substeps")));
    this.world.timestep = fixedTimeStep;
    this.accumulator += deltaSeconds;

    let substeps = 0;
    while (this.accumulator >= fixedTimeStep && substeps < maxSubSteps) {
      this.vehicles.step(fixedTimeStep);
      const restoreLandings = this.landingBodies.size ? this.prepareLandings(fixedTimeStep) : undefined;
      const canStep = this.canContacts.size
        ? prepareCanContactStep(this.world, this.canContacts, this.bodies.values(), fixedTimeStep) : undefined;
      const canRotations = this.canContacts.size ? new Map([...this.canContacts.keys()]
        .map(record => [record, record.body.rotation()])) : undefined;
      try {
        if (this.bounceLimits.size) this.stepWithBounceThreshold(fixedTimeStep);
        else this.world.step();
      } finally {
        canStep?.restoreFriction();
        restoreLandings?.();
      }
      canStep?.finish();
      // dgBody::IntegrateVelocity reduces the whole vector repeatedly.
      // Rapier exposes the post-contact velocity after integrating the pose.
      // Keep the reduction inside the fixed-step loop, including catch-up frames.
      let correctedCanRotation = false;
      for (const [record, reduction] of this.rotationLimited) {
        const { body } = record;
        if (body.isSleeping()) continue;
        const w = body.angvel();
        const angle = Math.hypot(w.x, w.y, w.z) * fixedTimeStep;
        if (Number.isFinite(angle) && angle > Math.PI / 4) {
          const factor = reduction ** Math.ceil(Math.log((Math.PI / 4) / angle) / Math.log(reduction));
          const limited = { x: w.x * factor, y: w.y * factor, z: w.z * factor };
          body.setAngvel(limited, false);
          const start = canRotations?.get(record);
          if (start) {
            // Newton reduces omega before integrating the cylinder orientation.
            // Rapier has already integrated this step, so apply the measured
            // limited world-axis rotation to the pose at the start of the tick.
            body.setRotation(integrateWorldRotation(start, limited, fixedTimeStep), false);
            correctedCanRotation = true;
          }
        }
      }
      if (correctedCanRotation) this.world.propagateModifiedBodyPositionsToColliders();
      // Rapier user forces/torques persist until reset, while the engine contract models
      // applyForce as a one-step input. Reset after every internal step so catch-up frames do
      // not apply one frame's force two to four times or accumulate it forever.
      for (const body of this.forcedBodies) {
        body.resetForces(false);
        body.resetTorques(false);
      }
      this.forcedBodies.clear();
      this.accumulator -= fixedTimeStep;
      substeps += 1;
    }

    // Cannon drops excess whole timesteps when the substep budget is exhausted. Matching that
    // behavior prevents a slow frame from creating an ever-growing physics backlog.
    this.accumulator %= fixedTimeStep;
  }

  setGravity(gravity: PhysicsVector3): void {
    this.assertLive();
    assertVector(gravity, "Gravity");
    this.world.gravity.x = gravity.x;
    this.world.gravity.y = gravity.y;
    this.world.gravity.z = gravity.z;
  }

  readGravity(out: PhysicsVector3): void {
    this.assertLive();
    copyVector(this.world.gravity, out);
  }

  writeTransform(handle: PhysicsBodyHandle, transform: PhysicsTransform, wake = true): void {
    const body = this.recordFor(handle).body;
    const normalized = normalizeTransform(transform);
    body.setTranslation(toRapierVector(normalized.position), wake);
    body.setRotation(normalized.rotation, wake);
  }

  readTransform(handle: PhysicsBodyHandle, out: PhysicsTransform): void {
    const body = this.recordFor(handle).body;
    copyVector(body.translation(), out.position);
    copyQuaternion(body.rotation(), out.rotation);
  }

  writeLinearVelocity(handle: PhysicsBodyHandle, velocity: PhysicsVector3, wake = true): void {
    assertVector(velocity, "Linear velocity");
    this.recordFor(handle).body.setLinvel(toRapierVector(velocity), wake);
  }

  readLinearVelocity(handle: PhysicsBodyHandle, out: PhysicsVector3): void {
    copyVector(this.recordFor(handle).body.linvel(), out);
  }

  writeAngularVelocity(handle: PhysicsBodyHandle, velocity: PhysicsVector3, wake = true): void {
    assertVector(velocity, "Angular velocity");
    this.recordFor(handle).body.setAngvel(toRapierVector(velocity), wake);
  }

  readAngularVelocity(handle: PhysicsBodyHandle, out: PhysicsVector3): void {
    copyVector(this.recordFor(handle).body.angvel(), out);
  }

  applyForce(handle: PhysicsBodyHandle, force: PhysicsVector3, worldPoint?: PhysicsVector3): void {
    assertVector(force, "Force");
    const body = this.recordFor(handle).body;
    if (worldPoint) {
      assertVector(worldPoint, "Force application point");
      body.addForceAtPoint(toRapierVector(force), toRapierVector(worldPoint), true);
    } else {
      body.addForce(toRapierVector(force), true);
    }
    this.forcedBodies.add(body);
  }

  applyImpulse(handle: PhysicsBodyHandle, impulse: PhysicsVector3, worldPoint?: PhysicsVector3): void {
    assertVector(impulse, "Impulse");
    const body = this.recordFor(handle).body;
    if (worldPoint) {
      assertVector(worldPoint, "Impulse application point");
      body.applyImpulseAtPoint(toRapierVector(impulse), toRapierVector(worldPoint), true);
    } else {
      body.applyImpulse(toRapierVector(impulse), true);
    }
  }

  readAabb(handle: PhysicsBodyHandle, out: PhysicsAabb): void {
    const record = this.recordFor(handle);
    this.world.propagateModifiedBodyPositionsToColliders();
    out.min.x = MAX_AABB;
    out.min.y = MAX_AABB;
    out.min.z = MAX_AABB;
    out.max.x = -MAX_AABB;
    out.max.y = -MAX_AABB;
    out.max.z = -MAX_AABB;

    for (const item of record.colliders) {
      if (item.bounds.kind === "plane") {
        unionPlaneAabb(item.collider, out);
      } else {
        unionFiniteAabb(item.collider, item.bounds, out);
      }
    }
  }

  setBodyMotion(handle: PhysicsBodyHandle, motion: "dynamic" | "kinematic"): void {
    const body = this.recordFor(handle).body;
    if (body.isFixed()) throw new Error("Static bodies cannot change motion");
    if (motion !== "dynamic" && motion !== "kinematic") throw new Error(`Unsupported body motion: ${String(motion)}`);
    body.setBodyType(motion === "dynamic" ? RAPIER.RigidBodyType.Dynamic : RAPIER.RigidBodyType.KinematicPositionBased, true);
    if (motion === "dynamic") body.wakeUp();
  }

  setBodyCollision(handle: PhysicsBodyHandle, enabled: boolean): void {
    const record = this.recordFor(handle);
    for (const item of record.colliders) item.collider.setSensor(record.trigger || !enabled);
  }

  writeKinematicTarget(handle: PhysicsBodyHandle, transform: PhysicsTransform): void {
    const body = this.recordFor(handle).body;
    if (!body.isKinematic()) throw new Error("Only kinematic bodies take a kinematic target");
    const normalized = normalizeTransform(transform);
    body.setNextKinematicTranslation(toRapierVector(normalized.position));
    body.setNextKinematicRotation(normalized.rotation);
  }

  overlapsBox(
    center: PhysicsVector3,
    halfExtents: PhysicsVector3,
    rotation: PhysicsQuaternion,
    exclude: readonly PhysicsStateHandle[] = [],
  ): boolean {
    this.assertLive();
    assertVector(center, "Overlap centre");
    const shape = new RAPIER.Cuboid(
      positive(halfExtents.x, "Overlap half extent"),
      positive(halfExtents.y, "Overlap half extent"),
      positive(halfExtents.z, "Overlap half extent"),
    );
    const excluded = new Set<number>();
    for (const handle of exclude) {
      const body = this.bodies.get(handle as PhysicsBodyHandle);
      if (body) body.colliders.forEach((item) => excluded.add(item.collider.handle));
      const character = this.characters.get(handle as PhysicsCharacterHandle);
      if (character) excluded.add(character.collider.handle);
    }
    let hit = false;
    // Answers against the broad phase as of the last step, like every Rapier scene query.
    this.world.intersectionsWithShape(toRapierVector(center), normalizeQuaternion(rotation, "Overlap rotation"), shape, (collider) => {
      if (excluded.has(collider.handle)) return true;
      hit = true;
      return false;
    }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
    return hit;
  }

  readContacts(handle: PhysicsBodyHandle, out: PhysicsStateHandle[]): void {
    const record = this.recordFor(handle);
    out.length = 0;
    const owners = new Map<number, PhysicsStateHandle>();
    for (const [other, item] of this.bodies) owners.set(item.body.handle, other);
    for (const [other, item] of this.characters) owners.set(item.body.handle, other);
    const seen = new Set<PhysicsStateHandle>();
    for (const { collider } of record.colliders) {
      if (collider.isSensor()) continue;
      this.world.contactPairsWith(collider, (other) => {
        if (other.isSensor()) return;
        let touching = false;
        // Pairs include speculative contacts inside the prediction margin; keep real ones.
        this.world.contactPair(collider, other, (manifold) => {
          for (let index = 0; index < manifold.numContacts(); index += 1) {
            if (manifold.contactDist(index) <= CONTACT_TOUCH_DISTANCE) touching = true;
          }
        });
        const parent = other.parent();
        const owner = touching && parent ? owners.get(parent.handle) : undefined;
        if (owner && owner !== handle && !seen.has(owner)) {
          seen.add(owner);
          out.push(owner);
        }
      });
    }
  }

  createCharacter(source: PhysicsCharacterDefinition): PhysicsCharacterHandle {
    this.assertLive();
    assertVector(source.position, "Character position");
    const definition = normalizeCharacter(source);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(source.position.x, source.position.y, source.position.z),
    );
    const collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(definition.halfHeight, definition.radius), body);
    const handle = Object.freeze({}) as PhysicsCharacterHandle;
    this.characters.set(handle, { body, collider, controller: this.createController(definition), definition });
    return handle;
  }

  removeCharacter(handle: PhysicsCharacterHandle): void {
    const record = this.characterFor(handle);
    this.world.removeCharacterController(record.controller);
    this.world.removeRigidBody(record.body);
    this.characters.delete(handle);
  }

  moveCharacter(handle: PhysicsCharacterHandle, desired: PhysicsVector3, out: PhysicsCharacterMove): void {
    const record = this.characterFor(handle);
    assertVector(desired, "Character movement");
    record.controller.computeColliderMovement(record.collider, toRapierVector(desired), RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
    const movement = record.controller.computedMovement();
    copyVector(movement, out.movement);
    out.grounded = record.controller.computedGrounded();
    const position = record.body.translation();
    record.body.setNextKinematicTranslation({ x: position.x + movement.x, y: position.y + movement.y, z: position.z + movement.z });
  }

  readCharacterPosition(handle: PhysicsCharacterHandle, out: PhysicsVector3): void {
    copyVector(this.characterFor(handle).body.translation(), out);
  }

  writeCharacterPosition(handle: PhysicsCharacterHandle, position: PhysicsVector3): void {
    assertVector(position, "Character position");
    const body = this.characterFor(handle).body;
    body.setTranslation(toRapierVector(position), true);
    body.setNextKinematicTranslation(toRapierVector(position));
  }

  saveState(): PhysicsEngineState {
    this.assertLive();
    const vehicles = this.vehicles.save();
    return { format: STATE_FORMAT, bytes: this.world.takeSnapshot(), accumulator: this.accumulator, ...(vehicles.length ? { vehicles } : {}) };
  }

  stateId(handle: PhysicsStateHandle): number {
    this.assertLive();
    const body = this.bodies.get(handle as PhysicsBodyHandle);
    if (body) return body.body.handle;
    const character = this.characters.get(handle as PhysicsCharacterHandle);
    if (character) return character.body.handle;
    const joint = this.joints.get(handle as PhysicsJointHandle);
    if (joint) return joint.joint.handle;
    throw new Error("Unknown or removed physics handle");
  }

  restoreState(state: PhysicsEngineState, bindings: Iterable<readonly [PhysicsStateHandle, number]>): void {
    this.assertLive();
    if (state.format !== STATE_FORMAT) throw new Error(`Saved physics state is ${state.format}; this engine is ${STATE_FORMAT}`);
    const bodyIds = new Map<PhysicsBodyHandle, number>();
    const characterIds = new Map<PhysicsCharacterHandle, number>();
    const jointIds = new Map<PhysicsJointHandle, number>();
    for (const [handle, id] of bindings) {
      if (this.bodies.has(handle as PhysicsBodyHandle)) bodyIds.set(handle as PhysicsBodyHandle, id);
      else if (this.characters.has(handle as PhysicsCharacterHandle)) characterIds.set(handle as PhysicsCharacterHandle, id);
      else if (this.joints.has(handle as PhysicsJointHandle)) jointIds.set(handle as PhysicsJointHandle, id);
      else throw new Error("Restore bindings name an unknown physics handle");
    }
    if (bodyIds.size !== this.bodies.size || characterIds.size !== this.characters.size || jointIds.size !== this.joints.size) {
      throw new Error("Every live body, character and joint must be bound when restoring");
    }
    for (const stateVehicle of state.vehicles ?? []) {
      validateVehicleDefinition(stateVehicle.definition);
      if (!Number.isFinite(stateVehicle.bodyId) || !Number.isFinite(stateVehicle.readout?.speed) || !Number.isFinite(stateVehicle.readout?.steering)
        || stateVehicle.readout?.wheels?.length !== stateVehicle.definition.wheels.length
        || stateVehicle.readout.wheels.some(wheel => !Number.isFinite(wheel.suspensionLength) || !Number.isFinite(wheel.rotation) || typeof wheel.contact !== "boolean")
        || ["thrust", "turn", "brake"].some(key => !Number.isFinite(stateVehicle.input?.[key as keyof PhysicsVehicleInput]))) throw new Error("Invalid saved vehicle state");
    }
    const restored = RAPIER.World.restoreSnapshot(state.bytes);
    if (!restored) throw new Error("Rapier could not read the saved physics state");
    // Resolve every binding before changing anything, so a bad state leaves this engine intact.
    const bodyTargets = new Map<PhysicsBodyHandle, RigidBody>();
    const characterTargets = new Map<PhysicsCharacterHandle, RigidBody>();
    const jointTargets = new Map<PhysicsJointHandle, ImpulseJoint>();
    try {
      for (const [handle, id] of bodyIds) bodyTargets.set(handle, requireSaved(restored.getRigidBody(id), "body", id));
      for (const [handle, id] of characterIds) characterTargets.set(handle, requireSaved(restored.getRigidBody(id), "character", id));
      for (const [handle, id] of jointIds) jointTargets.set(handle, requireSaved(restored.getImpulseJoint(id), "joint", id));
      for (const [handle, target] of bodyTargets) {
        if (target.numColliders() !== this.recordFor(handle).colliders.length) throw new Error(`Saved body ${target.handle} has a different shape`);
      }
      for (const vehicle of state.vehicles ?? []) {
        const target = restored.getRigidBody(vehicle.bodyId);
        if (!target || (!target.isDynamic() && !target.isKinematic())) throw new Error("Saved vehicle chassis must be dynamic or temporarily kinematic");
      }
    } catch (error) {
      restored.free();
      throw error;
    }
    const keptBodies = new Set<number>([...bodyIds.values(), ...characterIds.values()]);
    const keptJoints = new Set<number>(jointIds.values());
    const extraJoints: ImpulseJoint[] = [];
    restored.impulseJoints.forEach((joint) => { if (!keptJoints.has(joint.handle)) extraJoints.push(joint); });
    for (const joint of extraJoints) restored.removeImpulseJoint(joint, false);
    const extraBodies: RigidBody[] = [];
    restored.forEachRigidBody((body) => { if (!keptBodies.has(body.handle)) extraBodies.push(body); });
    for (const body of extraBodies) restored.removeRigidBody(body);

    for (const record of this.characters.values()) this.world.removeCharacterController(record.controller);
    this.vehicles.clear();
    const previous = this.world;
    this.world = restored;
    previous.free();
    for (const [handle, body] of bodyTargets) {
      const record = this.recordFor(handle);
      record.body = body;
      record.colliders = record.colliders.map((item, index) => ({ collider: body.collider(index), bounds: item.bounds }));
    }
    for (const [handle, body] of characterTargets) {
      const record = this.characterFor(handle);
      record.body = body;
      record.collider = body.collider(0);
      record.controller = this.createController(record.definition);
    }
    for (const [handle, joint] of jointTargets) {
      const record = this.joints.get(handle);
      if (record) record.joint = joint;
    }
    this.vehicles.restore(state.vehicles ?? [], bodyIds);
    this.forcedBodies.clear();
    this.accumulator = state.accumulator;
  }

  readSleepState(handle: PhysicsBodyHandle): PhysicsSleepState {
    return this.recordFor(handle).body.isSleeping() ? "sleeping" : "awake";
  }

  wakeBody(handle: PhysicsBodyHandle): void {
    this.recordFor(handle).body.wakeUp();
  }

  sleepBody(handle: PhysicsBodyHandle): void {
    this.recordFor(handle).body.sleep();
  }

  debugLines(): Float32Array { return this.world.debugRender().vertices; }

  dispose(): void {
    if (this.disposed) return;
    this.vehicles.clear();
    this.joints.clear();
    this.bodies.clear();
    this.bounceLimits.clear();
    this.rotationLimited.clear();
    this.landingBodies.clear();
    this.canContacts.clear();
    this.characters.clear();
    this.forcedBodies.clear();
    this.materials.clear();
    this.world.free();
    this.accumulator = 0;
    this.disposed = true;
  }

  private recordFor(handle: PhysicsBodyHandle): RapierBodyRecord {
    this.assertLive();
    const record = this.bodies.get(handle);
    if (!record) throw new Error("Unknown or removed physics body handle");
    return record;
  }

  private characterFor(handle: PhysicsCharacterHandle): RapierCharacterRecord {
    this.assertLive();
    const record = this.characters.get(handle);
    if (!record) throw new Error("Unknown or removed physics character handle");
    return record;
  }

  private createController(definition: ResolvedCharacterDefinition): KinematicCharacterController {
    const controller = this.world.createCharacterController(definition.offset);
    controller.setUp({ x: 0, y: 1, z: 0 });
    controller.setMaxSlopeClimbAngle(definition.maxSlopeClimbRadians);
    if (definition.autostepHeight > 0) controller.enableAutostep(definition.autostepHeight, definition.autostepMinWidth, true);
    if (definition.snapToGround > 0) controller.enableSnapToGround(definition.snapToGround);
    controller.setApplyImpulsesToDynamicBodies(definition.pushMass > 0);
    if (definition.pushMass > 0) controller.setCharacterMass(definition.pushMass);
    return controller;
  }

  private assertLive(): void {
    if (this.disposed) throw new Error("Physics engine has been disposed");
  }

  private ensureMaterial(source: PhysicsMaterialDefinition): PhysicsMaterialDefinition {
    const definition = normalizeMaterial(source);
    const existing = this.materials.get(definition.id);
    if (existing) {
      if (existing.friction !== definition.friction || existing.restitution !== definition.restitution) {
        throw new Error(`Physics material ${definition.id} was redefined with different coefficients`);
      }
      return existing;
    }
    this.materials.set(definition.id, definition);
    return definition;
  }
}

function normalizeCharacter(source: PhysicsCharacterDefinition): ResolvedCharacterDefinition {
  return {
    radius: positive(source.radius, "Character radius"),
    halfHeight: nonNegative(source.halfHeight, "Character half height"),
    offset: positive(source.offset ?? 0.05, "Character offset"),
    autostepHeight: nonNegative(source.autostepHeight ?? 0, "Character autostep height"),
    autostepMinWidth: nonNegative(source.autostepMinWidth ?? 0.01, "Character autostep width"),
    maxSlopeClimbRadians: nonNegative(source.maxSlopeClimbRadians ?? Math.PI / 4, "Character slope"),
    snapToGround: nonNegative(source.snapToGround ?? 0, "Character snap distance"),
    pushMass: nonNegative(source.pushMass ?? 0, "Character push mass"),
  };
}

function requireSaved<T>(value: T | null | undefined, kind: string, id: number): T {
  if (!value) throw new Error(`The saved physics state has no ${kind} ${id}`);
  return value;
}

function createJointData(definition: PhysicsJointDefinition) {
  assertVector(definition.anchorOnFirst, "First joint anchor");
  assertVector(definition.anchorOnSecond, "Second joint anchor");
  if (definition.kind === "fixed") {
    return RAPIER.JointData.fixed(
      toRapierVector(definition.anchorOnFirst),
      normalizeQuaternion(definition.frameOnFirst, "First fixed-joint frame"),
      toRapierVector(definition.anchorOnSecond),
      normalizeQuaternion(definition.frameOnSecond, "Second fixed-joint frame"),
    );
  }
  if (definition.kind === "rope") {
    return RAPIER.JointData.rope(
      positive(definition.length, "Rope length"),
      toRapierVector(definition.anchorOnFirst),
      toRapierVector(definition.anchorOnSecond),
    );
  }
  assertVector(definition.axis, "Joint axis");
  const axisLength = Math.hypot(definition.axis.x, definition.axis.y, definition.axis.z);
  if (axisLength === 0) throw new Error("Joint axis cannot be zero");
  const createJoint = definition.kind === "prismatic" ? RAPIER.JointData.prismatic : RAPIER.JointData.revolute;
  return createJoint(
    toRapierVector(definition.anchorOnFirst),
    toRapierVector(definition.anchorOnSecond),
    { x: definition.axis.x / axisLength, y: definition.axis.y / axisLength, z: definition.axis.z / axisLength },
  );
}

/** Run the same shape and body validation without touching the running solver. */
export function validateRapierBody(definition: PhysicsBodyDefinition): void {
  if (definition.material) normalizeMaterial(definition.material);
  prepareBody(definition, true);
}

function prepareBody(definition: PhysicsBodyDefinition, allowSleep: boolean) {
  if (definition.shapes.length === 0) throw new Error("A physics body requires at least one shape");
  if (definition.shapes.some((shape) => shape.kind === "heightfield") && definition.mode !== "static") {
    throw new Error("Heightfield bodies must be static");
  }
  if (definition.shapes.some((shape) => shape.kind === "trimesh") && definition.mode !== "static") {
    throw new Error("Trimesh bodies must be static; use a convex collider for moving geometry");
  }

  const transform = normalizeTransform(definition.transform);
  const rotationReduction = definition.newtonRotationLimit === true ? .8
    : definition.newtonRotationLimit === false ? undefined : definition.newtonRotationLimit;
  if (rotationReduction !== undefined && !(rotationReduction > 0 && rotationReduction < 1)) {
    throw new Error("Newton rotation reduction must be strictly between zero and one");
  }
  if (definition.newtonCanContactScale !== undefined) positive(definition.newtonCanContactScale, "Newton can contact scale");
  const dynamic = definition.mode === "dynamic";
  const trigger = definition.mode === "trigger";
  const mass = dynamic ? positive(definition.mass ?? 1, "Body mass") : 0;
  const preparedShapes = definition.shapes.map(prepareShape);

  const bodyDescriptor = createBodyDescriptor(definition)
    .setTranslation(transform.position.x, transform.position.y, transform.position.z)
    .setRotation(transform.rotation)
    .setLinearDamping(coefficient(definition.linearDamping ?? (dynamic ? 0.08 : 0), "Linear damping"))
    .setAngularDamping(coefficient(definition.angularDamping ?? (dynamic ? 0.08 : 0), "Angular damping"))
    .setGravityScale(nonNegative(definition.gravityScale ?? 1, "Gravity scale"))
    .setCanSleep(trigger ? false : allowSleep && (definition.allowSleep ?? true));

  const inertia = dynamic ? definition.principalInertia : undefined;
  if (inertia) {
    bodyDescriptor.setAdditionalMassProperties(mass, { x: 0, y: 0, z: 0 }, {
      x: positive(inertia.x, "Inertia X"),
      y: positive(inertia.y, "Inertia Y"),
      z: positive(inertia.z, "Inertia Z"),
    }, IDENTITY_ROTATION);
  }
  if (definition.linearVelocity) {
    assertVector(definition.linearVelocity, "Linear velocity");
    bodyDescriptor.setLinvel(
      definition.linearVelocity.x,
      definition.linearVelocity.y,
      definition.linearVelocity.z,
    );
  }
  if (definition.angularVelocity) {
    assertVector(definition.angularVelocity, "Angular velocity");
    bodyDescriptor.setAngvel(toRapierVector(definition.angularVelocity));
  }
  return { bodyDescriptor, dynamic, trigger, mass, preparedShapes, hasAuthoredInertia: Boolean(inertia), rotationReduction };
}

function createBodyDescriptor(definition: PhysicsBodyDefinition): RigidBodyDesc {
  if (definition.mode === "dynamic") return RAPIER.RigidBodyDesc.dynamic();
  if (definition.mode === "static") return RAPIER.RigidBodyDesc.fixed();
  return RAPIER.RigidBodyDesc.kinematicPositionBased();
}

function prepareShape(source: PhysicsShapeDefinition): PreparedShape {
  const placement = preparePlacement(source);
  if (source.kind === "sphere") {
    const radius = positive(source.radius, "Sphere radius");
    return placedShape(
      RAPIER.ColliderDesc.ball(radius),
      placement.offset,
      placement.rotation,
      { kind: "finite", center: { x: 0, y: 0, z: 0 }, halfExtents: { x: radius, y: radius, z: radius } },
      (4 / 3) * Math.PI * radius ** 3,
    );
  }

  if (source.kind === "capsule") {
    const radius = positive(source.radius, "Capsule radius");
    const halfHeight = nonNegative(source.halfHeight, "Capsule half height");
    return placedShape(
      RAPIER.ColliderDesc.capsule(halfHeight, radius),
      placement.offset,
      placement.rotation,
      { kind: "finite", center: { x: 0, y: 0, z: 0 }, halfExtents: { x: radius, y: radius + halfHeight, z: radius } },
      Math.PI * radius ** 2 * 2 * halfHeight + (4 / 3) * Math.PI * radius ** 3,
    );
  }

  if (source.kind === "box") {
    const x = positive(source.halfExtents.x, "Box half extent X");
    const y = positive(source.halfExtents.y, "Box half extent Y");
    const z = positive(source.halfExtents.z, "Box half extent Z");
    // Rapier expands its cuboid core by the rounding radius. Inset the core
    // so rounding an edge never expands the original faces or box bounds.
    const radius = Math.min(nonNegative(source.edgeRadius ?? 0, "Box edge radius"), Math.min(x, y, z) * 0.999);
    const descriptor = radius > 0
      ? RAPIER.ColliderDesc.roundCuboid(x - radius, y - radius, z - radius, radius)
      : RAPIER.ColliderDesc.cuboid(x, y, z);
    return placedShape(
      descriptor,
      placement.offset,
      placement.rotation,
      { kind: "finite", center: { x: 0, y: 0, z: 0 }, halfExtents: { x, y, z } },
      8 * x * y * z,
    );
  }

  if (source.kind === "cylinder") {
    const radiusTop = nonNegative(source.radiusTop, "Cylinder top radius");
    const radiusBottom = nonNegative(source.radiusBottom, "Cylinder bottom radius");
    if (radiusTop === 0 && radiusBottom === 0) throw new Error("A cylinder needs a non-zero radius");
    const height = positive(source.height, "Cylinder height");
    const segments = Math.max(3, Math.floor(positive(source.segments ?? 12, "Cylinder segments")));
    const maxRadius = Math.max(radiusTop, radiusBottom);
    let descriptor: ColliderDesc;

    if (radiusTop === radiusBottom) {
      descriptor = RAPIER.ColliderDesc.cylinder(height / 2, radiusTop);
    } else {
      const vertices = frustumVertices(radiusTop, radiusBottom, height, segments);
      const hull = RAPIER.ColliderDesc.convexHull(vertices);
      if (!hull) throw new Error("Rapier could not construct a convex cylinder/frustum collider");
      descriptor = hull;
    }

    return placedShape(
      descriptor,
      placement.offset,
      placement.rotation,
      { kind: "finite", center: { x: 0, y: 0, z: 0 }, halfExtents: { x: maxRadius, y: height / 2, z: maxRadius } },
      Math.PI * height * (radiusTop ** 2 + radiusTop * radiusBottom + radiusBottom ** 2) / 3,
    );
  }

  if (source.kind === "plane") {
    return placedShape(
      new RAPIER.ColliderDesc(new RAPIER.HalfSpace({ x: 0, y: 1, z: 0 })),
      placement.offset,
      placement.rotation,
      { kind: "plane" },
      1,
    );
  }

  if (source.kind === "convex") {
    const descriptor = createRapierConvexHullColliderDesc(source.vertices);
    const bounds = meshBounds(source.vertices);
    return placedShape(
      descriptor,
      placement.offset,
      placement.rotation,
      bounds,
      Math.max(0.001, bounds.halfExtents.x * bounds.halfExtents.y * bounds.halfExtents.z * 8),
    );
  }

  if (source.kind === "trimesh") {
    return placedShape(
      createRapierTrimeshColliderDesc(source.vertices, source.indices),
      placement.offset,
      placement.rotation,
      meshBounds(source.vertices),
      1,
    );
  }

  const rows = source.heights.length;
  const columns = source.heights[0]?.length ?? 0;
  if (rows < 2 || columns < 2 || source.heights.some((row) => row.length !== columns)) {
    throw new Error("A heightfield must be a rectangular grid of at least 2 x 2 samples");
  }
  const elementSize = positive(source.elementSize, "Heightfield element size");
  const heights = new Float32Array(rows * columns);
  let minimumHeight = MAX_AABB;
  let maximumHeight = -MAX_AABB;
  for (let x = 0; x < columns; x += 1) {
    for (let z = 0; z < rows; z += 1) {
      const height = finite(source.heights[z][x], "Heightfield sample");
      heights[x * rows + z] = height;
      minimumHeight = Math.min(minimumHeight, height);
      maximumHeight = Math.max(maximumHeight, height);
    }
  }

  const width = (columns - 1) * elementSize;
  const depth = (rows - 1) * elementSize;
  const centerOffset = rotateVector({ x: width / 2, y: 0, z: depth / 2 }, placement.rotation);
  const nativeOffset = {
    x: placement.offset.x + centerOffset.x,
    y: placement.offset.y + centerOffset.y,
    z: placement.offset.z + centerOffset.z,
  };
  return placedShape(
    RAPIER.ColliderDesc.heightfield(
      rows - 1,
      columns - 1,
      heights,
      { x: width, y: 1, z: depth },
      RAPIER.HeightFieldFlags.FIX_INTERNAL_EDGES,
    ),
    nativeOffset,
    placement.rotation,
    {
      kind: "finite",
      center: { x: 0, y: (minimumHeight + maximumHeight) / 2, z: 0 },
      halfExtents: { x: width / 2, y: (maximumHeight - minimumHeight) / 2, z: depth / 2 },
    },
    1,
  );
}

function meshBounds(vertices: ArrayLike<number>): Extract<ShapeBounds, { kind: "finite" }> {
  if (vertices.length < 9 || vertices.length % 3 !== 0) {
    throw new Error("Mesh collider vertices must contain at least three complete xyz triples");
  }
  let minX = MAX_AABB;
  let minY = MAX_AABB;
  let minZ = MAX_AABB;
  let maxX = -MAX_AABB;
  let maxY = -MAX_AABB;
  let maxZ = -MAX_AABB;
  for (let index = 0; index < vertices.length; index += 3) {
    const x = finite(vertices[index], `Mesh vertex ${index / 3} x`);
    const y = finite(vertices[index + 1], `Mesh vertex ${index / 3} y`);
    const z = finite(vertices[index + 2], `Mesh vertex ${index / 3} z`);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);
  }
  return {
    kind: "finite",
    center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 },
    halfExtents: {
      x: Math.max(0.001, (maxX - minX) / 2),
      y: Math.max(0.001, (maxY - minY) / 2),
      z: Math.max(0.001, (maxZ - minZ) / 2),
    },
  };
}

function placedShape(
  descriptor: ColliderDesc,
  offset: PhysicsVector3,
  rotation: PhysicsQuaternion,
  bounds: ShapeBounds,
  massWeight: number,
): PreparedShape {
  descriptor.setTranslation(offset.x, offset.y, offset.z);
  descriptor.setRotation(rotation);
  return { descriptor, bounds, massWeight };
}

function preparePlacement(source: PhysicsShapeDefinition): { offset: PhysicsVector3; rotation: PhysicsQuaternion } {
  const offset = source.offset ?? { x: 0, y: 0, z: 0 };
  assertVector(offset, "Shape offset");
  return {
    offset: { x: offset.x, y: offset.y, z: offset.z },
    rotation: normalizeQuaternion(source.rotation ?? IDENTITY_ROTATION, "Shape rotation"),
  };
}

function frustumVertices(radiusTop: number, radiusBottom: number, height: number, segments: number): Float32Array {
  const vertices = new Float32Array(segments * 2 * 3);
  for (let index = 0; index < segments; index += 1) {
    const angle = index * Math.PI * 2 / segments;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const bottom = index * 6;
    vertices[bottom] = cosine * radiusBottom;
    vertices[bottom + 1] = -height / 2;
    vertices[bottom + 2] = sine * radiusBottom;
    vertices[bottom + 3] = cosine * radiusTop;
    vertices[bottom + 4] = height / 2;
    vertices[bottom + 5] = sine * radiusTop;
  }
  return vertices;
}

function unionFiniteAabb(collider: Collider, bounds: FiniteShapeBounds, out: PhysicsAabb): void {
  const translation = collider.translation();
  const rotation = collider.rotation();
  const centerOffset = rotateVector(bounds.center, rotation);
  const center = {
    x: translation.x + centerOffset.x,
    y: translation.y + centerOffset.y,
    z: translation.z + centerOffset.z,
  };
  const matrix = quaternionAbsoluteMatrix(rotation);
  const extent = {
    x: matrix[0] * bounds.halfExtents.x + matrix[1] * bounds.halfExtents.y + matrix[2] * bounds.halfExtents.z,
    y: matrix[3] * bounds.halfExtents.x + matrix[4] * bounds.halfExtents.y + matrix[5] * bounds.halfExtents.z,
    z: matrix[6] * bounds.halfExtents.x + matrix[7] * bounds.halfExtents.y + matrix[8] * bounds.halfExtents.z,
  };
  unionRange(out, center.x - extent.x, center.y - extent.y, center.z - extent.z, center.x + extent.x, center.y + extent.y, center.z + extent.z);
}

function unionPlaneAabb(collider: Collider, out: PhysicsAabb): void {
  const position = collider.translation();
  const normal = rotateVector({ x: 0, y: 1, z: 0 }, collider.rotation());
  let minX = -MAX_AABB;
  let minY = -MAX_AABB;
  let minZ = -MAX_AABB;
  let maxX = MAX_AABB;
  let maxY = MAX_AABB;
  let maxZ = MAX_AABB;

  if (Math.abs(normal.x - 1) <= PLANE_AXIS_EPSILON) maxX = position.x;
  else if (Math.abs(normal.x + 1) <= PLANE_AXIS_EPSILON) minX = position.x;
  if (Math.abs(normal.y - 1) <= PLANE_AXIS_EPSILON) maxY = position.y;
  else if (Math.abs(normal.y + 1) <= PLANE_AXIS_EPSILON) minY = position.y;
  if (Math.abs(normal.z - 1) <= PLANE_AXIS_EPSILON) maxZ = position.z;
  else if (Math.abs(normal.z + 1) <= PLANE_AXIS_EPSILON) minZ = position.z;

  unionRange(out, minX, minY, minZ, maxX, maxY, maxZ);
}

function unionRange(
  out: PhysicsAabb,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): void {
  out.min.x = Math.min(out.min.x, minX);
  out.min.y = Math.min(out.min.y, minY);
  out.min.z = Math.min(out.min.z, minZ);
  out.max.x = Math.max(out.max.x, maxX);
  out.max.y = Math.max(out.max.y, maxY);
  out.max.z = Math.max(out.max.z, maxZ);
}

function quaternionAbsoluteMatrix(source: PhysicsQuaternion): readonly number[] {
  const q = normalizeQuaternion(source, "Collider rotation");
  const xx = q.x * q.x;
  const yy = q.y * q.y;
  const zz = q.z * q.z;
  const xy = q.x * q.y;
  const xz = q.x * q.z;
  const yz = q.y * q.z;
  const wx = q.w * q.x;
  const wy = q.w * q.y;
  const wz = q.w * q.z;
  return [
    Math.abs(1 - 2 * (yy + zz)), Math.abs(2 * (xy - wz)), Math.abs(2 * (xz + wy)),
    Math.abs(2 * (xy + wz)), Math.abs(1 - 2 * (xx + zz)), Math.abs(2 * (yz - wx)),
    Math.abs(2 * (xz - wy)), Math.abs(2 * (yz + wx)), Math.abs(1 - 2 * (xx + yy)),
  ];
}

function rotateVector(source: PhysicsVector3, rotation: PhysicsQuaternion): PhysicsVector3 {
  const q = normalizeQuaternion(rotation, "Rotation");
  const tx = 2 * (q.y * source.z - q.z * source.y);
  const ty = 2 * (q.z * source.x - q.x * source.z);
  const tz = 2 * (q.x * source.y - q.y * source.x);
  return {
    x: source.x + q.w * tx + (q.y * tz - q.z * ty),
    y: source.y + q.w * ty + (q.z * tx - q.x * tz),
    z: source.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

function normalizeTransform(source: PhysicsTransform): PhysicsTransform {
  assertVector(source.position, "Body position");
  return {
    position: { x: source.position.x, y: source.position.y, z: source.position.z },
    rotation: normalizeQuaternion(source.rotation, "Body rotation"),
  };
}

function integrateWorldRotation(start: PhysicsQuaternion, angular: PhysicsVector3, seconds: number): PhysicsQuaternion {
  const speed = Math.hypot(angular.x, angular.y, angular.z);
  const halfAngle = speed * seconds / 2;
  const scale = Math.sin(halfAngle) / speed;
  const x = angular.x * scale, y = angular.y * scale, z = angular.z * scale, w = Math.cos(halfAngle);
  return normalizeQuaternion({
    x: w * start.x + x * start.w + y * start.z - z * start.y,
    y: w * start.y - x * start.z + y * start.w + z * start.x,
    z: w * start.z + x * start.y - y * start.x + z * start.w,
    w: w * start.w - x * start.x - y * start.y - z * start.z,
  }, "Limited can rotation");
}

function normalizeQuaternion(source: PhysicsQuaternion, label: string): PhysicsQuaternion {
  assertQuaternion(source, label);
  const length = Math.hypot(source.x, source.y, source.z, source.w);
  if (length === 0) throw new Error(`${label} cannot be zero`);
  return { x: source.x / length, y: source.y / length, z: source.z / length, w: source.w / length };
}

function normalizeMaterial(source: PhysicsMaterialDefinition): PhysicsMaterialDefinition {
  const id = source.id.trim();
  if (!id) throw new Error("Physics material id cannot be empty");
  return {
    id,
    friction: coefficient(source.friction, `Physics material ${id} friction`),
    restitution: coefficient(source.restitution, `Physics material ${id} restitution`),
  };
}

function coefficient(value: number, label: string): number {
  const checked = finite(value, label);
  if (checked < 0 || checked > 1) throw new Error(`${label} must be between 0 and 1`);
  return checked;
}

function positive(value: number, label: string): number {
  const checked = finite(value, label);
  if (checked <= 0) throw new Error(`${label} must be greater than zero`);
  return checked;
}

function nonNegative(value: number, label: string): number {
  const checked = finite(value, label);
  if (checked < 0) throw new Error(`${label} cannot be negative`);
  return checked;
}

function finite(value: number, label: string): number {
  if (!Number.isFinite(value)) throw new Error(`${label} must be finite`);
  return value;
}

function assertVector(source: PhysicsVector3, label: string): void {
  finite(source.x, `${label} X`);
  finite(source.y, `${label} Y`);
  finite(source.z, `${label} Z`);
}

function assertQuaternion(source: PhysicsQuaternion, label: string): void {
  assertVector(source, label);
  finite(source.w, `${label} W`);
}

function toRapierVector(source: PhysicsVector3): { x: number; y: number; z: number } {
  return { x: source.x, y: source.y, z: source.z };
}

function copyVector(source: PhysicsVector3, target: PhysicsVector3): void {
  target.x = source.x;
  target.y = source.y;
  target.z = source.z;
}

function copyQuaternion(source: PhysicsQuaternion, target: PhysicsQuaternion): void {
  target.x = source.x;
  target.y = source.y;
  target.z = source.z;
  target.w = source.w;
}
