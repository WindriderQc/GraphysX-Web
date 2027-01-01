# Slime et Marmottes: the game's page

The game the [slime lab](SLIME_LAB.md) was built for now has a page of its own:
**`/slime-et-marmottes.html`**, published beside the lab on the same address. It plays step 3 of
the plan in [SLIME_GAME_DESIGN.md](SLIME_GAME_DESIGN.md), "L'accueil sans menu": the player
arrives already playing with slime, and everything that can be chosen is a thing slime is thrown
at. The lab stays what it was, the bench where the slime, the gestures and the night's numbers
are tuned, with every setting on its page.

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

The place on the left that mirrors the gong and the ridge are left empty on purpose: the lantern
of Learning and the three lanterns of the seasons go there in later steps.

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

The lab goes on reading and writing `graphysx.slime-lab.hill` and `graphysx.slime-lab.night.<seconds>`
and nothing else. Neither page reads the other's keys: a hill lit while tuning in the lab is not
the game's, and a game started again leaves the lab's trials alone.

Reading the season is tolerant (`Season.read`), like the hill's: nothing stored, text that is not
JSON, or a season of another version gives a new season; a damaged one keeps every night that can
be read and ignores the rest. The page cannot fail on what it finds. A season of another version
is not converted: the step that changes the format has to write the conversion.

One season per device: there is no choice of player.

## Tuning from the address

Nothing is offered on the page. The lab's parameters still work here, since the modules are the
same ([SLIME_LAB.md](SLIME_LAB.md), "Tuning from the address"): `manche`, `aide`, `profil`,
`colline`, and the lab's other ones. Two are the game's own:

| Parameter | Meaning |
| --- | --- |
| `partie=neuve` | Starts from nothing, for trials: everything the game keeps on this device (season, hill, records) is put away, once. The setting then leaves the address, so a reload does not do it again. Nothing of the lab's is touched. Not offered on the page, on purpose. |
| `mesures=1` | Puts the bench's board of measures back (last throw, frame rate, assist), to read a headset session. |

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

The pictures it takes (`slime-game-*.png`) were looked at: see the pull request.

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
