import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { launchPersistentSmokeContext, applySmokeTimeout } from "./smoke-harness.mjs";
import { selectStudioObject, namedSave, canonicalScene, sceneDocument, drawStudio } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4274/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/ballz-descents");
await fs.mkdir(output, { recursive: true });
const profile = await fs.mkdtemp(path.join(output, "descent-profile-"));
const errors = [], proof = { base, errors };
let context, page;
async function open() {
  context = await launchPersistentSmokeContext(profile, { viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  page = applySmokeTimeout(await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
}
const shot = name => page.screenshot({ path: path.join(output, "ballz-descents-" + name + ".png") });
const freeze = async () => {
  await page.evaluate(() => window.__GRAPHYSX__.pause(true));
  await page.locator(".gx-bz-source-hud").waitFor();
  await drawStudio(page);
};
const step = async seconds => {
  await page.evaluate(t => {
    const a = window.__GRAPHYSX__, h = window.__GRAPHYSX_HOST__;
    if (t) { const result = a.step(t); if (!result.ok) throw Error(result.error); }
    h.requestRender();
  }, seconds);
  await drawStudio(page);
};
const routes = ["level-slides","slide-bump","level-steps","slide-bump-gridtex",
    "slide1-atmel-active","ballz-track1","slide1-stockroom-revision","slide1a-legacy-active","level1-ballz2015"];
async function start(id) {
  await page.waitForFunction(id => {
    const app = JSON.parse(window.render_game_to_text?.() ?? "{}").application;
    return app?.selected === id && app.view === "descent" && app.ready;
  }, id);
  await freeze();
}
const snapshot = () => page.evaluate(() => {
  const a = window.__GRAPHYSX__, run = a.rules.status();
  return { world:a.state().world.id, phase:run.phase, collected:run.collected, seconds:run.elapsedSeconds,
    position:a.query({ids:["runner"]})[0].position, hud:document.querySelector(".gx-bz-status")?.textContent };
});
const controls = {
  "level-steps": [[6],[1,"ArrowRight"]],
  "slide-bump-gridtex": [[.16,"ArrowLeft"],[.65],[.65,"ArrowRight"],[.8],[.85,"ArrowLeft"],[1],[.36,"ArrowRight"]],
  "ballz-track1": [[3.75]],
  "slide1-stockroom-revision": [[2.6],[.65,"ArrowLeft"],[2.7]],
  "slide1a-legacy-active": [[1.45],[.4,"ArrowRight"],[1.55],[.42,"ArrowRight"]],
  "level1-ballz2015": [[6.1],[1,"ArrowRight"]],
};
async function drive(id) {
  const pulses = controls[id] ?? [];
  await page.keyboard.down("ArrowUp");
  for (const [seconds,key] of pulses) {
    if (key) await page.keyboard.down(key);
    await step(seconds);
    if (key) await page.keyboard.up(key);
  }
  if (id === "ballz-track1") {
    const {position:[x,y,z]} = await snapshot();
    assert.ok(Math.abs(x-2.2)<1 && y<38 && y>25 && Math.abs(z)<9);
  }
  if (pulses.length) {
    const taken = (await snapshot()).collected.length;
    const expected = taken === 3 ? (id === "slide1-stockroom-revision" ? "Puits ouvert" : "Porte ouverte")
      : taken+" / 3 anneaux";
    await page.waitForFunction(text => document.querySelector(".gx-bz-status")?.textContent.startsWith(text),expected);
    await shot(id+"-turn");
  }
  await page.evaluate(() => {
    const a = window.__GRAPHYSX__;
    for (let i=0; i<68 && a.rules.status().phase === "running"; i++) {
      const result = a.step(.15);
      if (!result.ok) throw Error(result.error);
    }
  });
  await page.keyboard.up("ArrowUp");
  await step(0);
  const result = await snapshot();
  console.log(id, JSON.stringify(result));
  assert.equal(result.phase,"complete");
  assert.equal(result.collected.length,3);
  if (id === "slide1-stockroom-revision") {
    const [x,y,z] = result.position;
    assert.ok(y<1 && Math.hypot(x+17.9,z+23.6)<4.6,JSON.stringify(result));
  }
  assert.equal(result.world,"descent-"+id);
  await page.locator(".gx-bz-win").waitFor();
  result.hud = await page.locator(".gx-bz-win-sub").innerText();
  assert.match(result.hud,/3 \/ 3 anneaux/);
  result.best = await page.locator(".gx-bz-win-stat-value").last().innerText();
  assert.match(result.best,/s/);
  return result;
}
async function coldReplay(id) {
  await page.selectOption("[data-tracks-select]",id);
  await page.click("[data-descent-play]");
  await start(id);
  await page.keyboard.down("ArrowUp");
  await step(1.2);
  await page.keyboard.up("ArrowUp");
  assert.equal((await snapshot()).collected.length,1);
  await page.click("[data-gx-source-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await selectStudioObject(page,"slope");
  const name = page.getByLabel("Nom de l’objet",{exact:true});
  await name.fill("Ma descente");
  await name.press("Tab");
  const saved = await sceneDocument(page);
  assert.equal(saved.entities.find(e=>e.id==="slope").label,"Ma descente");
  assert.equal(saved.entities.filter(e=>e.id.startsWith("hoop-") && e.visible!==false).length,3);
  await namedSave(page,id+" · Essai");
  const url = page.url();
  await context.close();
  await open();
  await page.goto(url);
  await page.waitForFunction(id=>window.__GRAPHYSX__?.exportDocument()?.id==="descent-"+id &&
    window.__GRAPHYSX__.query({ids:["slope"]})[0]?.physics?.collider.effective==="trimesh",id);
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(saved));
  await page.click("[data-studio-action=test]");
  await freeze();
  proof["cold-"+id] = await drive(id);
  await shot("cold-"+id);
}
try {
  await open();
  await page.goto(new URL("?app=tracks&intro=0",base).href);
  await page.click("[data-descent-first]");
  for (const id of routes) {
    await page.click(id === routes[0] ? "[data-descent-play]" : "[data-ng-next]");
    await start(id);
    await shot(id);
    proof[id] = await drive(id);
    assert.match(proof[id].best,/first clear/);
  }
  assert.equal(await page.locator("[data-ng-next]").count(),0);
  await shot("finish");
  await page.locator(".gx-bz-win-actions").getByText("← Pistes",{exact:true}).click();
  await page.selectOption("[data-tracks-select]",routes[3]);
  await page.click("[data-descent-play]");
  await start(routes[3]);
  await drive(routes[3]);
  await page.click(".gx-bz-win-again");
  await start(routes[3]);
  assert.equal((await snapshot()).collected.length,0);
  // A straight run misses the slalom. Crossing the gate must not end it.
  await page.keyboard.down("ArrowUp");
  for (let i=0; i<6; i++) await step(2);
  await page.keyboard.up("ArrowUp");
  proof.miss = await snapshot();
  assert.equal(proof.miss.phase,"running");
  assert.ok(proof.miss.collected.length<3 && proof.miss.position[1]<-5,JSON.stringify(proof.miss));
  await page.evaluate(()=>window.__GRAPHYSX__.pause(false));
  await page.waitForFunction(()=>window.__GRAPHYSX__.query({ids:["runner"]})[0].position[2]>30);
  await start(routes[3]);
  assert.equal((await snapshot()).collected.length,0);
  await page.keyboard.press("Escape");
  await page.click("[data-gx-pause-action=restart]");
  await start(routes[3]);
  await page.setViewportSize({width:390,height:844});
  await page.selectOption(".gx-bz-control-mode","touch");
  await page.locator(".gx-bz-touch-up").hover();
  await page.mouse.down();
  await step(1);
  await page.mouse.up();
  proof.touch = await snapshot();
  assert.ok(proof.touch.position[2] < 30);
  await shot("touch");
  await page.click(".gx-bz-exit");
  await page.locator("[data-descent-play]:enabled").waitFor();
  await page.setViewportSize({width:1280,height:800});
  await coldReplay(routes[0]);
  await page.goto(new URL("?app=tracks&intro=0&track=slide1-stockroom-revision",base).href);
  await page.locator("[data-descent-play]:enabled").waitFor();
  await page.setViewportSize({width:390,height:844});
  await page.locator("[data-descent-play]").click({trial:true});
  await shot("mobile-pit");
  await page.setViewportSize({width:1280,height:800});
  await coldReplay("slide1-stockroom-revision");
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(output,"ballz-descents.json"),JSON.stringify({passed:true,...proof},null,2));
  console.log("PASS nine descents, restart, touch, records and cold Studio replay");
} catch (error) {
  console.error(JSON.stringify(proof));
  if (page && !page.isClosed()) await shot("failure").catch(()=>{});
  throw error;
} finally { await context?.close(); }
