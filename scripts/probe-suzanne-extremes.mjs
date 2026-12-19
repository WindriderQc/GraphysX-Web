import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const reference = JSON.parse(await readFile(new URL("./fixtures/suzanne-extremes.json",import.meta.url)));
const landing = JSON.parse(await readFile(new URL("./fixtures/suzanne-landing.json",import.meta.url)));
const vec = ([x,y,z], scale = 1) => ({x:x*scale,y:y*scale,z:z*scale});
const rotation = {x:0,y:0,z:0,w:1};
const norm = vector => Math.hypot(...vector);
const error = (a,b) => norm(a.map((v,i)=>v-b[i]));

function replay({ RapierPhysicsEngine, current, airframe, scale, plane }, scenario, legacy, trace, pair = true) {
  const floor = scenario.target.endsWith("floor");
  const gravity = floor ? -reference.floorGravity * (legacy ? 1 : scale) : 0;
  const engine = new RapierPhysicsEngine({gravity:vec([0,gravity,0])});
  const positions = legacy ? airframe.hull.positions : plane.mesh.positions;
  const hull = {kind:"convex", vertices:positions.map(n=>n*scale)};
  const dynamic = (aircraft, position, velocity, spin) => {
    const physics = aircraft ? plane.physics : current.ball;
    const material = {id:aircraft?"airframe":"ball",friction:physics.friction,
      restitution:aircraft && legacy ? .12 ** 2 / current.ball.restitution : physics.restitution};
    return engine.createBody({
      mode:"dynamic", mass:physics.mass, material, principalInertia:vec(physics.principalInertia),
      linearDamping:legacy ? .1045 : physics.linearDamping, angularDamping:legacy ? .1045 : physics.angularDamping,
      newtonRotationLimit:!legacy,
      scene3dLanding:!legacy && pair && aircraft && plane.tags.includes("scene3d-airframe-landing"),
      transform:{position:vec(position,scale),rotation},
      linearVelocity:vec(velocity,scale),angularVelocity:vec([0,spin,0]),
      shapes:[aircraft?hull:{kind:"sphere",radius:.3*scale}],
    });
  };
  try {
    const other = scenario.target === "airframe"
      ? dynamic(true,[0,0,0],[0,0,0],scenario.planeSpin)
      : engine.createBody({
        mode:"static",material:floor?current.ground:current.wall, scene3dLanding:floor && pair && !legacy,
        transform:{position:vec(floor ? [20,legacy ? -.05 : -1.05,20] : [.5,.5,0],scale),rotation},
        shapes:[{kind:"box",halfExtents:vec(floor ? [20,legacy ? .05 : 1,20] : [.5,2,32],scale)}],
      });
    const moving = dynamic(scenario.target==="aircraft-floor",scenario.start,scenario.velocity,scenario.spin);
    const sample = body => {
      const v=vec([0,0,0]),w=vec([0,0,0]);
      engine.readLinearVelocity(body,v);
      engine.readAngularVelocity(body,w);
      return {velocity:[v.x/scale,v.y/scale,v.z/scale],omega:[w.x,w.y,w.z]};
    };
    const contacts = [];
    let first;
    for (let tick=1;tick<=(trace ? 300 : reference.frames);tick++) {
      if (legacy && scenario.target!=="aircraft-floor") {
        const {omega}=sample(moving);
        if (norm(omega)>60) engine.writeAngularVelocity(moving,vec(omega,60/norm(omega)));
      }
      engine.step(1/reference.hz);
      engine.readContacts(moving,contacts);
      if (trace) {
        const pose = {position:{},rotation:{}};
        engine.readTransform(moving,pose);
        const {x,y,z}=pose.position, {velocity,omega}=sample(moving);
        trace.push([tick,Number(contacts.includes(other)),x/scale,y/scale,z/scale,...velocity,...omega]);
        continue;
      }
      if (tick===1 || contacts.includes(other)) {
        const state={hit:contacts.includes(other)?tick:null,moving:sample(moving),aircraft:sample(other)};
        if (legacy && scenario.target!=="aircraft-floor" && norm(state.moving.omega)>60)
          state.moving.omega=state.moving.omega.map(x=>x*60/norm(state.moving.omega));
        if (state.hit) return state;
        first=state;
      }
    }
    return first;
  } finally { engine.dispose(); }
}

export function compareLanding(config) {
  const scenario = reference.probes.find(p=>p.target==="aircraft-floor");
  function measure(pair) {
    const trace = [];
    replay(config,scenario,false,trace,pair);
    const hits = trace.filter((row,i)=>row[1] && !trace[i-1]?.[1]).map(row=>row[0]);
    const measureError = (row,i) => error(trace[row[0]-1].slice(i,i+3),row.slice(i,i+3));
    const rms = i => Math.sqrt(landing.samples.reduce((sum,row)=>sum+measureError(row,i)**2,0)/landing.samples.length);
    return {hits, position:rms(2),velocity:rms(5),spin:rms(8),end:measureError(landing.samples.at(-1),2)};
  }
  const before=measure(false),after=measure(true);
  console.log("Airframe landing", JSON.stringify({before,after}));
  assert.equal(after.hits[0],55);
  assert.ok(after.hits.length>=3);
  assert.ok(after.end < .5 && after.position < before.position/2 && after.velocity < before.velocity);
  return {before,after};
}

export function compareExtremes(config) {
  const comparisons=reference.probes.map(scenario=>{
    const previous=replay(config,scenario,true), current=replay(config,scenario,false);
    const metrics = run => ({
      hit:run.hit, spin:norm(run.moving.omega), speedError:error(run.moving.velocity,scenario.moving.velocity),
      ...(scenario.aircraft && {planeSpin:norm(run.aircraft.omega),transferError:error(run.aircraft.velocity,scenario.aircraft.velocity)}),
    });
    return {name:scenario.name,reference:{hit:scenario.hit,spin:norm(scenario.moving.omega),
      ...(scenario.aircraft && {planeSpin:norm(scenario.aircraft.omega)})},before:metrics(previous),after:metrics(current)};
  });
  console.table(comparisons.map(({name,reference:r,before:b,after:a})=>({
    name,tick:r.hit,oldTick:b.hit,webTick:a.hit,spin:+r.spin.toFixed(2),webSpin:+a.spin.toFixed(2),
    velocityError:+a.speedError.toFixed(3),oldError:+b.speedError.toFixed(3),
  })));
  assert.equal(comparisons.length,25);
  for (const {name,reference:r,after:a} of comparisons) {
    assert.equal(a.hit,r.hit,name+" first active joint");
    assert.ok(a.spin<=Math.PI*15+.001,name+" spin limit");
    if (name.startsWith("wall") || name==="counter" || name==="spin" || name==="free")
      assert.ok(Math.abs(a.spin-r.spin)<.15,name+" angular reduction");
    if (name==="spin" || name==="free") assert.ok(Math.abs(a.planeSpin-r.planeSpin)<.001,name);
    if (name==="oblique" || name==="longitudinal") assert.ok(a.transferError<.01,name);
  }
  const hits=comparisons.filter(c=>c.reference.hit && c.after.transferError!==undefined);
  const meanError=key=>hits.reduce((total,c)=>total+c[key].transferError,0)/hits.length;
  assert.equal(hits.length,12);
  assert.ok(meanError("after")<.27 && meanError("after")<meanError("before")/4);
  assert.ok(hits.every(c=>c.after.transferError<1.56));
  assert.equal(comparisons.find(c=>c.name==="wing-gap").before.hit,11);
  assert.equal(comparisons.find(c=>c.name==="left-tip").before.hit,null);
  return comparisons;
}
