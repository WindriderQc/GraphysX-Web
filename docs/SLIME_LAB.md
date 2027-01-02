# Slime lab

The first step of a series of small hands-only VR games where the player stands still and plays
with what is around them. The lab exists to find the look of the slime and to compare two ways of
throwing it. Since the first headset session had not yet chosen between them, the first game is
built on both: timed rounds of marmots popping out of burrows, started from inside the lab and
played with either gesture, so the choice can be made in the game it is for. That game is becoming
"Slime et Marmottes": its design and its building plan are in
[SLIME_GAME_DESIGN.md](SLIME_GAME_DESIGN.md). The lab plays the first two steps of that plan:
a night of three rounds, and a hill that lights up with every marmot hit and stays lit. Since the
third step the game has a page of its own, `/slime-et-marmottes.html`, built on the lab's modules:
see [SLIME_GAME.md](SLIME_GAME.md). The lab stays the bench where things are tuned: every setting
below is still on its page, and it keeps its own hill and records on the device, apart from the
game's.

It is a **separate page**, not part of the GraphysX runtime: `slime-lab.html` with its code in
`src/slime-lab/`, its own three.js renderer and frame loop, on the shared WebXR pieces in
`src/xr/` (session, hands, Quest profiles). The product build publishes it at
**`/slime-lab.html`**. Nothing links to it yet.

## What is there

A night hill covered with sleeping mushrooms, a moon, fireflies, and four glowing mushrooms round
the bench. In front of the player: two pots of
glowing slime on stumps (lime, magenta) and a big slingshot between them. To paint: a slate slab at
3.3 m, five bullseye discs on springy posts between 3.5 m and 7.2 m, and the ground itself. The
bench follows the player's height when the session starts. To the right, low and close, a golden
gong; on the hill, seven burrows; above the slab, a banner.

| Gesture | How |
| --- | --- |
| Bare-hand throw | Dip a hand in a pot: slime sticks to it, more for a longer dip. Close the hand on it: the blob is squeezed and squelches. Swing the arm and open the hand: the blob leaves as the hand opens, as fast as the hand was going and heading where it was going 35 ms before. A hand opened without moving keeps its blob. No pinch, no button. The first lab's release is kept to compare ("fouetté" on the page): the blob leaves by itself when a fast swing slows down, whatever the fingers do. |
| Slingshot | A fork as wide as the shoulders, its pouch a strap round a big ball with a handle on each side of it, 19 cm apart. Pinch a handle with each hand, draw back (up to 65 cm), open either hand. A dotted line shows the path. One hand alone draws 21 cm and no further: a lob of about 4 m/s that reaches the near burrows only, while the free handle beats. A pull of less than about 7 cm springs back and never fires. A new colour loads after each shot. |
| Mouse (no headset) | Click throws from each pot in turn, Shift+click or right click uses the slingshot, Space throws a volley, Enter stands in for a blob on the gong, R wipes everything. |

Controllers work as a fallback: the grip is the hand, the trigger or the squeeze is the pinch, and a
controller whose trigger or squeeze is held is a closed hand.
The page has no switch between the two: the headset decides. Put the controllers down and it
passes to hand tracking after a moment; pick one up and it is a controller again. If it does not,
hand tracking or its automatic switch is off in the headset's settings.

The panel of the page is never taller than the window: its title and the button to enter stay on
screen, and the rest scrolls.

### Why the blob follows the grip

The first lab threw the blob by itself at the end of a fast swing, so that nothing had to be timed
with fingers, the part bare-hand tracking does worst. Tried in the headset, that throw was so-so:
the player does not decide when the slime leaves. The default is now the gesture of a real throw:
the hand closes on the blob, and opening it is the throw. The whip is kept behind `?prise=fouet`
("fouetté" on the page), so that both can be compared in the headset.

"Closed" is one number a frame (`handOpenness` in `gesture.ts`): for each of the four fingers, how
far its tip is from the wrist, counted in wrist-to-knuckle lengths, then the mean. A ratio of
lengths of the same hand: a child's hand reads the same, and it needs three joints a finger and no
rotation. The hand is closed at 1.35 or under and open at 1.5 or over (`GRIP`); between the two it
stays as it was. The thumb is not read, and a pinch alone does not close the hand.

| Hand | Reads |
| --- | --- |
| Fist | 0.8 |
| Loose fist | 1.0 |
| Closed round a tennis ball | 1.3 |
| Half open, or pinching with the other fingers out | 1.6 |
| Hanging relaxed | 1.8 |
| Flat | 1.9 |

These readings are of a drawn hand (a palm of 95 mm, finger bones of 45, 25 and 22 mm) in the unit
tests. None was measured on a Quest: the two thresholds are a proposal.

| When | The blob |
| --- | --- |
| The hand closes on it | Is held: drawn a fifth smaller, glowing more, with one squelch. The blob hides the fingers, so this is how the player knows. A change of grip counts once it has been read for 25 ms (three frames at 72 Hz): one bad frame neither takes nor drops a blob. |
| The closed hand opens while moving | Leaves with the hand's velocity at the first frame it was read open. The 25 ms are given back: the blob starts where that flight has taken it since. |
| ...and the hand had been faster, forward, in the 0.2 s before | Leaves with that fastest moment instead, aimed by `avance` like the whip. The headset reads fingers late, more so on a fast hand: by the time it says "open" the hand is slowing down. Only a forward swing is looked back to, never a back-swing, a dropped arm or a sideways sweep. |
| The hand opens slower than 0.6 m/s | Stays. Slime is sticky: it is there for the next grip. A blob that would only fall at the player's feet is better kept, and a hand misread as open while it carries a blob costs nothing. |
| An open hand swings, however fast | Stays: it waits for the grip. This is where the whip threw. |
| The hand opens in a pot | Stays, and grows. A fist dips as well as an open hand: the lowest point of the fingers decides. |
| A closed hand is lost from view on a forward swing (over 1.5 m/s on its last frame) | Is thrown, with the fastest moment it was seen at: the swing outran the cameras. |
| A hand is lost at rest, or on its way back | Stays. The grip is kept as last seen: a hand that comes back open opened where the cameras could not see it. |
| ...and comes back open (read open within 0.1 s of being seen again) | Only a throw counts, as for a hand that is lost: forward and over 1.5 m/s, and the blob leaves with the first velocity that hand has again. That is an overhand throw, the hand going back past the ear. An arm that relaxed at the player's side and comes back up keeps its blob, and so does a hand the headset misreads on its first frames back. |
| A hand lets go of a slingshot handle | Stays, for half a second after the handle: both hands open together and only the first one fires. |

Three pure pieces in `gesture.ts`: `handOpenness`, `HandGrip` (the two thresholds and the settling
time) and `GripThrow` (the velocity at release). `main.ts` reads the joints; `release` is shared
with the whip.

### Why the blob leaves early

An empty hand is fastest late in its arc, when it is already turning down into the follow-through.
The first headset session said it plainly: every throw landed a little low. So the release keeps
the speed of the fastest moment but takes the direction of a moment before it (`FLING.lead`,
35 ms; at a brisk swing that is some fifteen degrees higher), and the blob starts where that
earlier flight has carried it since, not on a hand that has gone on. Only moments of the same
forward swing count: a flick shorter than the lead is aimed by its own first frame, never by the
back-swing. `?avance=0` is the old behaviour, to compare in the headset. The lead applies to both
releases: a hand that opens at its fastest is pointing just as low as one that is left to slow down.

### Why two hands

The first slingshot was a toy pinched between two fingers. This one is drawn with the arms: it is
slower to load and a deliberate choice against the quick throw, with a ball four times the size
and a splat to match. A grip on the pouch outlives what the headset reports (`pinchHold` in the
input rig): it ends when the fingertips have really parted, and a hand lost for less than a third
of a second keeps its hold, because a pouch drawn to the belly is where hands are seen worst. A
hand lost for longer is off the pouch, never a shot, and the other hand keeps the full draw.
A hand on a handle takes no slime from a pot it passes over: the draw ends between the two pots.

The handles are on the sides of the ball: 9.5 cm from its middle for a ball 8 cm in radius
(`FORK.grip`), most of the way sunk in its slime. The first big slingshot had them 28 cm apart,
which the headset said was too far: the two hands should hold the ball itself. What their distance
changes: where the hands go to take the pouch (a pinch within 15 cm of a handle takes the nearest
free one, so anywhere on the ball will do), how close the two hands are through the draw, and how
far to the side of a lone hand the ball hangs. It changes nothing of the shot: the pouch is the
middle of the two hands whatever their distance, the shot goes from there through the fork, and its
speed comes from the length of the pull alone.

The fork stands low, its pouch at the height of the belly (`FORK` in `field.ts`): a test checks
that the ball at rest never stands between the player's eyes and a marmot, at any burrow, for
eyes from 1.25 m to 1.85 m.

## The night: three rounds up the hill

A blob on the gong starts a night: hands only, no menu. A night is three short rounds, each
opening more of the hill, with a pause between two rounds that only the gong ends. This is step 1
of the plan in `docs/SLIME_GAME_DESIGN.md`; step 2, what a night leaves on the hill, is the next
section. The moons a night earns are still words on the banner.

| Round | Burrows open | Marmots out together | A marmot stays | A free place waits | Golden marmot |
| --- | --- | --- | --- | --- | --- |
| 1. Le pied | The three near ones (10) | One, then two from the middle of the round | 3.8 s at the start, 3.2 s at the end | 1.8 s, then 1.2 s | About 1 in 17 |
| 2. Le flanc | Five: near and sides (10, 20) | Two from 40 % of the round, three for its last tenth | 3.4 s, then 2.6 s | 1.4 s, then 0.9 s | About 1 in 8 |
| 3. La crête | All seven (10, 20, 30) | Two from a third of the round, three from three quarters | 3 s, then 2 s | 1 s, then 0.6 s | 1 in 5 |

Left alone, the three rounds send about 17, 23 and 31 marmots.

| What | How it behaves |
| --- | --- |
| Length | 45 s a round unless the address says otherwise (`manche`), the same for the three. |
| The gong | Before a night it starts one. During a round it is down in the hill with the discs. In a pause it starts the next round. After the night it starts another one. |
| The pause | The discs and the gong come back, the banner says how the round went and which one the gong starts. The slab is there to paint. A full minute without a single throw, at anything, ends the night where it is; every throw gives the minute back. |
| Glows ("lueurs") | The rounds' points added up: 10, 20 or 30 by burrow, 50 for a golden marmot. The banner shows the night's running total during a round. |
| Moons | Zero to three for the night, from the share of marmots hit among those that came out and went back down: one from 40 %, two from 60 %, three from 80 %. A share, not a total, so a slow night is worth as much as a fast one. A night cut short is judged on the rounds it played. |
| The dawn | After the third round, or after the silent minute: glows, moons, "n marmots out of m", and the record. It stays on the banner until the gong is struck again. |
| Record | The best night on this device, in glows, kept per round length in the browser's storage (`graphysx.slime-lab.night.<seconds>`). The key of the single-round lab (`graphysx.slime-lab.record.<seconds>`) is no longer read. |

Every number above is a proposal to settle in the headset: the 45 s, the minute, the moon
thresholds (`NIGHT` in `night.ts`) and what each round asks (`CLIMB` in the same file).

The rounds are calmer than the lab's single round was, on purpose. Moons count the share of
marmots hit, so they depend on how many come out against how fast slime can be thrown, and the
lab's round sent about 43 marmots in 60 s. `CLIMB` was set against a crude player made of
arithmetic: one blob at a time, at the marmot that has waited longest, landing 0.8 s later.

| That player | Share hit, by round | Night | Moons, most nights | With the lab's round instead |
| --- | --- | --- | --- | --- |
| A blob every 3 s, 60 % on target | 42 %, 30 %, 17 % | 28 % | none | 18 %, none |
| Every 2 s, 80 % on target | 80 %, 57 %, 35 % | 54 % | one | 32 %, none |
| Every 1.5 s, 85 % on target | 94 %, 78 %, 55 % | 74 % | two | 50 %, one |
| Every 1.2 s, 90 % on target | 99 %, 96 %, 71 % | 87 % | three | 64 %, two |

This says the thresholds can be told apart with these rounds. It says nothing about real arms:
how often a player can dip and throw, and how many blobs land, is only known from the headset.
The slowest row is the one to watch for a young player: no moon at all, which is what the
design's gentler night for small players (not built yet) is for.

The night's rules are in `night.ts`, pure and import-free like `round.ts`: which round comes
next, with which burrows and settings, how long a pause may last, and the sums. It never touches a
marmot: `main.ts` hands the round it names to `MarmotRound.start` and gives it back the round's
tally when the time is up. Rows of burrows are read from what a burrow is worth, so `night.ts`
needs no map of the hill. A seeded night replays the same three rounds
(`__SLIME_LAB__.seedRounds(7)` in the page: the rounds take seeds 7, 8 and 9). Tests are in
`test/slime-lab-night.test.mjs`.

## The hill lights up

Step 2 of the plan. A marmot that is hit carries the light down into its galleries, and the hill
keeps it: every night adds to what the last one left.

| What | How it behaves |
| --- | --- |
| A touch | A marmot that is hit lights one mushroom by its burrow, and the stretch of gallery that leads to it shows through the ground. The light runs down the gallery from the burrow, then the mushroom swells and comes on. It takes the colour of the slime the marmot received: lime or magenta from the pots, any of the five from the slingshot. |
| The golden marmot | Three lights at once instead of one, in the colour she received, and marked as hers for good: a cap 1.4 times as wide with golden spots and a golden rim, and a golden ring on the ground. |
| Where | Four galleries leave each burrow, each with room for six mushrooms: 24 lights a burrow, 168 on the hill. The four grow together, a mushroom each in turn, from the burrow outward. A burrow that is fully lit takes no more: a hit there still scores. Mushrooms grow with the distance, so the far zones read from the bench: a cap about 10 cm across at 3 m, 25 cm at 10 m. None stands between a player and a marmot, from eye heights of 1.25 m to 1.85 m. |
| It stays | Nothing is ever put out: not by a miss, not by a night cut short, not by a new night. The hill is written to the device at every touch and read back when the page opens. |
| Zone by zone | A round opens only some burrows, so the foot of the hill lights up first, then its sides, then the ridge, and the far zones fill more slowly: fewer marmots come out there. Until then their mushrooms stand asleep, dark and cold. |
| Between two rounds | What is lit pulses gently, and the pulse travels outward from each burrow along its galleries. During a round nothing pulses: the eyes stay on the marmots. |
| The moon | It is the round's clock. It leaves the left ridge as the round starts, passes above the banner at half-time and reaches the right ridge when the time is up; the banner keeps the figures. Between two rounds it goes round out of sight and waits on the left ridge. |
| The dawn | After the third round, or after the silent minute: the moon goes down, the sky warms from the ridges up (peach, then rose, the night still overhead), the stars fade and everything that is lit pulses at full strength. The banner gives the result as before and the gong is back. Six seconds to come, two to leave when the gong starts another night. |

How fast the hill fills is arithmetic, like the moons: the same crude player as above, forty
seeded nights each, on a dark hill.

| That player | Lights in a night, per burrow: foot, side, ridge | On the whole hill | Nights to fill the foot, the side, the ridge |
| --- | --- | --- | --- |
| A blob every 3 s, 60 % on target | 5.0, 2.2, 1.2 | 22 of 168 | about 5, 11, 20 |
| Every 2 s, 80 % on target | 11.1, 5.1, 2.4 | 48 | about 3, 5, 10 |
| Every 1.5 s, 85 % on target | 16.4, 7.8, 3.4 | 72 | about 2, 4, 8 |
| Every 1.2 s, 90 % on target | 21.2, 11.9, 5.0 | 97 | about 2, 3, 5 |

It says that with 24 lights a burrow the hill is neither full after a night nor out of reach: the
slowest player sees the foot of the hill whole within a week of one night a day, and the ridge is
a matter of weeks. It says nothing about real arms, like the table of moons. The numbers are `HILL`
in `hill.ts` (galleries, lights along each, lights for a marmot and for the golden one) and `SKY`
in `sky.ts` (the moon's way, the dawn, the pulses): all proposals to settle in the headset.

### What the device keeps

One hill per device, whatever the length of the rounds, under its own key in the browser's
storage, apart from the record's: `graphysx.slime-lab.hill`. Its value looks like
`{"v":1,"lit":["0110","","b1","","","",""]}`: one string per burrow, one character per light in
the order they came on. A digit is the colour of the slime (0 lime, 1 magenta, 2 cyan, 3 amber,
4 violet); a letter is the same colour brought by the golden marmot (`a` for 0, `b` for 1, and so
on). Where each light stands is not stored: it is worked out again from a seeded layout
(`hillLayout` in `hill.ts`), so a later change of layout moves the lights and loses none.

Reading is tolerant (`Hill.read`): nothing stored, text that is not JSON or a hill of another
version gives a dark hill; a damaged one keeps every light that can be read, and never more than a
burrow holds. The page cannot fail on what it finds there. The version number is there so that a
later format can be told from this one. A hill of another version is not converted: it is left
dark, and the first touch writes over it. The step that changes the format has to write the
conversion.

| Address | What it does |
| --- | --- |
| nothing, or `colline=garde` | The device's hill: read when the page opens, written at every touch. "gardée" on the page. |
| `colline=essai` | A trial hill: it starts dark and lights up as usual, and nothing is read from the device nor written to it. The kept hill is as it was at the next visit. "essai" on the page. |
| `colline=pleine` | A trial hill with all its 168 lights on, to see where the hill is going and what it costs in frames. Nothing is read nor written. "pleine" on the page. |
| `colline=neuve` | Puts the device's hill out, for good, once: the setting then leaves the address, so that neither a reload nor a link of the panel does it again. The record stays. Not offered on the page, on purpose: one stray pinch would cost weeks of nights. |

### Proposals made while building it

None of these was decided beforehand; each is a small change if the answer is no.

1. The golden marmot gives three lights, marked as hers (`HILL.elder`).
2. A fully lit burrow takes no more. Its light does not go to a neighbour.
3. A light keeps the colour of the slime whatever threw it, so the slingshot's cyan, amber and
   violet are on the hill before the third pot exists.
4. The moon crosses the whole sky in each round, three times a night, rather than once for the
   night. Only the disc in the sky moves: the light on the scene and the highlights on the slime
   stay where they were.
5. The ten always-lit mushrooms that decorated the hill are gone; the four round the bench stay.
   Where a lit mushroom means a marmot was hit, lit ones that mean nothing would lie.
6. The banner says nothing about the hill: the hill is its own display.
7. The hill is written at every touch, not at the end of a night: a headset taken off in the
   middle of a round loses nothing.
8. Marmots do not salute at dawn. A marmot's pose belongs to the round, which is over by then:
   not simple enough to be part of this step.

The rules are in `hill.ts` and `sky.ts`, pure and import-free like `round.ts` and `night.ts`:
what is lit round each burrow and in which colour, what a touch adds, the text that is kept and
how it is read back, where each light stands, and where the moon is. `glow.ts` draws the lights,
`world.ts` the sky (`setSky`), and `hillside.ts` holds them together for the page and is the only
one to touch the browser's storage. Tests are in `test/slime-lab-hill.test.mjs`.

## A round

Three beats, during which the five discs and the gong go down into the hill so that nothing but
the slab stands between the player and a burrow; then the round, then the discs come back.

| What | How it behaves |
| --- | --- |
| Burrows | Three near (about 2.9 m, 10 points), two on the sides of the slab (about 4.9 m, 20 points), two far up the hill (about 7.4 m, 30 points). None behind the slab, for a short or a tall player. A round may open only some of them. |
| Marmots | Never twice running from the same burrow. How many are out together and how long each stays are the round's own settings (the table above); a round that says nothing plays the lab's first rules: one at a time for the first third, two until three quarters, then three, each out about 3 s at the start and 1.7 s at the end, for 60 s. |
| A hit | The marmot must be at least half out. The blob meets a ball a little wider than the animal (29 cm in radius), so a near miss counts. It takes the slime's colour, keeps on its fur the blob that hit it, flattened into a patch (about 15 cm across for a hand's blob, never a bigger ball than was thrown), sways dizzy for half a second and drops. Points float up from it. |
| Golden marmot | After the first tenth of a round: 50 points wherever it comes out, and it stays only 60 % as long. How often is the round's setting. |
| A miss | A marmot that goes back down untouched is counted as escaped. Nothing is lost: the banner says "n marmottes sur m". One still out when the time is up is nobody's miss, and is not counted as having come out. |
| Aim assist | Bare-hand throws are bent toward a marmot that is out, as they are toward a disc; the slingshot gets a smaller share, as before. |

The rules are in `round.ts`: plain data and one seeded generator, no drawing and no clock of its
own, so a round can be replayed exactly (tests in `test/slime-lab-round.test.mjs`). Its numbers
are in `ROUND` at the top of that file; `MarmotRound.start` takes a `RoundSetup` for one round:
the open burrows and any of those numbers. One of them, `patient`, is 0 in every round of the lab:
it is how many of a round's first marmots wait to be hit, time stopped, and only the game's first
night sets it ([SLIME_GAME.md](SLIME_GAME.md)). `marmots.ts` draws what the round decides and
`scoreboard.ts` writes the banner and the floating points.
Burrow places are `BURROWS` in `field.ts`; a test checks that a whole marmot shows at each of
them from eye heights of 1.25 m to 1.85 m and from the desktop camera.

## Tuning from the address

| Parameter | Values | Meaning |
| --- | --- | --- |
| `aide` | `0`, `0.5` (default), `1` | Aim assist: bends a near miss toward a disc, the gong or a marmot that is out, keeping its speed. The slingshot gets 60 % of it. |
| `avance` | milliseconds, `0` to `120`, default `35` | How long before the hand's fastest moment a thrown blob takes its direction, with either release. The page offers 0 ("tard"), 35 ("tôt") and 70 ("très tôt"). Raise it if throws still land low, lower it if they fly high. |
| `colline` | `garde` (default), `essai`, `pleine`, `neuve` | Which hill is played: the device's own, a trial one that starts dark, a trial one fully lit, or the device's own put out first. See "What the device keeps". |
| `coule` | `0`, `1` (default), `2` | How much slime goes on flowing once it is down on the slab or a disc: not at all ("aucune", slime stays as it landed, as before), a little ("légère"), plainly ("marquée"). See "Slime that goes on flowing". |
| `gain` | number, default `1.3` | Hand speed to launch speed. Raise it if throws fall short. |
| `manche` | seconds, `10` to `180`, default `45` | Length of each of the night's three rounds. The page offers 30, 45 and 60. |
| `prise` | `main` (default), `fouet` | What lets a blob leave the hand. `main`: the hand that closed on it opens ("main fermée" on the page). `fouet`: the first lab's whip, a fast swing that slows down, whatever the fingers do ("fouetté"). |
| `profil` | `quality`, `balanced` (default), `economy` | Quest render profile (`src/xr/quest-profile.ts`). |

The small board on the bench shows the last throw (gesture and speed), the frame rate and the
current assist, so a headset session can be read back without a debugger.

## How it is drawn

No post-processing and no refraction, so it stays cheap in a headset: an unlit "glowing gel"
shader (hot core, rim, bubbles, two highlights), additive halo sprites as fake bloom, and
instanced pieces for splats (a procedural shape with gooey arms and drops, clipped to the disc or
the slab it landed on, following the ground on the hill), drips, and flying droplets.

What a blob leaves where it lands is counted in `splash.ts`, plain numbers with no imports, tested
in `test/slime-lab-splash.test.mjs`. Its crown is 6 drops and 0.7 more for each metre a second it
came at (9 and 0.8 off a marmot): ten for a hand's throw at the ground. One drop in two leaves a
mark where it falls, the first of a crown always, and chance has no say in it. A mark is 1.15
times as wide as its drop: 2 to 5 cm for a hand's blob, up to 1.45 times as long where the drop
came skimming. On a marmot the blob stays as the ball it was and flattens in a sixth of a second
into a patch 1.45 of its radii wide and half a radius thick, half of it in the fur: never more
slime than was thrown.

A splat is not a sticker. In a headset a flat shape stays flat whatever its shading says, so each
splat is a grid whose vertices rise with the thickness of the slime: a steep wet rim, then a
mound, about 4 cm at the middle of a hand-thrown blob's splat. It lands small and tall, then
spreads and settles with a shiver. One side of the mound is lit and the other is not, the bubbles
inside are drawn where they would be seen through the gel (each eye finds them at its own place),
and a thin dark line marks where it meets the surface. The shape is one GLSL function
(`SPLAT_FIELD` in `shaders.ts`) shared by the vertices and the pixels. The grid is 28 cells a side
on the balanced profile, 36 on the fine one and 18 on the light one: up to 110 splats of about
1,600 triangles each when the pool is full. Drips and the small stains of droplets stay cheap.
A drip is a flat piece of its own, drawn under the splats. It starts well inside the body it
leaves, so the body covers its top and the drip comes out from under the body's own edge, lobes,
arms and relief included. It is widest where that edge is expected (`bodyEdgeBelow` in
`flow.ts`, plus the slide of the body where slime flows) and thins below: the thread has a root.
Drawn over the splat, as it first was, it lay on the mound as a tube with a flat top, and that
join showed in the headset (2027-01-01). The price: a drip that runs down across another splat
passes under it, whichever of the two landed first.
Marmots are two meshes each (a vertex-coloured body and the eyes), all seven burrows two meshes
in total, and at most three marmots are drawn at once.
The lights of the hill are four draw calls whatever is lit (`glow.ts`), and no light is added to
the scene. One instanced mesh holds the 168 mushrooms, asleep or lit: a stem, a cap and its gills,
92 triangles each, glowing by their own shading. Two instanced sheets stand for what a real light
would do round a lit one: a pool on the ground that follows the hill (72 triangles) and a halo
that faces the eye (2). One ribbon is all the galleries, and the part of it that is drawn grows
with the hill (12 triangles a stretch). When a light comes on and how it pulses are formulas of the
shared clock, so nothing is worked out per frame. A dark hill draws its mushrooms only, 15,456
triangles; fully lit it is three draw calls and 14,448 triangles more, as the smoke counts them
(`__SLIME_LAB__.cost()`, the renderer's own figures for a frame, read on a dark hill and on a
full one from the same place). Pools, halos and galleries are
added to the picture and overlap near the burrows: what that costs a Quest in pixels is not known.
The sky is the dome it was, with the moon's place and the dawn as two uniforms.
`field.ts`, `gesture.ts`, `round.ts`, `night.ts`, `flow.ts`, `splash.ts`, `hill.ts` and `sky.ts` are
plain maths with no imports, tested in `test/slime-lab.test.mjs`, `test/slime-lab-round.test.mjs`,
`test/slime-lab-night.test.mjs`, `test/slime-lab-flow.test.mjs`, `test/slime-lab-splash.test.mjs`
and `test/slime-lab-hill.test.mjs`.
The hill is written twice, in `field.ts` and in `GROUND_GLSL` (`shaders.ts`): change both.

### Slime that goes on flowing

A splat used to be frozen a second after it landed: it spread, settled with a shiver, and only the
drips thrown out by the impact ran on for a few seconds. With `coule` it goes on moving on the
slab and on the discs, a little and now and then. Three things, and no more:

| What | Light (`coule=1`, the default) | Marked (`coule=2`) |
| --- | --- | --- |
| The body sags: the lower half of the splat slides down over half a minute. Its top edge holds; the tips of the arms and the drops beyond them are too thin to move. | 1 to 2.5 cm under a hand-thrown blob | 2 to 5 cm |
| A drop lets go: some seconds after landing it swells under the body for three seconds, lets go and runs down, slower and slower, leaving a thread. | one splat in two, after 4 to 30 s, 6 to 17 cm further down | four in five and up to two runs, after 1.5 to 18 s, 10 to 25 cm |
| Later drops follow the threads: once a thread has stopped growing, a drop comes down it now and then and melts into the one at its tip. The drips of the impact carry them too. | every 45 to 90 s, less than one time in two | every 22 to 42 s, seven times in ten |

The lengths are for a hand-thrown blob; a slingshot ball's splat is nearly twice as big and so
are they. On the ground nothing flows, whatever the slope: only the slab and the discs count.

Nothing is simulated and nothing is stored. Each of the three is a formula of the splat's seed
and its age, written once in `flow.ts` and once in GLSL (`SPLAT_FIELD`, `FLOW_SETUP` and
`FLOW_FOLLOW` in `shaders.ts`, which take their numbers from `flow.ts`): change both together.
The sag and the runs are part of the shape function itself, so the raised vertices, the outline,
the shading and the dark line along the surface move as one. What is the same for a whole splat
(which way is down in its own axes, how far it has slid, where each run has got to) is worked out
in the vertex shader from what the instance already carries and handed flat to the pixels: no
instance buffer is written after a splat has landed, no piece of slime is added, and the grid is
the one it had. A page stepped by hand replays it exactly.

A run never reaches the edge of what its splat is on: its length is capped by the room left below
it, from the slab's frame or from the disc's centre and radius, and it stops a centimetre short,
drop included. Past the edge everything is cut as before, so a body that sags into the foot of the
slab simply goes behind it.

`coule=0` is not a branch in the shader: the flow is left out of the programs, and a splat's is
then the one that shipped before the flow.

Left out on purpose: a shimmer to make old slime look wet. The landing already has its shiver,
and at the slab's distance what a shimmer would move (the bubbles, the highlights) is one to four
pixels wide in the headset, where it would read as noise; it would also be paid in every pixel of
every splat. It was reasoned about, not prototyped.

Known limits: a run and a drip of the impact can leave the body at the same place, and the run,
which is part of the splat, is then drawn over the drip; when a disc is struck hard from the side its runs
swing with it for a second, because down is taken from where the disc is now; a run is thinner
than a cell of the splat's grid, so from a metre away and nearly edge-on its thread is seen to
waver by a few millimetres (its outline, drawn per pixel, is right; the vertices under it are
too few to carry it evenly). And beside the drips of the impact, which are longer and thicker and
under nearly every splat on the slab, the light setting changes a still picture very little: what
it adds is that something still moves half a minute after the throw.

Through a night the flow keeps its own clock: nothing is wiped or paused at the gong, in the
pause or at the dawn, so slime on the slab goes on flowing behind the marmots. The discs and the
gong are down in the hill for a round and their slime with them, where it flows unseen: the blob
that strikes the gong never shows its drop letting go, only the run it has left once the gong is
back up, and a night leaves at least three of them there.

## What is checked, and what is not

`scripts/smoke-slime-lab.mjs` (check `slime-lab`) runs the page in a desktop browser: the French
notice without VR, the mouse stand-in painting slab, ground and discs, then hands placed joint by
joint through the input rig, open or closed into a fist: dip, sticky blob, thread to the pot; the
grip: slime on an open hand kept through a whip, a hand read closed on its third frame and its blob
squeezed, kept through a whole swing and through an opening at rest, thrown once, on the third frame
the hand is read open in full swing, at the speed of the swing; a fist scooping in the pot, an
opening read late thrown as fast as the swing was, a closed hand lost in full swing thrown, one lost
on its back-swing and seen again open in full swing thrown on its third frame back, one lost at rest
kept, and kept again when it comes back open at the pace of a reach; then the slingshot: a handle on
each side of the ball and sunk in it, a grip away from the handles takes nothing, one hand draws a
short way and lobs, two hands draw it fully and the shot is more than twice as fast, the hand that
lets go of its handle keeps its own blob, a hand lost for a blink keeps its grip, one lost for good
is off the pouch without a shot and the draw stays, a twitch fires nothing. Before the hands, the
flow: chance is seeded for that part, a blob lands on the slab, and 42 s later the picture is read
back where `flow.ts` says its drop has got to: slime inside the drop, bare slab a centimetre under
it and beside it, so the shader and the formulas cannot drift apart unnoticed; no piece of slime was
added for it, a splat on the ground does not flow and one on a disc keeps its drop inside the rim.
The same picture is read once more without the drips: nothing changes where the blob's drip starts,
inside the body, and the drop at its tip is gone, so the splat does cover the top of its drip. Then
one seeded night, stepped frame by frame: a blob on the gong, the countdown, the discs going down, a
first round on the three near burrows with a marmot hit by a throw and another by the slingshot, an
escape, never three marmots out; the pause with its banner, a blob on the slab that keeps it waiting
past the minute, the gong for the second round on five burrows, the keyboard stand-in for the third
on all seven with three marmots out together; the dawn with glows added up, moons worked out again
by the smoke, the record kept; then a second night where nothing is thrown, ended by the silent
minute, which leaves the record alone. Through that night the hill is read at each step: dark
before it, one light at the burrow of the first marmot hit, in a pot's colour, and the device
holding it at once; the slingshot's ball giving its own colour; after each round a light for every
marmot the round counts as hit, three for a golden one, round the burrows that round had open and
nowhere else; the moon as far on its way as the round is through its time, back on the left ridge
in the pause; the dawn at 1 after twenty seconds with the moon down and the pulse at full; nothing
changed by the night without a throw. Then the same device again: a reload finds the hill as the
night left it; a hill with all its lights, written by hand as the page writes it, is read back
whole and costs three draw calls more than a dark one; `?colline=essai` starts dark, lights up and
leaves the device alone; `?colline=pleine` shows every light and leaves it alone too;
`?colline=neuve` puts the device's hill out once and keeps the record; storage cut short, of
another version or damaged still gives a hill to play. Last, on a page of its own opened with `?prise=fouet`, the
first lab's release: a back-swing neither throws nor arms, one release per forward swing as the hand
slows, the same out of a fist, blob kept through lost tracking. Its captures are in
`output/smoke/slime-lab-*.png` (`slime-lab-stuck.png` and `slime-lab-grip.png` for the same blob on
an open hand and in a closed one, `slime-lab-handles.png` and `slime-lab-draw.png` for the handles
on the ball as the player sees them, at rest and drawn; `slime-lab-pause.png`, `slime-lab-night.png`
and `slime-lab-night-banner.png` for the night's banners; `slime-lab-hill-dark.png`,
`slime-lab-hill-half.png`, `slime-lab-hill-dawn.png`, `slime-lab-hill-kept.png`,
`slime-lab-hill-full.png` and `slime-lab-hill-trial.png` for the hill before its first night, after
two rounds, at dawn, found again after a reload, with every light on, and dark again as a trial);
it waits for a live WebGL context before
each one, because a headless browser can lose and restore the context just after load (the page
recovers).

**Not checked anywhere but in the headset:** how the throw feels, whether the release moment
matches a real arm, how Quest hand tracking copes with a fast swing (hands often leave the
cameras' view at the end of one), stereo look and glow levels, and the frame rate. Since the first
session: whether 35 ms of lead is the right amount, whether two hands drawn to the belly stay
tracked, whether the raised splats read as thick in stereo, and what they cost in frames once a
hundred of them are down. For the flow: whether a drop creeping down the slab is seen at all from
3.3 m, or too much; whether "light" is the right amount; and above all what it costs. On a steep
splat each pixel pays a little more (one square root and two smooth steps for the sag, as much
again for each run it has sent, against some thirty sines and twenty square roots already there)
and each vertex works out the splat's flow before its height. A splat on the ground pays one test
per pixel and a few multiplications per vertex. That is an argument, not a measurement: the
browser the checks run in draws in software, so timing the draw there (it was tried: a few per
cent more, inside its own noise) says nothing about a headset. The frame rate on the board with
the slab covered, "aucune" against "légère" against "marquée", is the answer.
Since the grip: how the Quest reads a hand that opens in the middle of a fast swing (how late, and
whether at all when the fingers are hidden behind the hand), whether a fist seen from behind stays
read as closed through the swing, what a hand reads as on its first frames back in view (a closed
hand misread as open for three frames while it moves would be a throw, were it not for the rule on
hands that come back open), whether the two thresholds fit real hands, a child's included, whether
0.6 m/s is the right floor, and whether the squeeze and its squelch are enough to know the grip has
the blob. Since the handles moved: whether two hands 19 cm apart stay tracked through a draw to the
belly, or hide each other from the cameras. For the round: whether the pace can be played at all
with real arms (the smoke's throws are aimed by arithmetic and leave the instant a marmot shows),
whether the far burrows are in reach, and whether the banner sits where the eyes want it. For the
night: the rhythm of three rounds in a row, how tired the arms are by the third, whether 45 s and a
one-minute pause are the right lengths, whether the moon thresholds are fair for real throws, and
whether three lines of result can be read on the banner from where the player stands. For the
hill: everything that is a matter of eyes. Whether a sleeping mushroom reads as dark and a lit one
as lit through the lenses, whether the far zones read from the bench, whether a light coming on
is noticed while aiming at the next marmot, whether the golden marmot's are told apart, whether
the pools on the ground are a glow or a stain, whether the moon can be read as a clock without
looking for it, whether the dawn is seen coming. And the frame rate with the hill lit: the checks
count draw calls and triangles, which say nothing of the pixels a Quest has to blend.

## What the first headset session said (2027-01-01)

The mechanics and the look work, and both gestures are worth keeping. Three things to change, all
done since: bare-hand throws went a little low because the hand carries on after the throw; the
slingshot was too small and should be drawn with both hands; splats looked far too flat.

## What the second try said (2027-01-01, later)

Two things. The bare-hand throw is so-so: it should follow the grab, hand closed or hand open. The
slingshot's handles are too far apart: they should be on the sides of the ball. Both are done
since, and neither has been tried in the headset yet.

## What the third session said (2027-01-02)

On the game's page, after its four subjects. Three things about slime that lands, all changed
since (`splash.ts`) and none of them tried in the headset yet:

- A blob on a marmot looked, all at once, as if a much bigger ball had been thrown. The gob left
  on its fur was 26 cm across whatever the blob, two and a half times a hand's, and it was there
  at once. It is now the blob itself, which flattens there (`GOB`).
- On the ground the splash is liked, but the drops got far too big once they had landed: a mark
  was 2.8 times as wide as its drop, 5 to 17 cm. It is now 1.15 times (`MARK`).
- There were a few too many of them, and they coloured the ground too much: six drops in ten left
  a mark, by chance. Now one in two does, and a crown has about a fifth fewer drops (`CROWN`).

One thing looked wrong and was not found to be: many green mushrooms were lit after a session
played almost only in pink. A pink blob lights a pink mushroom (the check `slime-lab` says so, and
it was tried again by hand), the hill keeps on the device every light of the nights before, and
the slingshot's lights are cyan. `?partie=neuve` on the game's page, or `?colline=neuve` here,
starts again from a dark hill. Whether the player should be told that the hill is kept is not
settled.

## Next headset session

1. Dip a hand, close it on the slime, swing and open the hand: ten blobs from each pot at the
   slab. Does the blob leave when you open, as hard as you threw? If it stays in the hand: did it
   squelch and shrink when you closed? If not, the lab does not see the fist. If it did, open wider,
   or say how you opened. If it leaves before you open, say what the hand was doing.
2. The same ten blobs with "fouetté" on the page, the first lab's throw. Which of the two do you
   want for the game?
3. With the one you keep: do the blobs go where you meant? Still low: "très tôt" on the page.
   High: "tard".
4. Open the hand without moving it: the blob stays stuck. Would you rather it fell? Then throw
   overhand, the hand going back past the ear where the headset loses it: does the blob still
   leave? Then let the arm hang at your side with a blob in the closed hand, relax, and bring the
   hand back up: is the blob still on it?
5. Aim at the near discs, then the far one. Short? Try `?gain=1.6`. Too easy or strange? Compare
   `?aide=0` and `?aide=1`.
6. Ten shots with the slingshot at the same targets, a hand on each side of the ball. Do the hands
   find the handles, and stay on them through the draw? Does one hand hide the other now that they
   are close? Is the pouch at a good height?
7. Strike the gong and play a whole night, once with each gesture ("30 s" on the page for a
   short one). Which of the two would you want for it? Do marmots leave too soon, or wait too
   long? Are the far ones (30 points) in reach on the third round? Are the arms tired before it?
   Does the pause leave the time to breathe, and is its banner read at a glance? At the dawn, can
   the three lines be read, and do the moons match how the night felt?
8. Read the board: frames per second while slime is flying and after about fifty splats. If it
   drops, compare "légère" under Image.
9. Look at a splat from the side, on the ground near you and on the slab. Thick, or still a
   sticker? On the slab, look at where a drip leaves it: out of the body, or still stuck on?
10. Throw five blobs at the slab and watch them for a minute without throwing. Does the slime look
   alive: a body that hangs a little lower, a drop that lets go here and there? Then "marquée"
   and "aucune" under Coulées on the page, same test. Which of the three is the slime you want?
11. Cover the slab (forty blobs or more, both gestures) under each of the three and read the
   frames per second on the board. If "légère" costs frames that "aucune" does not, say so: the
   flow can be kept to the newest splats, or left out of the light image profile.
12. Before a first night, look at the hill. Are the sleeping mushrooms seen, and do they say
   "asleep"? Then hit a marmot: did you see its mushroom come on, and its gallery, in the colour
   you threw? Or were you already looking at the next marmot?
13. During a round, does the moon tell you how much time is left without the banner? Is it ever
   in the way, or out of sight while you aim?
14. After a whole night: does the hill look as if it were coming back to life, or like decoration?
   Is a golden marmot's mushroom told from the others? In the pause and at dawn, is the pulse a
   pleasure or too much? Is the dawn seen coming?
15. Take the headset off, come back later and open the page again: is the hill as you left it?
16. "pleine" under Colline on the page: the hill with every light on. Is it where you want the
   game to go? Read the frames per second on the board, and compare with "essai" (a dark hill).
   If it drops: the pools on the ground are the first thing to make smaller or to leave out of
   the light image profile.
17. Hit a marmot with a blob from the hand and look at its fur: a patch of slime, or still a
   ball? With the slingshot's bigger ball? Then throw at the ground near you and watch the drops
   land: are their marks small enough now, and few enough? If the ground still fills with colour,
   say whether it is the marks of the drops or the splat itself and the light around it.
