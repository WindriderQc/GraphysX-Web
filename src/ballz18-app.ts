import {Box3,Plane,Raycaster,Vector2,Vector3} from "three";
import type {PlatformHost} from "./platform-host";
import type {AgentWorldVector3} from "./agent-world-runtime";
import {buildBallz18,BALLZ18_ID,BALLZ18_PLAYER,BALLZ18_RIVAL,BALLZ18_SOURCE,type Ballz18Source} from "./ballz18-scene";
import "./ballz18.css";
type Phase="loading"|"menu"|"countdown"|"running"|"complete"|"fallen"|"foreign"|"error";
type Direction="up"|"down"|"left"|"right";
export function mountBallz18(root:HTMLElement,host:PlatformHost,onHome:()=>void,onStudio:()=>void){
 const {api}=host,old={orbit:host.orbitEnabled,title:document.title},abort=new AbortController(),compact=matchMedia("(max-width:740px)");
 let source:Ballz18Source|null=null,phase:Phase="loading",ready=false,framed=false,disposed=false,foreign=false,creating=false,loaded=false,paused=false,following=false,countdown=0,cue="",cueIndex=-1,readyCues=0,goCues=0,notice="",sampled=0;
 let sourceIds:string[]=[],floorIds:string[]=[];
 const held=new Map<string,Direction>(),aim=new Vector2(),ray=new Raycaster(),plane=new Plane(new Vector3(0,1,0)),hit=new Vector3(),forward=new Vector3(),right=new Vector3(),move=new Vector3();let aiming=false;
 document.title="BallZ18 · Le circuit IA · GraphysX";
 const surface=document.createElement("main");surface.className="gx-ballz18";surface.innerHTML=`<header class="gx-b18-header"><button data-b18-home>← Accueil</button><span>Archives / BallZ18</span><button data-b18-studio>Ouvrir dans le Studio ↗</button></header>
 <section class="gx-b18-card" data-b18-menu><p class="gx-b18-kicker">LE CIRCUIT RETROUVÉ</p><h1>Une bille. <br>Un rival.</h1><p>Le circuit d’origine revient. Boucle trois tours avec BallAI, puis garde ta version dans le Studio.</p><button class="gx-b18-primary" data-b18-start disabled>Chargement du circuit…</button><p class="gx-b18-note">Défi de trois tours actuel · modèles et trajectoire d’origine</p><div class="gx-b18-row"><button data-b18-frame>Tout voir</button><button data-b18-path>Voir la trajectoire</button></div><details data-b18-history><summary>Commandes et origine</summary><p>Flèches ou WASD : rouler · Espace : sauter · P / Échap : pause · R : recommencer. Tu peux aussi maintenir un point du circuit pour t’y diriger.</p><p>Huit objets Blender, la vraie cage FBX, les deux départs, les sept points de Raceline et les sons sont retrouvés. La ligne de tour et le verrou du compte à rebours sont rétablis pour jouer.</p><p>Le rival est stabilisé à 5 m/s pour ce moteur. La physique, le ciel, la caméra, les repères et la fin après trois tours sont adaptés.</p><button data-b18-markers>Comparer les repères Unity</button></details><p role="status" data-b18-notice>Chargement…</p></section>
 <section class="gx-b18-hud" data-b18-hud hidden><div class="gx-b18-score"><span>TOI <b data-b18-lap>0 / 3</b></span><span>CHRONO <b data-b18-time>0,0 s</b></span><span>BALLAI <b data-b18-rival>0 / 3</b></span></div><div class="gx-b18-row"><button data-b18-pause>Pause</button><button data-b18-restart>Repartir</button><button data-b18-camera>Vue d’ensemble</button></div></section>
 <div class="gx-b18-count" data-b18-count aria-live="polite" hidden></div><section class="gx-b18-result" data-b18-result hidden><h2 data-b18-result-title></h2><p data-b18-result-text></p><button data-b18-again>Rejouer</button></section>
 <div class="gx-b18-touch" data-b18-touch hidden><button data-b18-dir="up" aria-label="Rouler vers le haut">↑</button><div><button data-b18-dir="left" aria-label="Rouler à gauche">←</button><button data-b18-dir="down" aria-label="Rouler vers le bas">↓</button><button data-b18-dir="right" aria-label="Rouler à droite">→</button></div><button data-b18-jump>Sauter</button></div>`;root.append(surface);
 const el=<T extends HTMLElement=HTMLElement>(selector:string)=>surface.querySelector<T>(selector)!;
 const owned=()=>loaded&&!foreign&&host.world.getClock().worldId===BALLZ18_ID;
 const player=()=>api.query({ids:[BALLZ18_PLAYER]})[0];
 const send=()=>{
  if(!owned()||!ready)return;move.set(0,0,0);
  if(phase==="running"&&!paused){
   if(aiming){const p=player();if(p){plane.constant=-p.position[1];ray.setFromCamera(aim,host.camera);if(ray.ray.intersectPlane(plane,hit))move.set(hit.x-p.position[0],0,hit.z-p.position[2]);}}
   else{const values=[...held.values()],vertical=Number(values.includes("up"))-Number(values.includes("down")),horizontal=Number(values.includes("right"))-Number(values.includes("left"));host.camera.getWorldDirection(forward);forward.y=0;forward.normalize();right.crossVectors(forward,host.camera.up).normalize();move.addScaledVector(forward,vertical).addScaledVector(right,horizontal);}
  }
  if(move.lengthSq()>1e-8)api.steerLive(BALLZ18_PLAYER,{headingDegrees:Math.atan2(move.x,-move.z)*180/Math.PI,thrust:1,turn:0});else api.steerLive(BALLZ18_PLAYER,{thrust:0,turn:0});
 };
 const release=()=>{held.clear();aiming=false;send();};
 const frame=()=>{
  if(!owned()||!ready)return;const bounds=new Box3();for(const id of floorIds){const object=host.world.getEntityObject(id);if(object)bounds.expandByObject(object);}if(bounds.isEmpty())return;
  const center=bounds.getCenter(new Vector3()),half=bounds.getSize(new Vector3()).multiplyScalar(.5),direction=new Vector3(1,.9,-1).normalize(),right=new Vector3(direction.z,0,-direction.x).normalize(),up=new Vector3().crossVectors(direction,right).normalize();
  const card=el("[data-b18-menu]").getBoundingClientRect(),top=el(".gx-b18-header").getBoundingClientRect().bottom+14;
  const safe=compact.matches?{left:16,top,width:innerWidth-32,height:Math.max(70,(card.height?card.top:innerHeight-180)-top-14)}:{left:card.height?card.right+20:24,top,width:Math.max(150,innerWidth-(card.height?card.right+44:48)),height:innerHeight-top-28};
  const extent=(axis:Vector3)=>Math.abs(axis.x)*half.x+Math.abs(axis.y)*half.y+Math.abs(axis.z)*half.z,tangent=Math.tan(host.camera.fov*Math.PI/360),aspect=host.camera.aspect;
  const distance=Math.max(1,extent(right)/(tangent*aspect*safe.width/innerWidth),extent(up)/(tangent*safe.height/innerHeight))*1.12+extent(direction),x=(safe.left+safe.width/2)/innerWidth*2-1,y=1-(safe.top+safe.height/2)/innerHeight*2;
  const target=center.clone().addScaledVector(right,-x*distance*tangent*aspect).addScaledVector(up,-y*distance*tangent);
  host.frameView(target.clone().addScaledVector(direction,distance).toArray() as AgentWorldVector3,target.toArray() as AgentWorldVector3,0);framed=true;
 };
 const follow=()=>{if(!owned())return;const p=player();if(!p)return;const [x,y,z]=p.position;host.frameView([x,y+(compact.matches?8:6),z-(compact.matches?13:10)],[x,y-(compact.matches?1.3:0),z+3],0);};
 const jump=()=>{
  if(!owned()||phase!=="running"||paused)return;const p=player();if(!p)return;const objects=floorIds.map(id=>host.world.getEntityObject(id)).filter((o):o is NonNullable<typeof o>=>Boolean(o));for(const o of objects)o.updateWorldMatrix(true,true);
  ray.set(new Vector3(...p.position),new Vector3(0,-1,0));ray.near=0;ray.far=(source?.source.player.radius??.5)+.08;
  if(ray.intersectObjects(objects,true).length)api.steer(BALLZ18_PLAYER,{jump:1});ray.far=Infinity;
 };
 const start=()=>{if(!owned()||!ready)return;release();api.rules.reset();api.pause(true);phase="countdown";paused=false;following=true;countdown=0;cue="";cueIndex=-1;readyCues=0;goCues=0;notice="";host.setOrbitEnabled(false);follow();render();};
 const togglePause=()=>{if(!owned()||!["running","countdown"].includes(phase))return;paused=!paused;release();api.pause(paused||phase==="countdown");render();};
 const render=()=>{
  if(disposed)return;const playing=["countdown","running","complete","fallen"].includes(phase),run=api.rules.status(),rival=api.rules.standings()?.find(r=>r.subjectId===BALLZ18_RIVAL)?.run;
  el("[data-b18-menu]").hidden=playing;el("[data-b18-hud]").hidden=!playing;el("[data-b18-touch]").hidden=phase!=="running"||paused;
  el<HTMLButtonElement>("[data-b18-start]").disabled=!ready||!owned();el("[data-b18-start]").textContent=ready?"C’est parti · 3 tours":"Chargement du circuit…";
  for(const s of ["[data-b18-frame]","[data-b18-path]","[data-b18-markers]"])el<HTMLButtonElement>(s).disabled=!ready||!owned();
  el("[data-b18-notice]").textContent=notice||(phase==="foreign"?"Une autre scène est ouverte. Le Studio la conservera.":ready?"Prêt · 8 objets Blender, une cage FBX et BallAI.":"Chargement des modèles et de leurs collisions…");
  el("[data-b18-lap]").textContent=Math.min(run?.lap??0,3)+" / 3";el("[data-b18-time]").textContent=(phase==="countdown"?0:run?.elapsedSeconds??0).toFixed(1).replace(".",",")+" s";el("[data-b18-rival]").textContent=Math.min(rival?.lap??0,3)+" / 3";
  el("[data-b18-count]").hidden=phase!=="countdown"&&!paused&&!(phase==="running"&&cue==="GO"&&(run?.elapsedSeconds??0)<.5);el("[data-b18-count]").textContent=paused?"Pause":cue;
  el("[data-b18-pause]").textContent=paused?"Reprendre":"Pause";el("[data-b18-camera]").textContent=following?"Vue d’ensemble":"Suivre ma bille";
  el("[data-b18-result]").hidden=phase!=="complete"&&phase!=="fallen";el("[data-b18-result-title]").textContent=phase==="complete"?"Trois tours bouclés !":"Sortie de piste";el("[data-b18-result-text]").textContent=phase==="complete"?"Ton temps : "+(run?.elapsedSeconds??0).toFixed(1).replace(".",",")+" s. Garde le circuit dans le Studio ou repars pour un autre essai.":"Repars au départ. Tes modifications du circuit sont conservées.";
 };
 const advance=(seconds:number,explicit=false)=>{
  if(!owned()||!ready)return;
  if(phase==="running")paused=host.world.getClock().paused;
  if(phase==="countdown"&&!paused&&source){const before=countdown;countdown+=seconds;for(const [i,event]of source.source.countdown.entries())if(i>cueIndex&&countdown>=event.seconds){cueIndex=i;cue=event.cue;api.interact("ballz18-audio",event.cue==="GO"?"go":"ready");if(event.cue==="GO")goCues++;else readyCues++;}
   if(countdown>=3.5){phase="running";api.rules.set(api.rules.get());api.pause(false);const remainder=Math.max(0,seconds-(3.5-before));if(remainder)api.step(remainder);}
  }else if(explicit&&phase==="running"&&!paused)api.step(seconds);
  if(phase==="running"){const run=api.rules.status(),p=player();if(run?.phase==="complete"){phase="complete";release();api.pause(true);}else if(p&&p.position[1]<-12){phase="fallen";release();api.pause(true);}}
  if(following&&phase!=="menu")follow();render();
 };
 const listen=(selector:string,callback:()=>void)=>el(selector).addEventListener("click",callback);
 listen("[data-b18-home]",onHome);listen("[data-b18-studio]",()=>{
  release();if(owned()){
   api.pause(true);
   // Freeze the physical pose into ordinary authored transforms. The saved pilot
   // cursor must resume beside its current target, rather than back at the start.
   const result=api.transaction(api.query({ids:[BALLZ18_PLAYER,BALLZ18_RIVAL]}).map(p=>({op:"update" as const,id:p.id,patch:{transform:{position:p.position,rotationDegrees:p.rotationDegrees}}})));
   if(!result.ok){notice=result.error??"Préparation du Studio impossible.";render();return;}
  }onStudio();
 });listen("[data-b18-start]",start);listen("[data-b18-restart]",start);listen("[data-b18-again]",start);listen("[data-b18-pause]",togglePause);listen("[data-b18-jump]",jump);
 listen("[data-b18-frame]",frame);listen("[data-b18-camera]",()=>{following=!following;host.setOrbitEnabled(!following);if(following)follow();else frame();render();});
 for(const [selector,id]of [["[data-b18-path]","ballz18-raceline"],["[data-b18-markers]","ballz18-source-markers"]])listen(selector,()=>{if(!owned())return;const entity=api.query({ids:[id]})[0];if(entity){api.update(id,{visible:!entity.visible});el(selector).setAttribute("aria-pressed",String(!entity.visible));}});
 for(const button of surface.querySelectorAll<HTMLElement>("[data-b18-dir]")){const id=button.dataset.b18Dir as Direction;button.addEventListener("pointerdown",e=>{if(phase!=="running"||paused)return;e.preventDefault();button.setPointerCapture(e.pointerId);held.set("pointer:"+e.pointerId,id);send();});const up=(e:PointerEvent)=>{held.delete("pointer:"+e.pointerId);send();};button.addEventListener("pointerup",up);button.addEventListener("pointercancel",up);button.addEventListener("lostpointercapture",up);}
 const keys:Record<string,Direction>={ArrowUp:"up",KeyW:"up",ArrowDown:"down",KeyS:"down",ArrowLeft:"left",KeyA:"left",ArrowRight:"right",KeyD:"right"};
 const keydown=(e:KeyboardEvent)=>{if(e.target instanceof HTMLElement&&e.target.matches("input,select,textarea"))return;if(keys[e.code]&&["running","countdown"].includes(phase)){e.preventDefault();held.set(e.code,keys[e.code]);send();}else if(e.code==="Space"&&phase==="running"){e.preventDefault();if(!e.repeat)jump();}else if((e.code==="KeyP"||e.code==="Escape")&&!e.repeat)togglePause();else if(e.code==="KeyR"&&!e.repeat&&ready&&phase!=="menu")start();else if(e.code==="KeyF"&&!e.repeat){if(document.fullscreenElement)void document.exitFullscreen();else void document.documentElement.requestFullscreen().catch(()=>{});}};
 const keyup=(e:KeyboardEvent)=>{held.delete(e.code);send();};window.addEventListener("keydown",keydown);window.addEventListener("keyup",keyup);window.addEventListener("blur",release);
 const canvas=host.renderer.domElement;
 const aimAt=(e:PointerEvent)=>{const r=canvas.getBoundingClientRect();aim.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);};
 const pointerdown=(e:PointerEvent)=>{if(phase!=="running"||paused)return;aiming=true;aimAt(e);canvas.setPointerCapture(e.pointerId);send();};
 const pointermove=(e:PointerEvent)=>{if(aiming){aimAt(e);send();}};const pointerup=()=>{aiming=false;send();};canvas.addEventListener("pointerdown",pointerdown);canvas.addEventListener("pointermove",pointermove);canvas.addEventListener("pointerup",pointerup);canvas.addEventListener("pointercancel",pointerup);canvas.addEventListener("lostpointercapture",pointerup);
 const resize=()=>{if(following)follow();else frame();};window.addEventListener("resize",resize);el("[data-b18-history]").addEventListener("toggle",resize);
 const unsubscribe=host.world.subscribeEvents(e=>{if(e.type==="world.loaded"&&!creating&&e.data.reason==="replace"){foreign=true;phase="foreign";ready=false;release();render();}});
 const frames=host.subscribeFrame(delta=>{
  if(disposed)return;
  if(phase==="loading"&&owned()&&source){const models=api.query({ids:sourceIds});const error=models.find(m=>m.asset?.status==="error");if(error){phase="error";notice=error.asset?.error??"Un modèle ne s’est pas chargé.";render();return;}
   if(models.length===sourceIds.length&&models.every(m=>m.asset?.status==="ready")&&api.query({ids:floorIds}).every(m=>m.physics?.collider.effective==="trimesh")){
    const stopped=api.transaction([BALLZ18_PLAYER,BALLZ18_RIVAL].map(id=>({op:"update" as const,id,patch:{steering:{force:0}}})));if(!stopped.ok){phase="error";notice=stopped.error??"Préparation impossible.";return;}api.step(2);
    const rules=api.rules.get()!,p=player()!,r=api.query({ids:[BALLZ18_RIVAL]})[0];rules.spawn!.position=p.position;for(const subject of rules.subjects??[])subject.spawn={position:subject.id===BALLZ18_PLAYER?p.position:r.position};api.rules.set(rules);
    api.transaction([{op:"update",id:BALLZ18_PLAYER,patch:{steering:{force:source.source.player.torque}}},{op:"update",id:BALLZ18_RIVAL,patch:{steering:{force:source.source.rival.torque}}}]);api.pause(true);phase="menu";ready=true;host.setOrbitEnabled(true);frame();render();
   }
  }
  if(phase==="countdown")advance(delta);else if(performance.now()-sampled>100){sampled=performance.now();advance(0);}if(phase==="running"&&following)follow();
 });
 void fetch(BALLZ18_SOURCE,{signal:abort.signal}).then(async r=>{if(!r.ok)throw Error("Source HTTP "+r.status);return await r.json() as Ballz18Source;}).then(data=>{if(disposed||foreign)return;source=data;const definition=buildBallz18(data);sourceIds=definition.entities.filter(e=>e.type==="model").map(e=>e.id!);floorIds=definition.entities.filter(e=>e.physics?.mode==="static").map(e=>e.id!);creating=true;let result;try{result=api.create(definition);}finally{creating=false;}if(!result.ok)throw Error(result.error);loaded=true;api.pause(true);host.setMode("scene");host.applyEnvironment();render();}).catch((e:unknown)=>{if(!disposed&&!foreign){phase="error";notice=e instanceof Error?e.message:String(e);render();}});
 const state=()=>({id:"ballz18",phase,ready:owned()&&ready,framed,foreign,paused,countdown,cue,readyCues,goCues,following,notice,run:api.rules.status(),standings:api.rules.standings(),player:player(),rival:api.query({ids:[BALLZ18_RIVAL]})[0],sourceObjects:source?.models.filter(m=>m.id.startsWith("level-")).length??0});
 render();return {state,advanceTime:(ms:number)=>{if(!Number.isFinite(ms)||ms<0)throw Error("Non-negative milliseconds required");for(let remaining=Math.min(ms,60000)/1000;remaining>1e-8;){const dt=Math.min(remaining,1);advance(dt,true);remaining-=dt;}return state();},dispose:()=>{if(disposed)return;release();if(owned())api.pause(true);disposed=true;abort.abort();unsubscribe();frames();window.removeEventListener("keydown",keydown);window.removeEventListener("keyup",keyup);window.removeEventListener("blur",release);window.removeEventListener("resize",resize);canvas.removeEventListener("pointerdown",pointerdown);canvas.removeEventListener("pointermove",pointermove);canvas.removeEventListener("pointerup",pointerup);canvas.removeEventListener("pointercancel",pointerup);canvas.removeEventListener("lostpointercapture",pointerup);host.cancelCameraMove();host.setOrbitEnabled(old.orbit);document.title=old.title;surface.remove();}};
}
