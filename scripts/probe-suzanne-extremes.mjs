import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const reference = JSON.parse(await readFile(new URL("./fixtures/suzanne-extremes.json",import.meta.url)));
const vec = ([x,y,z], scale = 1) => ({x:x*scale,y:y*scale,z:z*scale});
const rotation = {x:0,y:0,z:0,w:1};
const norm = vector => Math.hypot(...vector);
const error = (a,b) => norm(a.map((v,i)=>v-b[i]));

function replay({ RapierPhysicsEngine, current, airframe, scale, plane }, scenario, legacy) {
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
      transform:{position:vec(position,scale),rotation},
      linearVelocity:vec(velocity,scale),angularVelocity:vec([0,spin,0]),
      shapes:[aircraft?hull:{kind:"sphere",radius:.3*scale}],
    });
  };
  try {
    const other = scenario.target === "airframe"
      ? dynamic(true,[0,0,0],[0,0,0],scenario.planeSpin)
      : engine.createBody({
        mode:"static",material:floor?current.ground:current.wall,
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
    for (let tick=1;tick<=reference.frames;tick++) {
      if (legacy && scenario.target!=="aircraft-floor") {
        const {omega}=sample(moving);
        if (norm(omega)>60) engine.writeAngularVelocity(moving,vec(omega,60/norm(omega)));
      }
      engine.step(1/reference.hz);
      engine.readContacts(moving,contacts);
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
