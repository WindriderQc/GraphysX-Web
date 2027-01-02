import { Vector3 } from "three";
import { sampleForceFieldAcceleration } from "./agent-world-force-field";
import type { AgentWorldEntityState as Body, AgentWorldVector3 as Point } from "./agent-world-runtime";
import type { PlatformHost } from "./platform-host";
import { buildShot, courses, probeId, routes, stepSeconds, shotLimit } from "./orbital-shot-scene";

type Phase = "aim" | "flying" | "paused" | "won" | "miss" | "impact" | "expired";
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const fmt = (t: number) => t.toFixed(2).replace(".", ",") + " s";
const hits = (p: Point, r: number, worlds: Body[]) =>
  worlds.some(
    (b) =>
      Math.hypot(p[0] - b.position[0], p[1] - b.position[1], p[2] - b.position[2]) <=
      r + b.geometry.radius * b.scale[0],
  );
const outside = (p: Point) => Math.abs(p[0]) > 19 || Math.abs(p[2]) > 11;

// Preview only. An actual flight is integrated by the world, never from this line.
function forecast(start: Body, wells: Body[], worlds: Body[], angle: number, power: number, horizon: number) {
  const p = new Vector3(...start.position),
    r = (angle * Math.PI) / 180;
  const v = new Vector3(Math.cos(r), 0, -Math.sin(r)).multiplyScalar(
    (start.steering!.kickImpulse * power) / 100 / start.physics!.mass,
  );
  const a = new Vector3(),
    local = new Vector3(),
    points: Point[] = [p.toArray()];
  for (let i = 0; i < horizon; i++) {
    for (const w of wells) {
      const f = w.forceField!;
      if (
        !f.affectsBodies ||
        f.kind !== "attractor" ||
        (f.affectsTags.length && !f.affectsTags.some((tag) => start.tags.includes(tag)))
      )
        continue;
      local.fromArray(w.position).subVectors(p, local);
      sampleForceFieldAcceleration(f, local, v, i * stepSeconds, a);
      v.addScaledVector(a, stepSeconds);
    }
    p.addScaledVector(v, stepSeconds);
    const point = p.toArray();
    if (outside(point) || hits(point, start.geometry.radius, worlds)) break;
    points.push(point);
  }
  return points;
}

export function mountOrbitalShot(
  root: HTMLElement,
  host: PlatformHost,
  home: () => void,
  studio: () => void,
  replay?: { route: string; reload: () => ReturnType<PlatformHost["api"]["create"]> },
) {
  const { api } = host,
    orbit = host.orbitEnabled,
    oldTitle = document.title;
  const panel = document.createElement("main");
  panel.className = "gx-orbital";
  panel.innerHTML = `
 <div class="os-sky" aria-label="Viser dans le ciel"><svg aria-hidden="true"><polyline class="os-last"/><polyline class="os-path"/><polyline class="os-flight"/></svg><div class="os-marks"></div></div>
 <header><button data-os-home>← Accueil</button><strong>FRONDE <i>✦</i> VOIE LACTÉE</strong><button data-os-studio>Studio ↗</button></header>
 <section class="os-mission">
 <nav aria-label="Missions">${routes.map((id, i) => `<button data-mission="${id}" aria-label="${courses[id].name}">${i + 1}</button>`).join("")}</nav>
 <h1></h1><p></p></section>
 <section class="os-console">
 <div class="os-info"><span data-os-status role="status"></span><span data-os-record></span></div>
 <div class="os-controls">
 <label>Angle <output></output><input aria-label="Angle" type="range" min="-40" max="40" step="1" value="0"></label>
 <label>Puissance <output></output><input aria-label="Puissance" type="range" min="35" max="100" step="5" value="65"></label>
 <button data-os-fire></button><button data-os-reset aria-label="Reprendre le tir" title="Reprendre le tir (R)">↺</button>
 </div>
 <details><summary>Commandes et origine</summary><p>Vise dans le ciel ou règle les curseurs. ↑ ↓ pour l’angle, ← → pour la puissance. Espace lance ou suspend le tir. R pour réessayer. La trace grise garde ton dernier essai.</p><p>Les cartes et les proportions viennent de Voie Lactée. Les trajectoires, les balises et les champs de gravité sont des créations Web.</p></details>
 </section>`;
  root.append(panel);
  const el = <T extends Element = HTMLElement>(q: string) => panel.querySelector<T>(q)!;
  const angle = el<HTMLInputElement>('[aria-label="Angle"]'),
    power = el<HTMLInputElement>('[aria-label="Puissance"]');
  const sky = el(".os-sky"),
    fire = el("[data-os-fire]");
  let route =
    replay?.route ?? routes.find((id) => id === new URLSearchParams(location.search).get("mission")) ?? routes[0];
  let phase: Phase = "aim",
    loading = false,
    foreign = false,
    ticks = 0,
    remainder = 0;
  let trace: Point[] = [],
    previous: Point[] = [],
    preview: Point[] = [];
  let worlds: Body[] = [],
    wells: Body[] = [],
    gates: Body[] = [],
    start: Body;
  const records = new Map<string, number>();
  const shot = () => api.query({ ids: [probeId] })[0];
  const key = (id: string) => "graphysx.fronde.v1." + id;
  if (!replay)
    for (const id of routes) {
      try {
        const n = Number(localStorage.getItem(key(id)));
        if (n > 0 && n <= shotLimit) records.set(id, n);
      } catch {
        /* Use session results. */
      }
    }
  const project = (p: Point) => {
    const v = new Vector3(...p).project(host.camera);
    return [((v.x + 1) * sky.clientWidth) / 2, ((1 - v.y) * sky.clientHeight) / 2];
  };
  function line(selector: string, points: Point[]) {
    el<SVGPolylineElement>(selector).setAttribute("points", points.map((p) => project(p).join(",")).join(" "));
  }
  function paint() {
    if (foreign) return;
    const run = api.rules.status()!,
      won = phase === "won";
    const done = won || phase === "miss" || phase === "impact" || phase === "expired";
    const status = {
      aim: "Visée",
      paused: "Pause",
      flying: "En vol",
      miss: "Hors zone",
      expired: "Temps écoulé",
      impact: "Collision",
      won: "Mission réussie !",
    }[phase];
    el("[data-os-status]").textContent = status + (phase === "aim" ? "" : " · " + fmt(run.elapsedSeconds));
    el("[data-os-record]").textContent = [
      run.checkpointCount ? run.checkpointIndex + "/" + run.checkpointCount : "",
      records.has(route) ? "Record " + fmt(records.get(route)!) : "",
    ]
      .filter(Boolean)
      .join(" · ");
    fire.textContent =
      won && !replay && route !== routes.at(-1)
        ? "Suivante →"
        : done
          ? "Réessayer"
          : phase === "aim"
            ? "Lancer ↗"
            : phase === "paused"
              ? "Reprendre"
              : "Pause";
    angle.disabled = power.disabled = phase !== "aim";
    for (const b of panel.querySelectorAll<HTMLElement>("[data-mission]")) {
      b.setAttribute("aria-pressed", String(route === b.dataset.mission));
      b.classList.toggle("cleared", records.has(b.dataset.mission!));
    }
    line(".os-path", phase === "aim" ? preview : []);
    line(".os-last", previous);
    line(".os-flight", trace);
    [...panel.querySelectorAll<HTMLElement>(".os-pin")].forEach((pin, i) => {
      const [x, y] = project(gates[i].position);
      pin.style.left = x + "px";
      pin.style.top = y + "px";
      const end = i === gates.length - 1;
      pin.textContent = end ? "Portail" : i < run.checkpointIndex ? "✓" : String(i + 1);
      pin.classList.toggle("active", i === run.checkpointIndex);
    });
  }
  function frame() {
    if (foreign) return;
    const aspect = host.camera.aspect;
    const distance =
      Math.max(innerHeight < 560 ? 15 : 16, 20 / aspect) / Math.tan((host.camera.fov * Math.PI) / 360);
    host.frameView([0, distance, 0.01], [0, 0, 0], 0);
    host.camera.updateMatrixWorld();
    paint();
  }
  function aim() {
    if (phase !== "aim" || foreign) return;
    angle.previousElementSibling!.textContent = angle.value + "°";
    power.previousElementSibling!.textContent = power.value + " %";
    preview = forecast(start, wells, worlds, +angle.value, +power.value, routes.indexOf(route) < 2 ? 250 : 93);
    paint();
  }
  function prepare(id: string, retry = false) {
    if (foreign) return;
    route = id;
    loading = true;
    try {
      const result = replay ? replay.reload() : api.create(buildShot(route));
      if (!result.ok) throw Error(result.error);
    } finally {
      loading = false;
    }
    api.pause(true);
    host.setOrbitEnabled(false);
    host.applyEnvironment();
    phase = "aim";
    remainder = ticks = 0;
    if (!retry) {
      angle.value = "0";
      power.value = "65";
      previous = [];
    } else if (trace.length > 1) previous = trace;
    trace = [];
    start = shot();
    worlds = api.query({ tag: "orbital-body" });
    wells = api.query({ type: "force-field" });
    const rules = api.rules.get()!;
    gates = [...(rules.checkpoints ?? []), rules.finish!].map((g) => api.query({ ids: [g.triggerId] })[0]);
    el(".os-marks").innerHTML = gates.map(() => '<span class="os-pin"></span>').join("");
    el("h1").textContent = courses[route].name;
    el(".os-mission p").textContent = courses[route].hint;
    if (!replay) {
      const url = new URL(location.href);
      url.searchParams.set("mission", id);
      history.replaceState(null, "", url.pathname + url.search);
    }
    frame();
    aim();
  }
  function action() {
    if (foreign) return;
    if (phase === "aim") {
      const result = api.steer(probeId, {
        headingDegrees: 90 - Number(angle.value),
        kick: Number(power.value) / 100,
      });
      if (!result.ok) throw Error(result.error);
      trace = [start.position];
      phase = "flying";
    } else if (phase === "flying") phase = "paused";
    else if (phase === "paused") phase = "flying";
    else if (phase === "won" && !replay && route !== routes.at(-1)) {
      prepare(routes[routes.indexOf(route) + 1]);
      return;
    } else {
      prepare(route, true);
      return;
    }
    el<HTMLDetailsElement>("details").open = false;
    paint();
  }
  // Keep the host clock paused. Both manual and live flight sample gravity,
  // the portals and the probe at the same fixed interval on the host loop.
  function advance(dt: number) {
    if (phase !== "flying" || foreign) return;
    remainder += dt;
    while (remainder + 1e-9 >= stepSeconds && phase === "flying") {
      remainder -= stepSeconds;
      ticks++;
      api.step(stepSeconds);
      const p = shot().position,
        run = api.rules.status()!;
      trace.push(p);
      if (run.phase === "complete") {
        phase = "won";
        if (
          !replay &&
          !run.desynced &&
          run.elapsedSeconds > 0 &&
          run.elapsedSeconds < (records.get(route) ?? Infinity)
        ) {
          records.set(route, run.elapsedSeconds);
          try {
            localStorage.setItem(key(route), String(run.elapsedSeconds));
          } catch {
            /* Use session results. */
          }
        }
      } else if (run.phase === "expired") phase = "expired";
      else if (hits(p, start.geometry.radius, worlds)) phase = "impact";
      else if (outside(p)) phase = "miss";
    }
    paint();
  }
  function point(e: PointerEvent) {
    if (foreign || phase !== "aim") return;
    const [x, y] = project(start.position),
      rect = sky.getBoundingClientRect();
    const dx = e.clientX - rect.left - x,
      dy = y - e.clientY + rect.top;
    if (dx < 3) return;
    angle.value = String(clamp(Math.round((Math.atan2(dy, dx) * 180) / Math.PI), -40, 40));
    aim();
  }
  sky.onpointerdown = (e) => {
    if (e.button === 0) {
      sky.setPointerCapture(e.pointerId);
      point(e);
    }
  };
  sky.onpointermove = (e) => {
    if (sky.hasPointerCapture(e.pointerId)) point(e);
  };
  angle.oninput = power.oninput = aim;
  el("[data-os-reset]").onclick = () => prepare(route, true);
  fire.onclick = action;
  el("[data-os-home]").onclick = home;
  el("[data-os-studio]").onclick = () => {
    if (!foreign) {
      prepare(route, true);
      api.select([probeId]);
    }
    studio();
  };
  for (const b of panel.querySelectorAll<HTMLElement>("[data-mission]"))
    b.onclick = () => prepare(b.dataset.mission!);
  if (replay) el("nav").hidden = el("[data-os-home]").hidden = true;
  if (replay) el("[data-os-studio]").textContent = "← Studio";
  const events = new AbortController(),
    opts = { signal: events.signal };
  const blur = () => {
    if (phase === "flying") action();
  };
  window.addEventListener(
    "keydown",
    (e) => {
      if (foreign || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) action();
      }
      if (e.code === "KeyR" && !e.repeat) prepare(route, true);
      if (phase !== "aim" || !e.code.startsWith("Arrow")) return;
      e.preventDefault();
      if (e.code === "ArrowUp" || e.code === "ArrowDown")
        angle.value = String(+angle.value + (e.code === "ArrowUp" ? 1 : -1));
      else power.value = String(+power.value + (e.code === "ArrowRight" ? 5 : -5));
      aim();
    },
    opts,
  );
  window.addEventListener("blur", blur, opts);
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) blur();
    },
    opts,
  );
  window.addEventListener("resize", frame, opts);
  const unsubscribe = host.world.subscribeEvents((e) => {
    if (!loading && e.type === "world.loaded" && e.data.reason === "replace") {
      foreign = true;
      panel.hidden = true;
    }
  });
  document.title = "Fronde · Voie Lactée";
  prepare(route);
  const frames = host.subscribeFrame((dt) => advance(Math.min(dt, 0.15)));
  const state = () => ({
    id: "fronde",
    ready: !foreign,
    route,
    phase,
    angle: +angle.value,
    power: +power.value,
    ticks,
    position: foreign ? null : shot().position,
    previous: previous.length,
    projected: preview.at(-1),
    best: records.get(route) ?? null,
    run: foreign ? null : api.rules.status(),
  });
  return {
    state,
    advanceTime(ms: number) {
      if (Number.isFinite(ms) && ms > 0) advance(Math.min(30, ms / 1000));
      return state();
    },
    dispose() {
      events.abort();
      frames();
      unsubscribe();
      host.setOrbitEnabled(orbit);
      document.title = oldTitle;
      panel.remove();
    },
  };
}
