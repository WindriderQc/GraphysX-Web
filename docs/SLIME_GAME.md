# Slime et Marmottes: the game's page

The game the [slime lab](SLIME_LAB.md) was built for now has a page of its own:
**`/slime-et-marmottes.html`**, published beside the lab on the same address. It plays steps 3
and 4 of the plan in [SLIME_GAME_DESIGN.md](SLIME_GAME_DESIGN.md). Step 3, "L'accueil sans menu":
the player arrives already playing with slime, and everything that can be chosen is a thing slime
is thrown at. Step 4, "Learning, maths": a lantern on the left opens a night class where the
colour of the slime is the answer (see "The night class"). The lab stays what it was, the bench
where the slime, the gestures and the night's numbers are tuned, with every setting on its page.

Nothing links to the page yet, like the lab.

## What is there

| What | How it behaves |
| --- | --- |
| Arriving | Nothing is asked. The pots, the slingshot, the slab and the discs are there as in the lab, and slime can be thrown at once. The banner says "Slime et Marmottes" and "Lance sur le gong pour veiller". No setting shows in the headset: the board of measures on the bench is the lab's instrument and is hidden here. |
| The slab | Carries the game's name and its season, "La Veillée", written on the slate, then what to do, or how the night went. It is still the canvas: slime lands over the words and the wipe leaves them. The words fade for a round and come back after it. |
| The golden gong | Where it was. It starts the next night of the season, and the next round of a night, as in the lab. |
| Seven moon stones | A row of round stones leaning against the foot of the slab, one a night. Each shows three moons (a crescent, a half, a full one: the ones its night has earned are lit) and its night's number. A stone that has been played, and the stone of the next night, are awake: slime on one of them starts its night. The others sleep: slime sticks to them and starts nothing. A stone's moons and number show through the slime that lands on it, so a stone can always be read. The stone the gong leads to has a gold light round it. Like the discs and the gong, the stones go down into the hill for a night: they slide down along the slab. |
| The first night | Its first marmot comes out of a near burrow and waits to be hit, hopping on the spot. While it waits the round's clock and the moon stand still and nobody else comes out. Nothing has to be read: the banner does say "Lance de la slime sur la marmotte", for who can. Once it is hit, the round goes on as any other. |
| Nights 2 to 7 | Play the plain night for now. What each adds is step 6 of the plan. |
| A dawn | The night marks its stone with its moons, keeping the best it ever had, and the slab gives the result: the three moons, the night's line, glows and marmots, and what the gong does next. The device keeps it at once. |
| After the seventh night | Every stone is awake. The gong leads to the earliest night that has the fewest moons, and the slab says so. |

The place on the left that mirrors the gong now holds the lantern of knowledge (next section).
The ridge is still left empty on purpose: the three lanterns of the seasons go there in a later
step.

## The night class

Step 4 of the plan: Learning, with maths only. Nothing of the night changes: its rhythm, its
glows, its moons, the hill and the moon stones are what step 3 left, and `slime-game` still passes
with its assertions as they were, but for one measure (see "What is checked").

| What | How it behaves |
| --- | --- |
| The lantern of knowledge | A paper lantern on a crooked post, on the left, where the gong would be in a mirror. Its face is a disc as wide as a disc of the lab and carries "1 2 3" and "+ × =". It glows violet and its light beats slowly while it invites. It is a target: slime on it opens the class. It goes down with the stones for a night. |
| The first time | Two mushrooms come out between the lantern and the slab: a small one with "5 6 7" over it, a big one with "8 9 10". The slab asks "Quel âge as-tu ?" and names them. Slime on one chooses the level, which the device keeps; the mushroom takes the slime's colour and goes back down. It is never asked again on that device. |
| A lesson | One rule, twelve placards. Discs, gong and stones go down. The banner gives the class, the subject, the ages and the rule. Each pot gets a sign behind it with what its colour means, in that colour, and the slab recalls both at its top. A young marmot comes out of a near or a side burrow with a placard over its head: a number, dots to count, an operation on two lines, a fraction. |
| The right colour | Slime from the right pot, by hand or by slingshot: the marmot is lit and dances, the placard takes that colour on its rim and goes up on the slab, big, beside what it was, and one of twelve small lights on the slab is lit in that colour. Nothing is lit on the hill and nothing is scored: this is not a night. |
| A wrong colour | The slime slides off in drops, the marmot shakes its head and waits. At the second wrong colour the light over the right pot pulses and its sign swells. Nothing is said or written about it, and nothing is taken away. A placard helped that way comes back once before the end of the lesson. |
| A placard left alone | After about six seconds for the small ones, four for the big ones, the marmot goes back down with it. It comes back later in the lesson. |
| The slingshot | Its pouch takes the colour of the last pot a throw came from, so it answers too. Outside a lesson it changes colour at each shot, as it always did. |
| The end | After the twelfth placard the slab shows the placards sorted in two heaps, one under each meaning, and "12 pancartes rangées". No mark, no count of mistakes. The clearing comes back: slime on the lantern opens the next lesson, the gong opens the night. |
| Leaving a lesson | Two slimes on the lantern, one after the other: the first sets its light beating and the banner asks "Fermer la classe ? Encore une slime sur la lanterne"; an answer to a placard, or six seconds, forgets it. Or a minute without a throw. What was sorted so far is shown; nothing is kept of a lesson that was left. |
| The level moves by itself | Three lessons in a row with at most one placard needing a second throw take a small one up: the slab adds "Tu passes chez les grands !". Two lessons in a row with fewer than half right at once bring a big one back down, without a word. |

The rules: "Plus petit ou plus grand que 5 ?" with dots, then with numbers, and "Vrai ou faux ?"
on additions up to 10, for the small ones; "Pair ou impair ?", "Vrai ou faux ?" on multiplication
tables, "Multiple de 3 ?" and "Plus petit ou plus grand que ½ ?" for the big ones. A level goes
through its rules in order, lesson after lesson, again and again.

### Where it lives

| File | What it holds |
| --- | --- |
| `lesson.ts` | The rules, pure and import-free: the maths rules and their placards, how a lesson is dealt from a seed, the lesson itself (who comes out, what an answer does, the second try, the hint, the placard that comes back, the end), its summary, and the notebook the device keeps. Tests: `test/slime-lab-lesson.test.mjs`. |
| `placard.ts` | What is drawn on a placard and on a pot's sign, as marks a canvas pen follows, and how wide a placard has to be at a distance. Pure. Tests: `test/slime-lab-placard.test.mjs`. |
| `classroom.ts` | What is seen: the lantern, the two mushrooms, the placards over the marmots, the signs behind the pots. No real light. Where the lantern and the mushrooms stand is `LANTERN` and `SPROUTS` in `field.ts`, tested in `test/slime-lab-classroom.test.mjs`. |
| `school.ts` | Holds the lesson and what is seen of it for the page, says what the slab and the banner need, and is the only file to touch the browser's storage for the notebook. |

In `main.ts`, all of it behind `school`, which is `null` in the lab: a blob's flight is tested
against the lantern after the stones, and against the two mushrooms and the class's marmots where
it was tested against the night's; a hit on a young marmot is an answer rather than a point; the
gong and the stones answer nothing during a lesson; the pouch's colour; and `school` in the state
read by the tests. `writing.ts` learned to draw a placard, the two meanings side by side, the
twelve lights and the two heaps; `clearing.ts` writes what the class hands it when there is a
class; `scoreboard.ts` writes the class's lines on the banner; `marmots.ts` draws a pupil smaller,
makes it dance for a right answer and shake its head for a wrong one.

## Two pages on the same modules

Both pages load `src/slime-lab/main.ts`. The game's page says which it is with
`data-page="jeu"` on its `<html>`; `main.ts` then opens the **clearing** (`clearing.ts`), which
the lab never has. Everything the game adds is in four files, and `main.ts` only calls them:

| File | What it holds |
| --- | --- |
| `season.ts` | The rules, pure and import-free like `night.ts` and `hill.ts`: the seven nights, the best moons of each, which night the gong starts, which stones answer, what happens after the seventh, the text the device keeps and how it is read back, and what the first night adds to its first round. Tests: `test/slime-lab-season.test.mjs`. |
| `stones.ts` | The seven stones: one instanced mesh for their bodies, one mesh for their faces drawn from one canvas, one sprite for the gold light. No real light. Where they stand is `STONES` and `stoneFrame` in `field.ts`, tested in `test/slime-lab-stones.test.mjs`. |
| `writing.ts` | What is written on the slab: one canvas on one plane just in front of the slate, under the slime. |
| `clearing.ts` | Holds the three together for the page, says what the slab and the banner need at each moment of a night, and is the only file to touch the browser's storage for the season. |

`main.ts` was not taken apart. What changed in it, all of it behind `clearing`, which is `null` in
the lab:

- the storage keys take their prefix from the page (see "What the device keeps");
- a blob's flight is tested against the stones after the discs (`trace`), a stone struck may start
  its night (`strikeStone`), and the awake stones are among the places a throw is helped toward;
- the gong and a stone both go through one `advance`, which asks the clearing which night starts
  and what its first round adds;
- the night's end tells the clearing its moons before the banner is written;
- the board of measures is hidden on the game's page unless `?mesures=1`;
- the state read by the tests gains `round.waiting`, and `season` on the game's page only.

Outside `main.ts`, the lab's modules gained what the game needed and nothing moved:
`hillside.ts` takes the key it writes to (the lab's by default), `scoreboard.ts` writes the game's
words when it is handed a `welcome` (the lab hands none), `marmots.ts` makes a marmot that waits
hop, `audio.ts` has a two-note chime for a stone, and `round.ts` has one new setting.

### The marmot that waits

`RoundTuning.patient` is how many of a round's first marmots wait to be hit: 0 in `ROUND`, so
every round of the lab and of nights 2 to 7 is exactly what it was, and 1 for the first round of
the first night (`SEASON.patient`, handed over by `nightSetup` through the round's own
`RoundSetup`). While such a marmot is rising or out, `MarmotRound.waiting` is true: the round's
time does not run, so neither does the moon, and no other marmot is sent. Hit, it behaves as any
marmot. The wait takes nothing from the round and changes nothing in its chances: a test plays
the same seeded round with and without it, the first marmot hit as soon as it is out, and finds
the same marmots coming out of the same burrows after it.

`NIGHT`, `CLIMB` and `ROUND` are untouched.

## What the device keeps

The game keeps its own things, apart from the lab's trials:

| Key | What |
| --- | --- |
| `graphysx.slime-et-marmottes.season` | The season: `{"v":1,"nights":"21-----"}`. One character a night: the best moons it ever had, `0` to `3`, or `-` for a night that never reached its dawn. |
| `graphysx.slime-et-marmottes.hill` | The game's hill, in the lab's format (`hill.ts`). |
| `graphysx.slime-et-marmottes.night.<seconds>` | The best night in glows, per round length, as in the lab. |
| `graphysx.slime-et-marmottes.lesson` | The class's notebook: `{"v":1,"level":0,"finished":[4,0],"strong":1,"weak":0}`. The level (0 the small ones, 1 the big ones, `null` before it is chosen), the lessons finished at each level, which says the rule that comes next, and how many strong or weak lessons came in a row. No answer and no placard is kept. |

The lab goes on reading and writing `graphysx.slime-lab.hill` and `graphysx.slime-lab.night.<seconds>`
and nothing else. Neither page reads the other's keys: a hill lit while tuning in the lab is not
the game's, and a game started again leaves the lab's trials alone.

Reading the notebook is tolerant too (`Notebook.read`): anything that is not a notebook of this
version is a new one, and the level is asked again.

Reading the season is tolerant (`Season.read`), like the hill's: nothing stored, text that is not
JSON, or a season of another version gives a new season; a damaged one keeps every night that can
be read and ignores the rest. The page cannot fail on what it finds. A season of another version
is not converted: the step that changes the format has to write the conversion.

One season and one notebook per device: there is no choice of player.

## Tuning from the address

Nothing is offered on the page. The lab's parameters still work here, since the modules are the
same ([SLIME_LAB.md](SLIME_LAB.md), "Tuning from the address"): `manche`, `aide`, `profil`,
`colline`, and the lab's other ones. Four are the game's own:

| Parameter | Meaning |
| --- | --- |
| `partie=neuve` | Starts from nothing, for trials: everything the game keeps on this device (season, hill, records, the class's notebook) is put away, once. The setting then leaves the address, so a reload does not do it again. Nothing of the lab's is touched. Not offered on the page, on purpose. |
| `mesures=1` | Puts the bench's board of measures back (last throw, frame rate, assist), to read a headset session. |
| `niveau=petit`, `niveau=grand` | Sets the class's level as a mushroom would, and keeps it: the lantern then opens a lesson without asking. |
| `lecon=<rule>` | A trial lesson on one rule, whatever the level: `points-5`, `chiffres-5`, `addition-10`, `pair-impair`, `multiplication`, `multiple-3`, `demi`. The level is not asked and nothing is kept of it. |

Without a headset, `L` does what slime on the lantern does (the page's notice covers part of the
lantern), and during a lesson the left button throws from the green pot and the right button from
the pink one.

`colline=essai` and `colline=pleine` give the game a trial hill without touching the kept one, and
`colline=neuve` puts out the game's hill only, as in the lab.

## What is checked, and what is not

`test/slime-lab-season.test.mjs` plays the rules without a browser: the order the gong follows,
the stones that answer, the best moons kept, the season after its seventh night, the text kept and
every way it can be found damaged, the first night's setup, the marmot that waits (five minutes
without a throw, then the round), and a first night played through.
`test/slime-lab-stones.test.mjs` checks where the stones stand: a row centred under the slab, on
the ground, leaning on the slate a finger in front of it, not touching each other, each at least
as big to the eye as the far disc, each showing its face to the player whatever their height (the
end ones a tenth narrower at most), each showing whole from eyes at 1.25 m to 1.85 m and from the
desktop camera (the hill, the discs, the gong, the pots and the slingshot's ball at rest are
tried), and clear of the gong, of the place that mirrors it and of the burrows' rings of earth.

`scripts/smoke-slime-game.mjs` (check `slime-game`) runs the page in a desktop browser, with the
mouse stand-in: the short French notice with no setting offered; the arrival, with the title on
the banner and on the slab, seven stones in view and nothing kept; a click that paints the slab
over its words; slime on a sleeping stone, which sticks and starts nothing; a blob on the gong,
which starts the first night and sends discs, gong and stones down while the writing fades; the
first marmot waiting half a minute with the clock and the moon held, and a blob thrown where a
stone stood flying on; the hit that lets the round go on; the pause, with the stones kept down;
the dawn that marks the stone with the night's moons, writes the result on the slab and the season
on the device; a reload that finds the season, the hill and the record; a blob on the first stone
that plays its night again, waiting marmot included, a lesser night that leaves the stone its
best, and the gong that then opens a second night whose marmots leave by themselves; a whole
season read back; storage cut short, of another version or damaged; `?mesures=1`, `?colline=pleine`
and `?partie=neuve`; and the lab opened on the same device, with no clearing, its own hill, record,
board and settings. No request leaves the site. The lab's own journey, `slime-lab`, is unchanged.

One measure of it changed with step 4, and stays exact: what the game's page adds to a frame over
the lab's, under the same hill, was four draw calls for the clearing and is now seven, the
lantern's post, paper and light being three more.

The pictures it takes (`slime-game-*.png`) were looked at: see the pull request.

### The night class

`test/slime-lab-lesson.test.mjs` plays the rules without a browser: every rule's placards and the
pot that answers each, a lesson dealt the same way from the same seed, never two placards in one
line of sight, the second try, the hint, the placard that comes back, the one left alone, a
lesson left, its summary, the notebook and every way it can be found damaged, the level that
moves. `test/slime-lab-placard.test.mjs` checks what is drawn: each kind of placard laid out on
its board, every placard of every rule fitting, cream on night blue and never a pot's colour but
on the rim of one that was answered, a pot's sign on one line or two, and a placard big enough at
every burrow of the class. `test/slime-lab-classroom.test.mjs` checks the places: the lantern
mirrors the gong, no marmot of the class stands behind it for eyes from 1.25 m to 1.85 m, the two
mushrooms stand on free ground between the lantern and the slab, in reading order, and neither is
hidden by the pots or the slingshot.

`scripts/smoke-slime-lesson.mjs` (check `slime-lesson`) plays it in a desktop browser with the
mouse stand-in: the welcome, which is still the night's, and the lantern in view; slime on the
lantern, the question and the two mushrooms; slime on the small one, the level kept at once and a
lesson dealt from a seed, the same twelve placards every run; the field cleared, a sign behind
each pot; a placard answered right at once, which goes up on the slab and lights nothing on the
hill; a wrong colour, then a second one and the right pot pulsing, banner and slab unchanged; an
answer by slingshot in the colour of the last pot; a second try; a placard left alone for its six
seconds; slime on the lantern asking twice, forgotten by an answer; the twelfth placard, the two
heaps on the slab with no mark and no word for a mistake, the notebook kept and nothing written of
the night; a reload that finds the level and opens the next rule without asking; two slimes on the
lantern that leave a lesson and change nothing kept; the gong that then opens the first night,
lantern down; a lesson nobody plays, closed after a minute; `?niveau=grand`, `?lecon=` trial
lessons that keep nothing, every kind of placard pictured on a near marmot and on a side one;
three strong lessons that take a small one up; a notebook cut short; `?partie=neuve`; and the lab
on the same device, with no class. No request leaves the site.

The pictures it takes (`slime-lesson-*.png`) were looked at: see the pull request.

**Not checked, and only a headset can say:** whether a placard reads from the side burrows, 4.9 m
away, through the lenses (the tests only say how wide it is at that distance); whether six seconds
are enough for a child of six to count nine dots, and four for a child of nine to judge 7 × 8;
whether a bare hand dipped in a pot dyes the pouch as a mouse throw does (the smoke has no hands);
whether a child who cannot read "Quel âge as-tu ?" understands the two mushrooms; whether the
signs behind the pots, low on the bench, are seen without being looked for; whether slime meant
for the left side burrow lands on the lantern often enough to be a nuisance, even asked twice; and
what the class costs in frames.

**Not checked, and only a headset can say:** whether the title and the words on the slab read from
3.3 m through the lenses; whether a stone's three moons and its number can be told apart at that
distance; whether a stone 38 cm across can be hit with a bare hand at 3.3 m, with or without aim
assist, and whether a stray blob starts a night nobody asked for; whether a child who cannot read
understands the marmot that waits; whether the stones going down and coming back are noticed; and
what the stones and the writing cost in frames (the checks count draw calls: the clearing adds
four to the lab's, under the same hill, which says nothing of the pixels a Quest has to blend);
and whether aim assist, which bends a near miss toward an awake stone as it does toward the gong,
starts nights nobody asked for while the slab is being painted.

## Choices made while building it

None of these was decided beforehand. Each is a small change if the answer is no.

1. **The page's name**: `slime-et-marmottes.html`.
2. **The game keeps its own hill, season and records**, apart from the lab's. The lab's hill is
   not copied into the game's the first time.
3. **`partie=neuve`** puts away all the game keeps, hill and records included. `colline=neuve`
   still puts out the hill alone.
4. **Any night that reaches its dawn marks its stone**, a short one too (a night left alone for a
   minute ends with the moons it has). A stone never loses moons.
5. **After the seventh night** the gong leads to the earliest night with the fewest moons.
6. **The stones stay down for the whole night**, pauses included, and not only for the rounds: a
   stray blob during a pause cannot leave the night for another.
7. **Only awake stones answer**: the nights already played, and the next one, whose stone starts
   it as the gong does. A night further on cannot be jumped to. Awake stones get the same aim
   assist as the discs and the gong.
8. **Three moons on a stone** are drawn as a crescent, a half and a full moon, and each stone
   carries its night's number.
9. **The marmot that waits** waits as long as it takes, time stopped, and does so every time the
   first night is played, not only the first time. It hops, and the banner says what to do.
10. **A new round setting**, `patient`, rather than a rule written outside `round.ts`.
11. **The words on the slab fade for a round** and the **board of measures is hidden** on the
    game's page unless asked for.
12. **A stone that answers rings** two clear notes.
13. **The stones lean on the slab**, as the slab leans, rather than each turning to the player:
    planted in front of it, the middle one stood in the ring of earth of the burrow straight ahead.
14. **A stone's signs show through slime**, while the slab's words stay under it: the slab is a
    canvas, a stone is a display.
15. The hooks the tests use keep the lab's name, `__SLIME_LAB__`, on both pages.

### Step 4, the night class

The design had decided: the lantern on the left, the colour as the answer, two levels, maths
first, mistakes without penalty. These were not decided, and each is a small change:

1. **One lantern, not four.** The design foresees a lantern per subject. While maths is the only
   one, a single lantern of knowledge stands there and opens the maths class at once: three dark
   lanterns that open nothing would be three targets that do nothing.
2. **Leaving a lesson**: two slimes on the lantern in a row, or a minute without a throw. Two
   rather than one because a blob meant for the left side burrow passes within a couple of degrees
   of the lantern for a child's eyes (`test/slime-lab-classroom.test.mjs`).
3. **A right answer lights one of twelve small lights on the slab**, in its pot's colour, and the
   rim of its placard. Nothing on the hill and nothing kept: the sky of knowledge is step 5.
4. **The end shows the placards sorted in two heaps** and how many were put away. How readily they
   were sorted (at once, at the second throw, with the pot's help) is known to the page and shown
   nowhere.
5. **The level question** is two mushrooms with "5 6 7" and "8 9 10" over them, between the
   lantern and the slab, small one on the left.
6. **The young marmots** are the night's marmots drawn smaller. The burrow straight ahead is in
   the class: its placard stands in front of the foot of the slab, so a lesson writes only on the
   top of it.
7. **The pouch takes the last pot's colour only during a lesson**, the green pot's until a pot was
   touched. The night keeps its turn of five colours.
8. **The end of a lesson stays on the slab** until the lantern or the gong is struck, or the page
   is loaded again.
9. **Going up a level is told, coming down is not.**
10. **The address**: `niveau` and `lecon`, and the `L` key and the two mouse buttons without a
    headset.
11. **Which rule a lesson teaches**: a level goes through its rules in order, one a finished
    lesson, and starts again.
12. **How the level moves**: three finished lessons in a row with at most one placard needing a
    second throw take a small one up; two in a row with fewer than half right at once bring a big
    one down.
13. **Always twelve placards.** One that needed the pot's help comes back once, two placards
    later, in place of the last one not yet shown. One left alone comes back two placards later,
    and nothing is counted.
14. **Two marmots at once** from the seventh placard for the small ones, the fifth for the big
    ones, never one behind the other in the player's eyes.
15. **A wrong colour starts the wait again**; slime of a colour that is neither pot's counts as
    nothing.
16. **The content**: dots 1 to 4 and 6 to 9; numbers 0 to 4 and 6 to 10; sums of two numbers up to
    10, wrong by 1 or 2; tables of 2 to 9, wrong by a neighbour in the table, by 1, or by 10 from
    20 up; multiples of 3 up to 60; fractions under 1 with 3, 4, 5, 6, 8 or 10 below the bar.
17. **What the pots mean**: green is smaller, true, even, yes; pink is bigger, false, odd, no.
18. **A placard** is cream on night blue, never a pot's colour until it is answered; 64 cm wide at
    a near burrow, 95 cm at a side one.
19. **No Doyenne in class**: no golden marmot during a lesson.
