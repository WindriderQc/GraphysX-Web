# Nestor VR — the station (`station.html`)

The AgentX homelab, live, in WebXR on the Meta Quest with bare hands. This file describes the
station **as it is on 2026-12-24** (production `673310f`, PR #333; Core `5b1eaa83`). History is in `progress.md`
(search "Nestor VR") and in each PR; the execution record with every headset test lives in the
Claude Doc « Nestor VR — dossier d'exécution ».

## Where it runs

| Address | What it is |
|---|---|
| https://graphysx.specialblend.ca/station.html | Production (a push to `main` deploys). Any spelling of the address (`/station`, `/Station.html`, trailing slash) leads here (#331). No Core data: halos grey, no satellites, unless `?demo=1`. |
| https://192.168.2.99/station | Core relays the same bundle and redirects to `?live=core`: live data from Core's routes on the same origin. |
| `npx vite preview --port 4173` then `/station.html` | Local build, for smokes and captures. |

Page parameters: `?view=station` (start at the fleet), `?intro=0` (no entry flight), `?demo=1`
(fixed demo orbits, GPUs and the 23 Dec host inventory, labelled « Démo »), `?live=core` (poll
Core every 10 s), `?at=<ISO>` (frozen scene time for the sky), `?iss=0` (no ISS fetch).

## Ownership

- **GraphysX-Web (Claude):** everything under `src/station/`, `station.html`,
  `scripts/smoke-station.mjs`, `test/station.test.mjs`, `public/assets/station/`.
- **AgentX / Core:** the routes below, the relay of `station.html` and of its assets
  (static allow-list in `core/surfaces/diskx/station.js`), the jobs and their schedules.
- Another Claude session also works on the station; check open PRs and `git log` before editing.

## Core contracts consumed (polled every 10 s with `?live=core`)

| Route | Contract | Feeds |
|---|---|---|
| `/api/nerve-center/ecosystem/live` | `agentx.ecosystem-live/v2` (41 nodes) | Halos of stations, pods and network kit |
| `/api/nerve-center/inference/gpu-status` | GPU telemetry | Reactors (speed = load, colour = heat, thermometer = VRAM) |
| `/api/nerve-center/orbits/live` | `agentx.orbit-live/v1` | Satellites (one per job) on the fleet clock |
| `/api/nerve-center/inventory/live` | `agentx.host-inventory/v1` (served, checked 1 Jan 2027) | District pods, one per stack. Spec: [station-host-inventory.md](station-host-inventory.md) |
| `/api/station/clouds/meta`, `/api/station/clouds` | dated cloud map | Earth's clouds (fixed 4K map otherwise) |
| `/api/data-toolbox/live-data/satellites/latest` | ISS TLE | The real ISS on its real orbit |
| `/owner/work/data/dock` | work-cockpit `dock` block (AgentX V3D-A1, AgentX #1983, served since 24 Dec) | The dock and the table's ribbon; `{ state: "unavailable" }` is silence |

Every reading is refused whole when it does not fit its contract; nothing absent is shown healthy.

## The arrival (`station-entry.ts`)

Out of black, from the left of the seat: the Moon near the middle, the fleet beside it on the right, and the
Earth behind, up on the left, the Sun coming out from behind it. The three stand clear of each other (tested).
After 5 s the eye goes round to the seat in 9 s; the satellites, then the table, light up as it sits down. The
view turns about 30 degrees in all, slowly, with the edges darkened. (Until 1 Jan 2027 it started beyond the
Earth, where the Moon and the fleet were two specks.)
It plays when the page opens and again on entering the headset. Any gesture after the
first second, or a jump, cuts it short. No flight with `?intro=0`, `?motion=reduced` or the system's
reduced motion.

## Jumps

- **Long or turning** (over `BLINK.metres` 8 m, or `BLINK.radians` 0.6): the view closes to black in 0.25 s, turns in
  the dark, opens a little further out than its place and comes in straight, 1.75 s in all. Nothing ever turns
  while it is seen (tested for every jump, both ways). 1 Jan 2027: the dive to home crossed 75 m and turned the
  view upright at once, and made the owner unwell after three times.
- **Short** (from one machine to the next, up close): two eased seconds, the edges darkened, as before.

## The scene

- **Sky** (`sky.ts`, `celestial.ts`, `sun-position.ts`): 63 real named stars, constellations,
  planets (Mercury included, #332), the NASA SVS 2020 Milky Way (4K) turned with the stars and centred on the eye.
- **Earth** (`earth.ts`): NASA Blue Marble December 8K day, Black Marble 2016 4K night lights
  (recovered SBQC maps as fallback), clouds, home marker, real sun; 100 m from the seat (#333). **Moon** 4K NASA (`moon-4k.jpg`).
  **ISS** (`iss.ts`): orbit, ground track with 10-minute marks when selected. Its card gives the
  altitude, the speed, the distance from home, the next pass over home and the next one visible to
  the naked eye. `iss-passes.ts` ports the rules of AgentX's `iss_passes`, searched over 72 h in
  slices of 1 ms per frame.
- **Earth and Moon at true proportion** (`earth-moon.ts`, `moon-position.ts`): « Terre », pressed again
  at the Earth, steps back far enough to see both; zooming out past the Earth's limit leads there
  too. Everywhere else the Moon is drawn closer. There is only ever one Moon: the change happens during the
  jump to or from that view (the near one out, then the true one in), never by backing off.
- **One station, three modules** (`station-model.ts`, 1 January 2027; three separate stations before): UGBrutal
  (standing ring, observer's left), UGFrank (cube, centre) and UGAlien (diamond, right) side by side on one
  spine (`FLEET_LAYOUT`, `MODULE_SCALE`), one pair of solar wings at its ends, the three shapes centred on one
  level (`CROWN_LEVEL`). Each module keeps its name, colour and shape: which machine runs a job must stay
  plain. One reactor per GPU, in a nacelle that comes out of the hull: propeller = load, coil = heat; its VRAM
  is a thermometer beside it, 0 to 100 % within the hull's front quarter (pink above 90 %). Names and GPU models
  are plates wrapped on the hull; the wings turn about their arm only. The station faces open sky
  (`clearFacing` in `station-nav.ts`, up to 58 degrees off the seat, leaning 5 degrees at most): the Earth and
  the Moon stay to the sides. « Station » arrives 0.7 span away and about 13 degrees above level, aiming 70 cm
  above the centre.
- **Network = the fleet's wiring** (PR #323, `station-links.ts`), inside the great clock, under the stations: dish
  (Internet) → Fizz router → Pi-hole → Deco borne 1, whose switch cables UGBrutal's foot, the
  PS5 and the Sony TV; borne 1 ↔ borne 2 (mesh, dots); borne 2's switch cables UGFrank,
  UGAlien, OctoPi and UGSmall. Wi-Fi swells as rings from each borne; the Wi-Fi Pis stand in a row
  from borne 2, along its rings (#332); spares are wireframes by the dish. Thin curves of light: Internet gold and thicker, cable blue, Wi-Fi green dots; the
  smoke measures that every end touches its box (`state().station.links`). Topology given by Yanik on 22 Dec.
- **Districts**: near a machine, its pods open in a column on each side of it, before its neighbour; one machine at
  a time. The map's services, or Core's inventory stacks when served (VMs as tetrahedra; devX is a pod of
  UGBrutal). Fiche per pod.
- **Fleet clock** (`satellites.ts`, `station-data.ts`): every job is a satellite on one ring per
  cadence band (only used rings drawn, pale steel; each satellite sits exactly on its ring, #332),
  moving forward only toward its next run; a run lights it (glow) and flashes; « En attente de confirmation » while Core has not yet
  listed a due run; a pale dashed ring = passes skipped since the last run; real local time and
  date over the noon hand.

## Nestor's voice (step 2, 1 January 2027)

`nestor-voice.ts`, only with `?live=core`: the voice belongs to AgentX. At the first press, and not before, the
station opens Nestor's own personal page (`/dad?view=station`) in a hidden frame of Core's origin and drives it
through `AgentXStationVoice` (`read()`, `start()`, `pause()`; AgentX `docs/ECOSYSTEM_LIVE.md`). There is no second
voice loop here, and no sound passes through this code.

- « Parler à Nestor » on the page, before the headset: the browser asks for the microphone where its question can be
  read. In the headset, « Nestor » stands alone under the panel's two rows.
- He stands a little left of straight ahead: a ball, its colour and its movement, and a few words (« Je t'écoute »,
  « Je réfléchis… », « Nestor parle »). Closed, he leaves the view after four seconds.
- The microphone closes when the visit ends or the headset comes off, and does not open again by itself. The
  headset's own menu, over the scene, leaves it open.
- Needs a Core that lets the station frame that page; with an older one, « Nestor ne répond pas ».
- Checked by AgentX `core/tests/browser/stationNestorJourney.cjs`: the real page and loop in an emulated headset,
  with made-up answers.

### What he shows, and what he asks (2 January 2027)

`nestor-board.ts` and `finger-hold.ts`, in the headset only. Both are read from his page through the same bridge.

- His newest picture stands over him. Pinch it to close it; the next one opens again. Words stand for a drawing
  under way, or for a picture that cannot come.
- A command that waits for a yes comes 45 cm in front of the eyes: why, where, and the **whole** command. Nothing is
  cut: it takes as many pages as it needs, and signs that draw nothing or reorder text are written out.
- « Refuser » or « Autoriser une fois »: the index finger stays two seconds on the button while it fills.
  « Autoriser » opens once the last page was read. « Toujours autoriser » is on Nestor's page only.
- **Every doubt is a no.** A hand lost for one frame, a finger let go early or slid off, a frame longer than 0.2 s, a
  board that comes under a finger: the count ends, and the finger must leave before it can press. The pinch that
  survives a lost hand has no part here.
- The answer presses the button of the card on his page: AgentX keeps the request, its deadline and its token. A
  request that expired, or was settled elsewhere, says so and sends nothing.
- Speaking stops his turn, which withdraws the request: answer before talking.
- Not yet: pages, lists and videos he shows.

### Going somewhere by voice, and CloudX (2 January 2027)

- **A whole order moves the view at once** (`spoken-places.ts`): « montre-moi UGAlien », « va à la maison », « retour »,
  « redresse ». AgentX hands the words to the station before any model turn. Every place is reachable from anywhere, a
  machine included; the plate shows where the eye went. Anything longer (« montre-moi une photo de castor ») goes to Nestor.
- **His own tool does the same** from freer words (`control_presentation`, `go`): the station resolves the name he gives.
  With AgentX's own engine he also knows where the visitor is; Hermes receives only what was said.
- **« Vers Hermes »**, under the panel and on the page: there only while the conversation uses another engine and Hermes
  is offered. CloudX answers a direct call only there. It starts a new conversation, and the browser keeps the choice.
- Needs the AgentX bridge with `steer`; with an older one, orders go to Nestor and the button stays away.

## The bridge and the table (vues 3D, lots V3D-C1 to C5)

Design and lots: agentx-home `backlog/architecture/2026-12-21-vues-3d/`. Files: `dock-data.ts`
(contract, live state, sentence, ribbon, cards), `dock-demo.ts`, `dock-model.ts`, `dock-twin.ts`
(DOM twin and keys), `station-table.ts`; tests in `test/dock.test.mjs`.

- **The bridge** (« Le pont »; the dock in the code and until 1 January 2027, moored beyond UGAlien) leaves from
  the middle of the great clock and goes 11 m behind the station, in the metals of the Nocturnal Forge
  (`FORGE_PALETTE`). One goes into it: the eye lands at its entrance through black, since the machines stand in
  the way. A board at each place says what it is and how to read it, in order: 1. « À toi », **the sas**, the
  only place where containers stand alone, holding exactly the tasks whose Core `nextAction` has `attention` and
  `actor: "human"` (review: amber, magnifier; blocked: red, hatched, hand); 2. the workshop, one arm per
  executor slot; 3. the queue, one pile by epic (count written, one box a task up to five, then a log height, one
  instanced mesh each); 4. heavy work on rails, "×N" per convoy with its state in plain words, one berth each
  (`tankerBerth`), amber and first when the operator must act, what runs before it; 5. « De côté »; 6. past the
  last arch, the deliveries as stars. Silent source: all grey, "Données de 14 h 05". No bare line. From the front
  of the station, and beyond 8 m, only its sign reads ("4 t'attendent").
- **The table** stands at the seat, its edge 50 cm away and its maquettes 66, its arc wrapping the seat: the dock, the station and the house as maquettes (the
  house grey until it is read, and it says so), the city announced « à venir », the ribbon of action along its front edge (the sas's first
  seven, verb, object, age). In the headset it turns once to the head's heading, 0.6 s after
  sitting down or coming back, then stays put. Pinch a maquette to lift it, pull it toward you to dive; on a screen `1`–`4`
  lift, `Entrée` dives. On a screen the table is the default view and the ribbon is an HTML list.
  It goes out with the distance from the seat, between 0.5 and 1.5 m (`setShare`), and answers until it is mostly
  gone: a small move of a hand no longer makes it vanish.
- **On a screen** the DOM twin (top right) lists every object as a button: `Tab`, `Entrée` (the
  fiche as text, « Ouvrir dans Core »), `Échap`, arrows, `+`/`−`, `R` (ribbon), `?`. The summary
  sentence is a polite live region, at most once a minute. `?motion=reduced` or the system
  preference stops pulses and rotations.
- API: `setDockState()`, `focusDock()`, `openDockItem(id)`, `focusDockItem(id)`, `focusRibbon()`,
  `setReducedMotion()`, `dockTargets()`, `pinch(origin, direction)`, `liftModel()`,
  `diveModel()`, `tableTargets()`; `state().dock` and `state().table`.
- Never from the headset: merge, deploy, protected changes. The fiche shows Core's path only.

## The house on the Earth (lot V3D-F1)

`house-data.ts` (reading and words, pure), `house-model.ts` (the doll's house), `house-demo.ts` (made up, `?demo=1`).

- It floats over home's light, roof off, its north to the north, and opens as the eye comes within 16 m. Without data
  nothing changes: home stays a light and the table's house is grey: « lecture en cours », then « Core non lu » if Core does not give it.
- The data is Core's `GET /owner/work/data/house` (AgentX `work-cockpit/house.js`), read every ten seconds on the same
  origin as `/station`. A source Core could not read is null and said « non lu », never shown as empty.
- Core's judgement wins over the date: an old or passed one is « à revoir » (unlit), not late. A whole-day event has no
  arc, the day's card says it. The door, the mailbox and the ring move out to fit the plan's size.
- Lanterns at the door are the accepted personal actions, numbered, the most pressing first, in three colours
  (`LANTERN_LOOK`): late (red, falters, « ! »), within a day (amber), the rest (grey; « ? » to look at again). One sign
  at the door counts them (`doorWords`). The mailbox is one number. The ring is home's day: midnight to the north,
  events as arcs, the needle is now. Devices: lit, dark, or a grey ring when silent for a day.
- A sensor that reads what no house can (`sensorSuspect`: 179 °C, 46 hPa) is amber with « ? » and its card says
  « Capteur à vérifier », never shown as a measure.
- « Maison » lands upright on home's ground, from the south (`stance` in `station-nav.ts`): the globe leans home by
  another angle at every hour. Any other jump levels the view again.
- Privacy: numbers and counts at a glance; a title only on the lantern a hand (or the mouse) points at, and on the
  card of what was opened; never in the page's list nor its sentence. The owner's real plan and data never enter this public repository.

## Interaction (hands; controllers and keyboard also work)

| Gesture | Effect |
|---|---|
| Pinch without moving, on an object | Its fiche (card facing the eye) as the pinch lands; for a machine or the dock, the view goes up to it once the hand lets go, in front of its name. « Retour » and « Station » both leave it |
| One hand (either), always | Moves the observer: ahead, back, up, down, aside; never turns the view. One direction at a time (`followRail`), finer than both hands (`stepGain`): with nothing chosen 10 cm of hand make 13 cm up or aside and 45 cm ahead; something chosen sets the pace by how far it is (26 % of the distance aside, 90 % ahead, per metre of hand). Chosen = the subject of the last jump, or the thing last picked |
| Two hands, pull both in or push both out | Flies ahead or back, where the eyes look, past things |
| Two hands, both up, down or sideways | Moves the observer: the hands hold the universe and pull themselves along it |
| Two hands, turned like a wheel lying flat | Turns around what the eyes are on |
| Two hands, like a steering wheel (one up, the other down) | Leans the view about what the eyes are on, one for one with the hands (`WHEEL_GAIN`). The eye does not move, the edges darken meanwhile. Let go within 8 degrees of upright, it straightens |
| Two hands, like a motorcycle's grips (both wrists rolled) | Goes over what the eyes are on, or under it, over the poles and on; rolled back toward you = seen from above (`GRIPS_GAIN`). Only when the arms themselves stay still: read at the wrists |
| « Redresser », under the panel | There only while the view leans: head up again, without leaving the place. The jumps also level |
| Two hands, spread or close | Comes closer to what the eyes are on, or backs off |
| Push past the limit of the ISS or home | Steps back to the whole Earth |
| Grab an object and pull | Brings it closer (reframes on it); 20 cm of pull bring it about twice closer |
| Fingers on a maquette of the table | Takes that one, whatever the hand's ray points at behind it (`atFingers`): a pinch lifts it, 8 cm toward you goes there |
| Palm toward the eyes, still, 0.25 s | Meta system gesture (not a pinch) |

What is chosen wears four thin corners (`updateChosenSign`), bright for 2.5 s, then faint.

A pinch lasts until the fingertips have been 2 cm further apart than at their closest for a quarter of a second, or the hand
has been lost for 0.6 s; meanwhile the view stands still. A light between the fingers shows while the station holds it.

Both hands control the observer's own position, not an object (24 Dec). The pace is set as
the hands grab, by how far what is looked at is (20 cm pulled in cover 44 % of the way), and holds until they let go. The same rule holds round everything, the
ISS and home included; only the Earth and Moon pair at its true distance keeps being the subject. A chosen thing's card comes along with the observer,
as large however far one backs off (`satellite-screen.ts`), with its line to the thing. The chosen ISS's ground track goes on, faint, up to its
next pass over home (`iss.ts`, `setHomePass`): bright from 45 minutes before, white during the pass, with its time
and a line to home where it is highest.

With both hands the centre is what the eyes are on as each part of the gesture starts, until the hands let go
(`turnAboutGaze`): a part of the fleet (its small things too within 5 m), the ISS, the globe or the Moon the gaze falls on, the fleet at large,
else a point straight ahead as far away as the fleet. Choosing it moves neither the eye nor its heading.

A slow hand (under 5 cm a second) moves the view a little under half as much as a frank one (30 cm a second
and up), for every gesture above (`handPrecision`).

A pinch ends when the fingertips have really parted (`PinchHold` in `src/xr/vr-input.ts`: 1.5 cm more
than at their closest, for 0.1 s), not when the headset first says so, and it survives 0.4 s without
tracking. The option is the station's only: the throwing games keep the headset's own release. In
every VR page, the translucent hand stays whole while one or two joints are lost for up to 0.6 s.

A hand moves nothing once it lets go, nor while the headset has lost it; it takes over again from where it
comes back (`resumeHold`). A short stroke on empty space (over 2 cm) and any part of a two-hand gesture are never
a tap: they neither close the card nor let go of what is chosen. A hand that holds the universe presses no
button of the panel. A flight into the Earth or the Moon stops at the surface (`keepClear`).

A jump brings its subject where the chair faces, not where the headset started (`chairHeading`: the head's
heading over the last seconds, glances at the panel left out); the panel comes along when the chair has turned
over 28 degrees. The headset's own recentring turns the table and the panel again.

Open cards are told again every second from the latest reading, and turn grey when Core goes silent. The poll
runs one round at a time, eight seconds at most a request; an inventory that stops coming keeps its pods and greys
after two minutes.

Wrist panel (right hand reach, `PANEL_AT (0.574, -0.07, -0.091)`, above the table and 81 degrees to its right): ← Retour · Station · Terre ·
Maison · Aide. « Terre » shows home's side; « Maison » goes home from anywhere. « Aide » is one sheet
(`help-sheet.ts`): on the left what the place the eye is in shows (table, station, house, sky), each line led by
a drawing of the thing as it stands in the scene, and it follows the eye; on the right what the hands do, drawn.
Under them, the row of places (`places.ts`): what is above (« ↑ »), where the eye is (blue), and what is inside.
« Retour » walks back through the last views; this row goes up and down: Terre–Lune holds Terre (Maison, ISS) and
Station (the three machines, the dock). `?panel=1` shows the panel on a screen, before the camera, to check it. Fingertip poke; as the finger nears, the button swells and tints inside a lit frame and a ring under
the fingertip tightens, green on press (#330). Cards open near the eye once the view has moved;
what is already selected no longer lights when pointed at (#332), nor does the Earth while the ISS or home is chosen (`earthQuiet`). The seat on the Moon is the starting view; « Retour » walks back to it.

API for tests and desktop: `window.graphysxStation` (`state()`, `dive()`, `surface()`, `back()`,
`orbit()`, `zoom()`, `move(right, up, forward)`, `dragHand(hand, from, to)` (a made-up pinching hand), `openModule(id)`, `openSatellite(id)`, `help()`,
`setOrbitState()`, `setHostInventory()`, …).

## Verification

- `npx tsc --noEmit` · `npx eslint src/station` · `node --test test/station.test.mjs test/dock.test.mjs test/house.test.mjs`.
- `npm run build`, `npx vite preview --port 4173`, then
  `node scripts/with-verify-lock.mjs -- node scripts/smoke-station.mjs` (screenshots in
  `output/smoke/`; look at them). Never weaken an assertion; change one only for a deliberate
  design change and say so in the PR.
- GitHub runs typecheck/build/Node checks only. The headset is the acceptance.

## Open on the Core side

1. Core lists a run about 1 min after moving `nextRunAt` (the satellite shows « en attente »).
2. devX's host collector reported offline while the machine answers; Activité Codex silent since 8 Dec.
3. Traffic data between machines (for shuttles) and timers (for an AgentX timer) do not exist yet.

The relay of the Milky Way and of the 8K/4K Earth maps is served since 24 Dec (AgentX #1984).

## The microphone trial (removed)

The owner ran it in the headset on 1 January 2027: the sound works. Its code went on 2 January. Its four measures were
not kept.

## Open after the 2 Jan 2027 headset session

- « I see nothing to talk to Nestor, and AgentX's data look disconnected »: most likely the public address, which has
  neither and did not say so. It now says it, and links to the station Core serves. To confirm with the owner.
- « The new axis of rotation is the wrong one; we must think rotation in the three axes »: the wheel and the grips above.
  To confirm in the headset, comfort first.
- Asked for: the images and the approvals of Nestor's page, in the headset.

## Open after the 1 Jan 2027 headset session

Received: both hands, one hand round what is chosen, the house's plan and its mailbox.

- To confirm in the headset: long jumps through black, one hand's small steps, the corners round what is chosen, the
  table's distance and its fading, the arrival, the lanterns, the hours and the legends.
- « The first time, zooming first, the rotation doesn't work »: not reproduced (the smoke zooms, then turns, in one
  grab from the seat). To watch: one of the two hands not seen pinching would give just that.
- To confirm in the headset: the one station with three modules, and the walk into the bridge.

## Open after the 24 Dec headset feedback

- To confirm in the headset: the VRAM thermometers, the hand that stays whole.
- To confirm in the headset: the fleet in depth, the remodelled stations, the links of light.
- To confirm in the headset: the ISS card (legible lines), the Earth-Moon view and its button.
- To confirm in the headset: the table's heading and the pinches on its ribbon.
- Dock: « Envoyer à mon écran » does not exist; the
  headset reception (V3D-D1) is still to be done, 90 frames per second included.
- To confirm: going from one pod to the next (#332), 8K Earth memory on the Quest.

`src/station/star-field.ts`: its fake star field is no longer drawn since PR #292 (the real sky
replaced it); only its `seededRandom` is still used, by `celestial.ts`.
