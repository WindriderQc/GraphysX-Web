/**
 * A finger kept on a button. Pure, no three.js.
 *
 * It answers Nestor's requests, so every doubt is a no: a hand lost for one frame, a finger that slides
 * off, a frame that lasted too long to know what happened in it. The pinch that survives a lost hand
 * (vr-input's pinchHold) has no part here.
 */
/** A fingertip against the board: metres from its middle, and in front of its face. */
export type Finger = { hand: string; /** Seen on this very frame, and holding nothing else. */ sure: boolean; x: number; y: number; z: number };
export type HoldButton = { id: string; x: number; y: number; width: number; height: number; ready: boolean; /** Seconds to keep the finger there; 0 for a plain touch. */ seconds: number };
export type HoldStep = { id: string | null; /** 0 to 1. */ share: number; /** Pressed to the end on this frame. */ done: string | null };

/** Where a touch begins and where it ends: a resting finger trembles by a few millimetres. */
const TOUCH = 0.004, LEAVE = 0.02, THROUGH = -0.035, SLIDE = 0.006;
/** Two frames farther apart than this prove nothing of what the finger did between them. */
const LONGEST_FRAME = 0.2;

export function createFingerHold(): { step(fingers: Finger[], buttons: HoldButton[], seconds: number): HoldStep; reset(): void } {
  let held: { hand: string; id: string; for: number } | null = null;
  /** Hands seen clear of every button: a board that appears under a finger, or a finger that stays, presses nothing. */
  const clear = new Set<string>();
  const over = (finger: Finger, button: HoldButton, margin: number) =>
    Math.abs(finger.x - button.x) < button.width / 2 + margin && Math.abs(finger.y - button.y) < button.height / 2 + margin;
  const nothing: HoldStep = { id: null, share: 0, done: null };
  return {
    reset() { held = null; clear.clear(); },
    step(fingers, buttons, seconds) {
      for (const finger of fingers) {
        if (!finger.sure) clear.delete(finger.hand);
        else if (finger.z > LEAVE || !buttons.some((button) => over(finger, button, SLIDE))) clear.add(finger.hand);
      }
      for (const hand of [...clear]) if (!fingers.some((finger) => finger.hand === hand)) clear.delete(hand);
      if (held) {
        const { hand, id } = held;
        const finger = fingers.find((entry) => entry.hand === hand), button = buttons.find((entry) => entry.id === id);
        const kept = finger?.sure && button?.ready && seconds <= LONGEST_FRAME && over(finger, button, SLIDE) && finger.z < LEAVE && finger.z > THROUGH;
        if (!kept || !button) { held = null; return nothing; }
        held.for += seconds;
        if (held.for < button.seconds) return { id, share: held.for / button.seconds, done: null };
        held = null;
        return { id, share: 1, done: id };
      }
      for (const finger of fingers) {
        if (!finger.sure || !clear.has(finger.hand) || finger.z > TOUCH || finger.z < THROUGH) continue;
        const button = buttons.find((entry) => entry.ready && over(finger, entry, 0));
        if (!button) continue;
        clear.delete(finger.hand);
        if (button.seconds <= 0) return { id: button.id, share: 1, done: button.id };
        held = { hand: finger.hand, id: button.id, for: 0 };
        return { id: button.id, share: 0, done: null };
      }
      return nothing;
    },
  };
}
