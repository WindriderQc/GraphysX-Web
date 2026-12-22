# Slime lab

The first step of a series of small hands-only VR games where the player stands still and plays
with what is around them. The lab has no score and no creatures: it exists to find the look of the
slime and to compare two ways of throwing it, before a game (marmots popping out of holes, a timed
round) is built on the one that feels right.

It is a **separate page**, not part of the GraphysX runtime: `slime-lab.html` with its code in
`src/slime-lab/`, its own three.js renderer and frame loop, on the shared WebXR pieces in
`src/xr/` (session, hands, Quest profiles). The product build publishes it at
**`/slime-lab.html`**. Nothing links to it yet.

## What is there

A night hill, a moon, fireflies and glowing mushrooms. In front of the player: two pots of
glowing slime on stumps (lime, magenta) and a slingshot between them. To paint: a slate slab at
3.3 m, five bullseye discs on springy posts between 3.5 m and 7.2 m, and the ground itself. The
bench follows the player's height when the session starts.

| Gesture | How |
| --- | --- |
| Bare-hand throw | Dip a hand in a pot: slime sticks to it, more for a longer dip. Swing the arm forward; the blob leaves when the hand slows down, with the speed of the fastest part of the swing. No pinch, no button. |
| Slingshot | Pinch the ball in the pouch, pull back (up to 50 cm), release. A dotted line shows the path. A pull that loses tracking, or a pinch that moves the pouch less than about 7 cm, springs back and never fires. A new colour loads after each shot. |
| Mouse (no headset) | Click throws from each pot in turn, Shift+click or right click uses the slingshot, Space throws a volley, R wipes everything. |

Controllers work as a fallback: the grip is the hand, the trigger or the squeeze is the pinch.

## Tuning from the address

| Parameter | Values | Meaning |
| --- | --- | --- |
| `aide` | `0`, `0.5` (default), `1` | Aim assist for bare-hand throws: bends a near miss toward a disc or the slab, keeping its speed. The slingshot is never assisted. |
| `gain` | number, default `1.3` | Hand speed to launch speed. Raise it if throws fall short. |
| `profil` | `quality`, `balanced` (default), `economy` | Quest render profile (`src/xr/quest-profile.ts`). |

The small board on the bench shows the last throw (gesture and speed), the frame rate and the
current assist, so a headset session can be read back without a debugger.

## How it is drawn

No post-processing and no refraction, so it stays cheap in a headset: an unlit "glowing gel"
shader (hot core, rim, bubbles, two highlights), additive halo sprites as fake bloom, and
instanced decals for splats (a procedural shape with gooey arms and drops, clipped to the disc or
the slab it landed on, following the ground on the hill), drips, and flying droplets.
`field.ts` and `gesture.ts` are plain maths with no imports, tested in `test/slime-lab.test.mjs`.
The hill is written twice, in `field.ts` and in `GROUND_GLSL` (`shaders.ts`): change both.

## What is checked, and what is not

`scripts/smoke-slime-lab.mjs` (check `slime-lab`) runs the page in a desktop browser: the French
notice without VR, the mouse stand-in painting slab, ground and discs, then hands placed joint by
joint through the input rig: dip, sticky blob, thread to the pot, one release per forward swing,
blob kept through lost tracking, pinch-pull-release, cancelled pull and twitch. Its captures are in
`output/smoke/slime-lab-*.png`; it waits for a live WebGL context before each one, because the
headless browser sometimes loses and restores the context just after load (the page recovers).

**Not checked anywhere but in the headset:** how the throw feels, whether the release moment
matches a real arm, how Quest hand tracking copes with a fast swing (hands often leave the
cameras' view at the end of one), stereo look and glow levels, and the frame rate.

## First headset session

1. Throw ten blobs from each pot at the slab. Do they leave when you expect? Too early, too late?
2. Aim at the near discs, then the far one. Short? Try `?gain=1.6`. Too easy or strange? Compare
   `?aide=0` and `?aide=1`.
3. Ten shots with the slingshot at the same targets.
4. Which of the two would you want for a sixty-second round?
5. Read the board: frames per second while slime is flying and after about fifty splats.
