# Slime lab

The first step of a series of small hands-only VR games where the player stands still and plays
with what is around them. The lab exists to find the look of the slime and to compare two ways of
throwing it. Since the first headset session had not yet chosen between them, the first game is
built on both: a timed round of marmots popping out of burrows, started from inside the lab and
played with either gesture, so the choice can be made in the game it is for.

It is a **separate page**, not part of the GraphysX runtime: `slime-lab.html` with its code in
`src/slime-lab/`, its own three.js renderer and frame loop, on the shared WebXR pieces in
`src/xr/` (session, hands, Quest profiles). The product build publishes it at
**`/slime-lab.html`**. Nothing links to it yet.

## What is there

A night hill, a moon, fireflies and glowing mushrooms. In front of the player: two pots of
glowing slime on stumps (lime, magenta) and a slingshot between them. To paint: a slate slab at
3.3 m, five bullseye discs on springy posts between 3.5 m and 7.2 m, and the ground itself. The
bench follows the player's height when the session starts. To the right, low and close, a golden
gong; on the hill, seven burrows; above the slab, a banner.

| Gesture | How |
| --- | --- |
| Bare-hand throw | Dip a hand in a pot: slime sticks to it, more for a longer dip. Swing the arm forward; the blob leaves when the hand slows down, with the speed of the fastest part of the swing. No pinch, no button. |
| Slingshot | Pinch the ball in the pouch, pull back (up to 50 cm), release. A dotted line shows the path. A pull that loses tracking, or a pinch that moves the pouch less than about 7 cm, springs back and never fires. A new colour loads after each shot. |
| Mouse (no headset) | Click throws from each pot in turn, Shift+click or right click uses the slingshot, Space throws a volley, Enter starts a round, R wipes everything. |

Controllers work as a fallback: the grip is the hand, the trigger or the squeeze is the pinch.

## The marmot round

A blob on the gong starts it: hands only, no menu. Three beats, during which the five discs and
the gong go down into the hill so that nothing but the slab stands between the player and a
burrow; then the round (60 s unless the address says otherwise), then the result on the banner for
ten seconds while the discs come back. A new blob on the gong starts again, even over the result.

| What | How it behaves |
| --- | --- |
| Burrows | Three near (about 2.9 m, 10 points), two on the sides of the slab (about 4.9 m, 20 points), two far up the hill (about 7.4 m, 30 points). None behind the slab, for a short or a tall player. |
| Marmots | One at a time for the first third of the round, two until three quarters, then three. Never twice running from the same burrow. Each stays out about 3 s at the start and 1.7 s at the end. |
| A hit | The marmot must be at least half out. The blob meets a ball a little wider than the animal (29 cm in radius), so a near miss counts. It takes the slime's colour, keeps a gob where it was hit, sways dizzy for half a second and drops. Points float up from it. |
| Golden marmot | About one in eight after the first seconds: 50 points wherever it comes out, and it stays only 60 % as long. |
| A miss | A marmot that goes back down untouched is counted as escaped. Nothing is lost: the result says "n marmots out of m". |
| Aim assist | Bare-hand throws are bent toward a marmot that is out, as they are toward a disc; the slingshot gets a smaller share, as before. |
| Record | Best score on this device, kept per round length in the browser's storage (`graphysx.slime-lab.record.<seconds>`). |

The rules are in `round.ts`: plain data and one seeded generator, no drawing and no clock of its
own, so a round can be replayed exactly (`__SLIME_LAB__.seedRounds(7)` in the page; tests in
`test/slime-lab-round.test.mjs`). Its numbers are in `ROUND` at the top of that file. `marmots.ts`
draws what the round decides and `scoreboard.ts` writes the banner and the floating points.
Burrow places are `BURROWS` in `field.ts`; a test checks that a whole marmot shows at each of
them from eye heights of 1.25 m to 1.85 m and from the desktop camera.

## Tuning from the address

| Parameter | Values | Meaning |
| --- | --- | --- |
| `aide` | `0`, `0.5` (default), `1` | Aim assist for bare-hand throws: bends a near miss toward a disc or the slab, keeping its speed. The slingshot is never assisted. |
| `gain` | number, default `1.3` | Hand speed to launch speed. Raise it if throws fall short. |
| `manche` | seconds, `10` to `180`, default `60` | Length of a marmot round. The page offers 30, 60 and 90. |
| `profil` | `quality`, `balanced` (default), `economy` | Quest render profile (`src/xr/quest-profile.ts`). |

The small board on the bench shows the last throw (gesture and speed), the frame rate and the
current assist, so a headset session can be read back without a debugger.

## How it is drawn

No post-processing and no refraction, so it stays cheap in a headset: an unlit "glowing gel"
shader (hot core, rim, bubbles, two highlights), additive halo sprites as fake bloom, and
instanced decals for splats (a procedural shape with gooey arms and drops, clipped to the disc or
the slab it landed on, following the ground on the hill), drips, and flying droplets.
Marmots are two meshes each (a vertex-coloured body and the eyes), all seven burrows two meshes
in total, and at most three marmots are drawn at once.
`field.ts`, `gesture.ts` and `round.ts` are plain maths with no imports, tested in
`test/slime-lab.test.mjs` and `test/slime-lab-round.test.mjs`.
The hill is written twice, in `field.ts` and in `GROUND_GLSL` (`shaders.ts`): change both.

## What is checked, and what is not

`scripts/smoke-slime-lab.mjs` (check `slime-lab`) runs the page in a desktop browser: the French
notice without VR, the mouse stand-in painting slab, ground and discs, then hands placed joint by
joint through the input rig: dip, sticky blob, thread to the pot, one release per forward swing,
blob kept through lost tracking, pinch-pull-release, cancelled pull and twitch. Then one seeded
round, stepped frame by frame: a blob on the gong, the countdown, the discs going down, a marmot
hit by a throw and another by the slingshot, an escape, three marmots out together, the result,
the record kept, the discs back. Its captures are in `output/smoke/slime-lab-*.png`; it waits for
a live WebGL context before each one, because a headless browser can lose and restore the context
just after load (the page recovers).

**Not checked anywhere but in the headset:** how the throw feels, whether the release moment
matches a real arm, how Quest hand tracking copes with a fast swing (hands often leave the
cameras' view at the end of one), stereo look and glow levels, and the frame rate. For the round:
whether the pace can be played at all with real arms (the smoke's throws are aimed by arithmetic
and leave the instant a marmot shows), whether the far burrows are in reach, and whether the
banner sits where the eyes want it.

## First headset session

1. Throw ten blobs from each pot at the slab. Do they leave when you expect? Too early, too late?
2. Aim at the near discs, then the far one. Short? Try `?gain=1.6`. Too easy or strange? Compare
   `?aide=0` and `?aide=1`.
3. Ten shots with the slingshot at the same targets.
4. Strike the gong and play a round with each gesture (`?manche=30` for a short one). Which of
   the two would you want for it? Do marmots leave too soon, or wait too long? Are the far ones
   (30 points) in reach?
5. Read the board: frames per second while slime is flying and after about fifty splats.
