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
glowing slime on stumps (lime, magenta) and a big slingshot between them. To paint: a slate slab at
3.3 m, five bullseye discs on springy posts between 3.5 m and 7.2 m, and the ground itself. The
bench follows the player's height when the session starts. To the right, low and close, a golden
gong; on the hill, seven burrows; above the slab, a banner.

| Gesture | How |
| --- | --- |
| Bare-hand throw | Dip a hand in a pot: slime sticks to it, more for a longer dip. Swing the arm forward; the blob leaves when the hand slows down, as fast as the fastest part of the swing and heading where the hand was going 35 ms before it. No pinch, no button. |
| Slingshot | A fork as wide as the shoulders, its pouch a strap with a handle at each end, 28 cm apart. Pinch a handle with each hand, draw back (up to 65 cm), open either hand. A dotted line shows the path. One hand alone draws 21 cm and no further: a lob of about 4 m/s that reaches the near burrows only, while the free handle beats. A pull of less than about 7 cm springs back and never fires. A new colour loads after each shot. |
| Mouse (no headset) | Click throws from each pot in turn, Shift+click or right click uses the slingshot, Space throws a volley, Enter starts a round, R wipes everything. |

Controllers work as a fallback: the grip is the hand, the trigger or the squeeze is the pinch.
The page has no switch between the two: the headset decides. Put the controllers down and it
passes to hand tracking after a moment; pick one up and it is a controller again. If it does not,
hand tracking or its automatic switch is off in the headset's settings.

### Why the blob leaves early

An empty hand is fastest late in its arc, when it is already turning down into the follow-through.
The first headset session said it plainly: every throw landed a little low. So the release keeps
the speed of the fastest moment but takes the direction of a moment before it (`FLING.lead`,
35 ms; at a brisk swing that is some fifteen degrees higher), and the blob starts where that
earlier flight has carried it since, not on a hand that has gone on. Only moments of the same
forward swing count: a flick shorter than the lead is aimed by its own first frame, never by the
back-swing. `?avance=0` is the old behaviour, to compare in the headset.

### Why two hands

The first slingshot was a toy pinched between two fingers. This one is drawn with the arms: it is
slower to load and a deliberate choice against the quick throw, with a ball four times the size
and a splat to match. A grip on the pouch outlives what the headset reports (`pinchHold` in the
input rig): it ends when the fingertips have really parted, and a hand lost for less than a third
of a second keeps its hold, because a pouch drawn to the belly is where hands are seen worst. A
hand lost for longer is off the pouch, never a shot, and the other hand keeps the full draw.
A hand on a handle takes no slime from a pot it passes over: the draw ends between the two pots.

The fork stands low, its pouch at the height of the belly (`FORK` in `field.ts`): a test checks
that the ball at rest never stands between the player's eyes and a marmot, at any burrow, for
eyes from 1.25 m to 1.85 m.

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
| `aide` | `0`, `0.5` (default), `1` | Aim assist: bends a near miss toward a disc, the gong or a marmot that is out, keeping its speed. The slingshot gets 60 % of it. |
| `avance` | milliseconds, `0` to `120`, default `35` | How long before the hand's fastest moment a thrown blob takes its direction. The page offers 0 ("tard"), 35 ("tôt") and 70 ("très tôt"). Raise it if throws still land low, lower it if they fly high. |
| `gain` | number, default `1.3` | Hand speed to launch speed. Raise it if throws fall short. |
| `manche` | seconds, `10` to `180`, default `60` | Length of a marmot round. The page offers 30, 60 and 90. |
| `profil` | `quality`, `balanced` (default), `economy` | Quest render profile (`src/xr/quest-profile.ts`). |

The small board on the bench shows the last throw (gesture and speed), the frame rate and the
current assist, so a headset session can be read back without a debugger.

## How it is drawn

No post-processing and no refraction, so it stays cheap in a headset: an unlit "glowing gel"
shader (hot core, rim, bubbles, two highlights), additive halo sprites as fake bloom, and
instanced pieces for splats (a procedural shape with gooey arms and drops, clipped to the disc or
the slab it landed on, following the ground on the hill), drips, and flying droplets.

A splat is not a sticker. In a headset a flat shape stays flat whatever its shading says, so each
splat is a grid whose vertices rise with the thickness of the slime: a steep wet rim, then a
mound, about 4 cm at the middle of a hand-thrown blob's splat. It lands small and tall, then
spreads and settles with a shiver. One side of the mound is lit and the other is not, the bubbles
inside are drawn where they would be seen through the gel (each eye finds them at its own place),
and a thin dark line marks where it meets the surface. The shape is one GLSL function
(`SPLAT_FIELD` in `shaders.ts`) shared by the vertices and the pixels. The grid is 28 cells a side
on the balanced profile, 36 on the fine one and 18 on the light one: up to 110 splats of about
1,600 triangles each when the pool is full. Drips and the small stains of droplets stay cheap.
Marmots are two meshes each (a vertex-coloured body and the eyes), all seven burrows two meshes
in total, and at most three marmots are drawn at once.
`field.ts`, `gesture.ts` and `round.ts` are plain maths with no imports, tested in
`test/slime-lab.test.mjs` and `test/slime-lab-round.test.mjs`.
The hill is written twice, in `field.ts` and in `GROUND_GLSL` (`shaders.ts`): change both.

## What is checked, and what is not

`scripts/smoke-slime-lab.mjs` (check `slime-lab`) runs the page in a desktop browser: the French
notice without VR, the mouse stand-in painting slab, ground and discs, then hands placed joint by
joint through the input rig: dip, sticky blob, thread to the pot, one release per forward swing,
blob kept through lost tracking; then the slingshot: a grip away from the handles takes nothing,
one hand draws a short way and lobs, two hands draw it fully and the shot is more than twice as
fast, a hand lost for a blink keeps its grip, one lost for good is off the pouch without a shot
and the draw stays, a twitch fires nothing. Then one seeded
round, stepped frame by frame: a blob on the gong, the countdown, the discs going down, a marmot
hit by a throw and another by the slingshot, an escape, three marmots out together, the result,
the record kept, the discs back. Its captures are in `output/smoke/slime-lab-*.png`; it waits for
a live WebGL context before each one, because a headless browser can lose and restore the context
just after load (the page recovers).

**Not checked anywhere but in the headset:** how the throw feels, whether the release moment
matches a real arm, how Quest hand tracking copes with a fast swing (hands often leave the
cameras' view at the end of one), stereo look and glow levels, and the frame rate. Since the first
session: whether 35 ms of lead is the right amount, whether two hands drawn to the belly stay
tracked, whether the raised splats read as thick in stereo, and what they cost in frames once a
hundred of them are down. For the round:
whether the pace can be played at all with real arms (the smoke's throws are aimed by arithmetic
and leave the instant a marmot shows), whether the far burrows are in reach, and whether the
banner sits where the eyes want it.

## What the first headset session said (2027-01-01)

The mechanics and the look work, and both gestures are worth keeping. Three things to change, all
done since: bare-hand throws went a little low because the hand carries on after the throw; the
slingshot was too small and should be drawn with both hands; splats looked far too flat.

## Next headset session

1. Throw ten blobs from each pot at the slab. Do they go where you meant? Still low: "très tôt"
   on the page. High: "tard".
2. Aim at the near discs, then the far one. Short? Try `?gain=1.6`. Too easy or strange? Compare
   `?aide=0` and `?aide=1`.
3. Ten shots with the slingshot at the same targets, both hands. Do the hands stay on the handles
   through the draw? Is the pouch at a good height?
4. Strike the gong and play a round with each gesture (`?manche=30` for a short one). Which of
   the two would you want for it? Do marmots leave too soon, or wait too long? Are the far ones
   (30 points) in reach?
5. Read the board: frames per second while slime is flying and after about fifty splats. If it
   drops, compare "légère" under Image.
6. Look at a splat from the side, on the ground near you and on the slab. Thick, or still a
   sticker?
