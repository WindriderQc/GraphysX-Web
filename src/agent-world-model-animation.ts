import { AnimationMixer, type AnimationAction, type AnimationClip, type Object3D } from "three";

type Playback = { root: Object3D; mixer: AnimationMixer; clips: readonly AnimationClip[]; active?: AnimationAction };
const models = new WeakMap<Object3D, Playback>();

export function registerModelAnimations(target: Object3D, root: Object3D, clips: readonly AnimationClip[]): void {
  if (clips.length) models.set(target, { root, mixer: new AnimationMixer(root), clips });
}

export function stepModelAnimation(target: Object3D, clipName: string, dt: number, rate = 1): void {
  const playback = models.get(target);
  const clip = playback?.clips.find(animation => animation.name === clipName);
  if (!playback || !clip) return;
  if (playback.active?.getClip() !== clip) {
    const previous = playback.active;
    const action = playback.mixer.clipAction(clip).reset().setEffectiveWeight(1).play();
    if (previous) action.crossFadeFrom(previous, .15, false);
    playback.active = action;
  }
  playback.active.setEffectiveTimeScale(rate);
  playback.mixer.update(dt);
}

export function disposeModelAnimations(target: Object3D): void {
  const playback = models.get(target);
  if (!playback) return;
  playback.mixer.stopAllAction();
  playback.mixer.uncacheRoot(playback.root);
  models.delete(target);
}
