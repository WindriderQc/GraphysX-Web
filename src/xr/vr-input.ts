import {
  BoxGeometry, BufferGeometry, Group, Line, LineBasicMaterial, Mesh, MeshStandardMaterial,
  Matrix4, Quaternion, Vector3, type InstancedMesh, type Material, type Object3D, type SkinnedMesh, type Texture, type WebGLRenderer,
} from "three";
import { XRControllerModelFactory } from "three/examples/jsm/webxr/XRControllerModelFactory.js";
import { XRHandModelFactory } from "three/examples/jsm/webxr/XRHandModelFactory.js";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { XRHandSpace, WebXRSpaceEventMap } from "three";
import { ControllerHandModel, controllerThumbTargets } from "./controller-hand";
import { styleHandSurface } from "./hand-surface";

/** Same-origin assets. See scripts/vendor-xr-models.mjs and the bundled MIT notice. */
export const XR_ASSETS = [
  "/assets/xr/profiles/profilesList.json",
  "/assets/xr/profiles/generic-trigger/profile.json",
  "/assets/xr/profiles/generic-trigger/controller.gltf",
  "/assets/xr/profiles/generic-hand/left.glb",
  "/assets/xr/profiles/generic-hand/right.glb",
  "/assets/xr/profiles/oculus-touch-v3/profile.json",
  "/assets/xr/profiles/oculus-touch-v3/left.glb",
  "/assets/xr/profiles/oculus-touch-v3/right.glb",
  "/assets/xr/profiles/meta-quest-touch-plus/profile.json",
  "/assets/xr/profiles/meta-quest-touch-plus/left.glb",
  "/assets/xr/profiles/meta-quest-touch-plus/right.glb",
  "/assets/xr/profiles/LICENSE.md",
];
export interface VrInputAction {
  action: "select" | "grab";
  phase: "start" | "end";
  source: XRInputSource;
  handedness: XRHandedness;
  /** World-space transform via getWorldPosition/getWorldQuaternion. Never index = handedness. */
  anchor: Object3D;
  ray: Object3D;
  /** Lost tracking/source/visibility/session is a cancel, never a throw. */
  cancelled: boolean;
}
/**
 * A hand's pinch that outlives the headset's own release. The system sometimes reports the pinch
 * as over while the fingers are still closed (they turn away from the cameras, the light is poor).
 * With this option the pinch ends when the fingertips have really parted, or when the hand has
 * been lost for a while. Off by default: a throw wants the system's own, earlier, release.
 */
export interface PinchHold {
  /** How much further apart than at their closest the fingertips must be to count as open (metres). */
  openMetres: number;
  /** How long they must stay open (seconds): one bad reading ends nothing. */
  openSeconds: number;
  /** How long an untracked hand keeps its pinch, frozen in place (seconds). */
  lostSeconds: number;
}
/** The fingertips count as open somewhere in this range (metres between their centres). */
const PINCH_OPEN_MIN = 0.022;
const PINCH_OPEN_MAX = 0.034;
/** Twice that: a hand clearly opened, no need to wait. */
const PINCH_WIDE = 0.06;

/** A hand missing at most this many joints, for at most this long, stays drawn as a whole hand. */
export const HAND_GAP_JOINTS = 2;
export const HAND_GAP_MS = 600;

export interface VrInputSlot {
  source: XRInputSource | null;
  ray: ReturnType<WebGLRenderer["xr"]["getController"]>;
  grip: ReturnType<WebGLRenderer["xr"]["getControllerGrip"]>;
  hand: XRHandSpace;
  anchor: Group;
  beam: Line;
  modelRoot: Group | null;
  fallback: Mesh;
  selecting: boolean;
  grabbing: boolean;
  modelReady: boolean;
  controllerHand: ControllerHandModel | null;
  /** Held pinch (PinchHold): the system said it ended, the fingers have not opened yet. */
  pinchReleased: boolean;
  pinchClosest: number;
  pinchOpenFor: number;
  pinchLostFor: number;
}

export function disposeVrObject(root: Object3D): void {
  const resources = new Set<{ dispose(): void }>();
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (mesh.geometry) resources.add(mesh.geometry);
    const instances = object as InstancedMesh;
    if (instances.isInstancedMesh) resources.add(instances); // Releases instance buffers as well.
    const skinned = object as SkinnedMesh;
    if (skinned.isSkinnedMesh) resources.add(skinned.skeleton);
    const materials: Material[] = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
    for (const material of materials) {
      resources.add(material);
      for (const value of Object.values(material)) {
        if ((value as Texture | null)?.isTexture) resources.add(value);
      }
    }
  });
  for (const resource of resources) resource.dispose();
  root.removeFromParent();
}

/** The upstream factory throws from its loader error callback. Retain our visible fallback instead. */
class FallbackModelLoader extends GLTFLoader {
  override load(url: string, onLoad: (gltf: GLTF) => void, onProgress?: (event: ProgressEvent) => void): void {
    try { super.load(url, onLoad, onProgress, () => { /* Tracked primitives remain usable. */ }); }
    catch { /* A missing local origin (e.g. Node input tests) also retains the fallback. */ }
  }
}

/** One pair of native spaces for this renderer's lifetime, updated by its existing XR frame loop. */
export class VrInputRig {
  readonly group = new Group();
  readonly slots: VrInputSlot[] = [];
  private active = false;
  private disposed = false;
  private readonly cleanups: (() => void)[] = [];
  private readonly point = new Vector3();
  private readonly onAction: (event: VrInputAction) => void;
  private readonly profilesPath: string;
  private readonly pinchHold: PinchHold | null;

  constructor(renderer: WebGLRenderer, onAction: (event: VrInputAction) => void,
    profilesPath = `${import.meta.env?.BASE_URL ?? "/"}assets/xr/profiles`, options: { pinchHold?: PinchHold } = {}) {
    this.pinchHold = options.pinchHold ?? null;
    this.onAction = onAction;
    this.profilesPath = profilesPath;
    this.group.name = "GraphysX XR input";
    for (let index = 0; index < 2; index++) {
      const ray = renderer.xr.getController(index);
      const grip = renderer.xr.getControllerGrip(index);
      const hand = renderer.xr.getHand(index);
      const anchor = new Group();
      const beam = new Line(new BufferGeometry().setFromPoints([new Vector3(), new Vector3(0,0,-1)]),
        new LineBasicMaterial({ color: index ? "#bfa9ff" : "#6df3ce" }));
      beam.scale.z = 4; beam.visible = false; ray.add(beam);
      const fallback = new Mesh(new BoxGeometry(.045,.10,.05),new MeshStandardMaterial({color:"#6df3ce",roughness:.5}));
      fallback.position.y = -.025; grip.add(fallback);
      this.group.add(ray,grip,hand,anchor);
      const slot: VrInputSlot = { source:null,ray,grip,hand,anchor,beam,modelRoot:null,fallback,selecting:false,grabbing:false,modelReady:false,controllerHand:null,
        pinchReleased:false,pinchClosest:Infinity,pinchOpenFor:0,pinchLostFor:0 };
      this.slots.push(slot);
      const connect = (event: {data:XRInputSource}) => this.connect(slot,event.data);
      const disconnect = () => this.disconnect(slot);
      const selectStart = () => { if (slot.source?.hand) this.startPinch(slot); else this.action(slot,"select",true); };
      const selectEnd = () => { if (slot.source?.hand) this.endPinch(slot); else this.action(slot,"select",false); };
      const grabStart = () => { if (!slot.source?.hand) this.action(slot,"grab",true); };
      const grabEnd = () => { if (!slot.source?.hand) this.action(slot,"grab",false); };
      ray.addEventListener("connected",connect); ray.addEventListener("disconnected",disconnect);
      ray.addEventListener("selectstart",selectStart); ray.addEventListener("selectend",selectEnd);
      ray.addEventListener("squeezestart",grabStart); ray.addEventListener("squeezeend",grabEnd);
      this.cleanups.push(() => {
        ray.removeEventListener("connected",connect); ray.removeEventListener("disconnected",disconnect);
        ray.removeEventListener("selectstart",selectStart); ray.removeEventListener("selectend",selectEnd);
        ray.removeEventListener("squeezestart",grabStart); ray.removeEventListener("squeezeend",grabEnd);
      });
    }
    this.group.visible = false;
  }

  setActive(active: boolean): void {
    if (!active) this.cancel();
    this.active = active;
    this.group.visible = active;
  }

  cancel(): void {
    for (const slot of this.slots) {
      this.action(slot,"select",false,true);
      this.action(slot,"grab",false,true);
    }
  }

  private action(slot: VrInputSlot, action: VrInputAction["action"], start: boolean, cancelled = false): void {
    const key = action === "select" ? "selecting" : "grabbing";
    if (!slot.source || slot[key] === start || (start && (!this.active || !this.tracked(slot)))) return;
    slot[key] = start;
    this.updateAnchor(slot);
    // A native release may arrive before our next shared-frame update detects pose loss.
    // Never let that event turn the last known grip pose into an intentional throw.
    const interrupted = !start && (cancelled || !this.active || !this.tracked(slot));
    this.onAction({action,phase:start ? "start" : "end",source:slot.source,handedness:slot.source.handedness,
      anchor:slot.anchor,ray:slot.ray,cancelled:interrupted});
  }

  private startPinch(slot: VrInputSlot): void {
    slot.pinchReleased = false; // The system's pinch is back: a held one simply carries on.
    if (slot.grabbing) return;
    slot.pinchClosest = Infinity; slot.pinchOpenFor = 0; slot.pinchLostFor = 0;
    this.action(slot,"grab",true);
  }

  private endPinch(slot: VrInputSlot): void {
    if (this.pinchHold && slot.grabbing && this.active) { slot.pinchReleased = true; return; } // updatePinch decides.
    this.action(slot,"grab",false);
  }

  /** A held pinch, once a frame: does it end? */
  private updatePinch(slot: VrInputSlot, tracked: boolean, seconds: number, hold: PinchHold): void {
    if (!tracked) {
      slot.pinchLostFor += seconds;
      if (slot.pinchLostFor > hold.lostSeconds) this.action(slot,"grab",false,true);
      return;
    }
    slot.pinchLostFor = 0;
    const gap = slot.hand.joints["index-finger-tip"]!.position.distanceTo(slot.hand.joints["thumb-tip"]!.position);
    slot.pinchClosest = Math.min(slot.pinchClosest,gap);
    if (!slot.pinchReleased) { slot.pinchOpenFor = 0; return; }
    const open = Math.min(PINCH_OPEN_MAX,Math.max(PINCH_OPEN_MIN,slot.pinchClosest + hold.openMetres));
    slot.pinchOpenFor = gap > open ? slot.pinchOpenFor + seconds : 0;
    if (gap > PINCH_WIDE || slot.pinchOpenFor >= hold.openSeconds) this.action(slot,"grab",false);
  }

  private connect(slot: VrInputSlot, source: XRInputSource): void {
    this.disconnect(slot);
    if (this.disposed) return;
    slot.source = source;
    slot.fallback.visible = !source.hand;
    // Each connection has an isolated factory surrogate. Late loads cannot attach to a
    // replacement source, and upstream disconnect/load races never mutate a reused model.
    const proxy = new Group<WebXRSpaceEventMap>();
    slot.modelRoot = proxy;
    if (source.hand) {
      Object.assign(proxy,{joints:slot.hand.joints});
      const model = new XRHandModelFactory().createHandModel(proxy,"spheres");
      proxy.add(model); slot.hand.add(proxy);
      proxy.dispatchEvent({type:"connected",data:source});
      // Three r179 writes at original indices and assumes all joint spaces exist.
      // Compact native poses directly so missing spaces cannot throw or draw stale joints.
      const primitive = model.motionController as unknown as { handMesh: InstancedMesh; joints: (keyof XRHandSpace["joints"])[]; updateMesh(): void };
      const matrix = new Matrix4();
      const scale = new Vector3();
      primitive.updateMesh = () => {
        let count = 0;
        primitive.joints.forEach(name => {
          const joint = slot.hand.joints[name];
          if (!joint?.visible) return;
          matrix.compose(joint.position,joint.quaternion,scale.setScalar(joint.jointRadius || .008));
          primitive.handMesh.setMatrixAt(count++,matrix);
        });
        primitive.handMesh.count = count;
        primitive.handMesh.instanceMatrix.needsUpdate = true;
      };
      model.name = "Tracked joint fallback";
      if (source.handedness === "left" || source.handedness === "right") {
        this.addHandSurface(slot, source, proxy, model, primitive.joints);
      }
      slot.modelReady = true;
    } else if (source.gamepad?.mapping === "xr-standard" && source.targetRayMode === "tracked-pointer") {
      const factory = new XRControllerModelFactory(new FallbackModelLoader(),controller => {
        if (this.disposed || slot.modelRoot !== proxy) { disposeVrObject(proxy); return; }
        slot.modelReady = true; slot.fallback.visible = false;
        if ((model.motionController as { id?: string } | null)?.id === "oculus-touch-v3" && (source.handedness === "left" || source.handedness === "right")) {
          this.addControllerHand(slot, source.handedness, proxy, controller);
        }
      }).setPath(this.profilesPath);
      const model = factory.createControllerModel(proxy);
      proxy.add(model); slot.grip.add(proxy);
      proxy.dispatchEvent({type:"connected",data:source});
    }
  }

  private addControllerHand(slot: VrInputSlot, side: "left" | "right", proxy: Group, controller: Object3D): void {
    const targets = controllerThumbTargets(controller, slot.grip, side);
    new FallbackModelLoader().setPath(`${this.profilesPath}/generic-hand/`).load(`${side}.glb`, gltf => {
      if (this.disposed || slot.modelRoot !== proxy) { disposeVrObject(gltf.scene); return; }
      const object = gltf.scene.children[0];
      styleHandSurface(object);
      slot.controllerHand = new ControllerHandModel(object, side, targets);
      proxy.add(object);
    });
  }

  private addHandSurface(slot: VrInputSlot, source: XRInputSource, proxy: Group<WebXRSpaceEventMap>,
    fallback: Object3D, joints: (keyof XRHandSpace["joints"])[]): void {
    let surface: Object3D | null = null;
    // Supplying a loader bypasses Three's CDN default; its path must be set explicitly.
    const loader = new FallbackModelLoader().setPath(`${this.profilesPath}/generic-hand/`);
    const model = new XRHandModelFactory(loader, object => {
      if (this.disposed || slot.modelRoot !== proxy) { disposeVrObject(object); return; }
      surface = object;
      surface.visible = false;
      surface.name = "Translucent tracked hand";
      styleHandSurface(surface);
    }).createHandModel(proxy,"mesh");
    model.name = "Tracked hand surface";
    proxy.add(model);
    // The primitive already received this event before the surface factory was added.
    // Its factory ignores repeated connections once its motion controller exists.
    proxy.dispatchEvent({type:"connected",data:source});
    const controller = model.motionController;
    const updateMesh = controller.updateMesh.bind(controller);
    // The last whole hand, to carry a joint lost for a moment along with the rest of the hand.
    const whole = new Map(joints.map(name => [name,{ position:new Vector3(), quaternion:new Quaternion() }]));
    let wholeAt = -Infinity;
    const turn = new Quaternion();
    controller.updateMesh = () => {
      const missing = joints.filter(name => !slot.hand.joints[name]?.visible);
      const now = performance.now();
      if (surface && slot.hand.visible && missing.length === 0) {
        for (const [name,pose] of whole) {
          const joint = slot.hand.joints[name]!;
          pose.position.copy(joint.position); pose.quaternion.copy(joint.quaternion);
        }
        wholeAt = now;
      }
      // Dec 2026 headset test: one joint lost for an instant turned the whole hand into spheres. One
      // or two joints may go missing briefly: they follow the hand as they last were. Beyond that,
      // a stale finger is never drawn as tracked.
      const drawn = !!surface && slot.hand.visible && (missing.length === 0
        || (missing.length <= HAND_GAP_JOINTS && now - wholeAt <= HAND_GAP_MS && missing.every(name => slot.hand.joints[name])));
      if (surface) surface.visible = drawn;
      fallback.visible = !drawn;
      if (!drawn || !surface) return;
      updateMesh();
      if (missing.length === 0) return;
      const anchorName = joints.find(name => !missing.includes(name))!;
      const anchorNow = slot.hand.joints[anchorName]!;
      const anchorThen = whole.get(anchorName)!;
      turn.copy(anchorNow.quaternion).multiply(anchorThen.quaternion.clone().invert());
      for (const name of missing) {
        const bone = surface.getObjectByName(name);
        const then = whole.get(name)!;
        if (!bone) continue;
        bone.position.copy(then.position).sub(anchorThen.position).applyQuaternion(turn).add(anchorNow.position);
        bone.quaternion.copy(turn).multiply(then.quaternion);
      }
    };
  }

  private disconnect(slot: VrInputSlot): void {
    this.action(slot,"select",false,true); this.action(slot,"grab",false,true);
    if (slot.modelRoot) disposeVrObject(slot.modelRoot);
    slot.modelRoot = null; slot.source = null; slot.modelReady = false; slot.controllerHand = null;
    slot.beam.visible = false; slot.fallback.visible = false;
  }

  private tracked(slot: VrInputSlot): boolean {
    if (slot.source?.hand) return slot.hand.visible && !!slot.hand.joints["index-finger-tip"]?.visible && !!slot.hand.joints["thumb-tip"]?.visible;
    return slot.ray.visible && slot.grip.visible;
  }

  private updateAnchor(slot: VrInputSlot): void {
    if (slot.source?.hand) {
      const index = slot.hand.joints["index-finger-tip"];
      const thumb = slot.hand.joints["thumb-tip"];
      if (!index || !thumb) return;
      index.getWorldPosition(slot.anchor.position);
      slot.anchor.position.lerp(thumb.getWorldPosition(this.point),.5);
      this.group.worldToLocal(slot.anchor.position);
      slot.anchor.quaternion.copy(index.quaternion);
    } else {
      slot.anchor.position.copy(slot.grip.position);
      slot.anchor.quaternion.copy(slot.grip.quaternion);
    }
    slot.anchor.updateMatrixWorld(true);
  }

  update(seconds = 1 / 60): void {
    for (const slot of this.slots) {
      const tracked = !!slot.source && this.active && this.tracked(slot);
      slot.beam.visible = tracked && slot.ray.visible;
      const held = !!this.pinchHold && this.active && !!slot.source?.hand && slot.grabbing;
      if (tracked) this.updateAnchor(slot);
      if (held) this.updatePinch(slot,tracked,seconds,this.pinchHold!);
      else if (!tracked) {
        this.action(slot,"select",false,true); this.action(slot,"grab",false,true);
      }
      if (this.active && slot.source?.gamepad) slot.controllerHand?.update(slot.source.gamepad, seconds);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true; this.setActive(false);
    for (const cleanup of this.cleanups) cleanup();
    for (const slot of this.slots) {
      this.disconnect(slot); disposeVrObject(slot.beam); disposeVrObject(slot.fallback);
      slot.ray.removeFromParent(); slot.grip.removeFromParent(); slot.hand.removeFromParent();
    }
    this.group.removeFromParent();
  }
}
