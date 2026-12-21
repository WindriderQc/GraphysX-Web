import {Box3,Mesh,Vector3} from "three";
import type {PlatformHost} from "./platform-host";
import type {AgentWorldVector3} from "./agent-world-runtime";
import type {ArchiveRevivalApplication} from "./archive-revival-app";
import {buildXmlWorlds,xmlDocument,xmlHasDominusBush,xmlObjectId,xmlRenderable,xmlViewCommands,XML_DOMINUS_BUSH_TAG,XML_WORLDS_ID,XML_WORLDS_SOURCE,type XmlWorldId,type XmlWorldView,type XmlWorldsSource} from "./archive-xml-worlds-scene";
import { STOCKROOM_DOCUMENTS, stockroomXml, stockroomXmlBytes } from "./stockroom-scenes";
import "./archive-revival.css";
const vec=(v:Vector3)=>v.toArray() as AgentWorldVector3;

export function mountXmlWorlds(root:HTMLElement,host:PlatformHost,onHome:()=>void,onStudio:()=>void):ArchiveRevivalApplication{
  const {api}=host,previous={title:document.title,orbit:host.orbitEnabled,near:host.camera.near};
  const requested=new URLSearchParams(location.search).get("world");
  let selected:XmlWorldId=["myworld","myworld-copy","testworld"].includes(requested??"")?requested as XmlWorldId:"myworld-copy";
  let view:XmlWorldView="source",focus:number|null=null,isolated=false,disposed=false,creating=false,loaded=false,foreign=false,ready=false,framed=false,sampled=0,notice="";
  let source:XmlWorldsSource|null=null,sourceModelIds:string[]=[],framingKey="",needsFrame=false;
  const abort=new AbortController(),compact=matchMedia("(max-width:740px)");document.title="Les mondes XML · GraphysX";host.setOrbitEnabled(true);host.cancelCameraMove();
  const surface=document.createElement("div");surface.className="gx-revival";
  surface.innerHTML=`<header class="gx-revival-header"><button type="button" data-xml-home>← Accueil</button><span>Archives / Mondes XML</span><button type="button" data-xml-studio>Ouvrir dans le Studio ↗</button></header>
  <section class="gx-revival-card" aria-labelledby="xml-title"><p class="gx-revival-eyebrow">COMPOSITIONS XML D’ORIGINE</p><h1 id="xml-title">Les mondes retrouvés</h1><p class="gx-revival-lead">Trois compositions, leurs vrais placements et leurs modèles d’époque. Examine une pièce, puis garde ta version dans le Studio.</p>
  <label class="gx-revival-model-picker">Choisir une composition<select data-xml-world aria-label="Composition XML"></select></label>
  <div class="gx-revival-views"><button type="button" data-xml-source>Table du XML</button><button type="button" data-xml-repair>Compatibilité C++</button><button type="button" data-xml-dominus hidden>Buisson du Dominus</button></div>
  <label class="gx-revival-model-picker">Examiner un objet<select data-xml-object aria-label="Objet du XML"></select></label>
  <div class="gx-revival-actions"><button type="button" data-xml-frame>Tout cadrer</button><button type="button" data-xml-isolate>Voir l’objet seul</button></div>
  <p class="gx-revival-status" data-xml-status role="status">Chargement des compositions…</p><p class="gx-revival-help">La composition reste figée à ses placements enregistrés. Les références non résolues sont conservées et signalées.</p>
  <details data-xml-stockroom><summary>Scènes StockRoom et BallZ2015 (${STOCKROOM_DOCUMENTS.length})</summary>
    <label class="gx-revival-model-picker">Document d’origine<select data-xml-stockroom-picker aria-label="Document StockRoom"></select></label>
    <p class="gx-revival-help">Ouvre le document complet avec ses modèles, ses corps physiques et les animations retrouvées dans le Studio.</p>
    <div class="gx-revival-actions"><button type="button" data-xml-stockroom-open>Modifier cette scène ↗</button><button type="button" data-xml-stockroom-download>XML d’origine ↓</button></div>
  </details>
  <details data-xml-evidence><summary>Origine et reprise</summary><div data-xml-evidence-list></div><button type="button" data-xml-download>XML d’origine ↓</button></details></section>`;
  root.append(surface);
  const el=<T extends HTMLElement>(selector:string)=>surface.querySelector<T>(selector)!;
  const picker=el<HTMLSelectElement>("[data-xml-world]"),objects=el<HTMLSelectElement>("[data-xml-object]"),status=el<HTMLElement>("[data-xml-status]");
  const stockroomPicker=el<HTMLSelectElement>("[data-xml-stockroom-picker]");
  for(const document of STOCKROOM_DOCUMENTS){
    const option=window.document.createElement("option");option.value=document.id;option.textContent=document.label;stockroomPicker.append(option);
  }
  const owned=()=>loaded&&!foreign&&host.world.getClock().worldId===XML_WORLDS_ID;
  const frame=(objectIndex:number|null=null)=>{
    if(!owned()||!ready)return;const targetId=objectIndex===null?null:xmlObjectId(selected,objectIndex),entities=api.query(),byId=new Map(entities.map(e=>[e.id,e])),bounds=new Box3();
    for(const entity of entities){if(!["model","mesh","box","sphere","cone","cylinder"].includes(entity.type))continue;
      let p:typeof entity|undefined=entity,visible=true,belongs=targetId===null;
      while(p){if(p.id===targetId)belongs=true;if(!p.visible){visible=false;break;}p=p.parentId?byId.get(p.parentId):undefined;}
      if(!visible||!belongs)continue;const object=host.world.getEntityObject(entity.id);if(!object)continue;object.updateWorldMatrix(true,true);
      object.traverseVisible(child=>{if(child instanceof Mesh){child.geometry.computeBoundingBox();if(child.geometry.boundingBox)bounds.union(child.geometry.boundingBox.clone().applyMatrix4(child.matrixWorld));}});
    }
    if(bounds.isEmpty())return;
    const center=bounds.getCenter(new Vector3()),half=bounds.getSize(new Vector3()).multiplyScalar(.5),direction=new Vector3(1,.7,1).normalize(),right=new Vector3(direction.z,0,-direction.x).normalize(),up=new Vector3().crossVectors(direction,right).normalize();
    const card=el<HTMLElement>(".gx-revival-card").getBoundingClientRect(),top=el<HTMLElement>(".gx-revival-header").getBoundingClientRect().bottom+14;
    const safe=compact.matches?{left:16,top,width:innerWidth-32,height:Math.max(70,card.top-top-14)}:{left:card.right+20,top,width:Math.max(150,innerWidth-card.right-44),height:innerHeight-top-28};
    const extent=(axis:Vector3)=>Math.abs(axis.x)*half.x+Math.abs(axis.y)*half.y+Math.abs(axis.z)*half.z,tangent=Math.tan(host.camera.fov*Math.PI/360),aspect=host.camera.aspect;
    const distance=Math.max(.05,extent(right)/(tangent*aspect*safe.width/innerWidth),extent(up)/(tangent*safe.height/innerHeight))*1.12+extent(direction);
    const x=(safe.left+safe.width/2)/innerWidth*2-1,y=1-(safe.top+safe.height/2)/innerHeight*2,target=center.clone().addScaledVector(right,-x*distance*tangent*aspect).addScaledVector(up,-y*distance*tangent);
    host.camera.near=Math.max(.00001,Math.min(previous.near,half.length()/200));host.camera.updateProjectionMatrix();host.frameView(vec(target.clone().addScaledVector(direction,distance)),vec(target),0);
  };
  let pickerKey="";
  const render=()=>{
    if(disposed)return;
    if(owned()){
      const models=api.query({ids:sourceModelIds});ready=models.length===sourceModelIds.length&&models.every(m=>m.asset?.status==="ready");const error=models.find(m=>m.asset?.status==="error");if(error)notice=error.asset?.error??"Un modèle n’a pas pu être chargé.";
      const tags=api.query({ids:["xml-selection"]})[0]?.tags??[];
      selected=(tags.find(t=>t.startsWith("xml-world:"))?.slice(10)??selected) as XmlWorldId;view=(tags.find(t=>t.startsWith("xml-view:"))?.slice(9)??view) as XmlWorldView;
      const value=tags.find(t=>t.startsWith("xml-focus:"))?.slice(10)??"all";focus=value==="all"?null:Number(value);isolated=tags.includes("xml-isolated:true");
      const key=selected+"/"+view+"/"+focus+"/"+isolated;if(key!==framingKey){framingKey=key;needsFrame=true;}
    }
    if(picker.value!==selected)picker.value=selected;
    const doc=source?xmlDocument(source,selected):null,key=selected+"/"+view;
    if(doc&&pickerKey!==key){pickerKey=key;objects.replaceChildren();const all=document.createElement("option");all.value="all";all.textContent="Toute la composition";objects.append(all);
      for(const object of doc.objects){
        const option=document.createElement("option");
        option.value=String(object.record.index);
        const suffix = view==="dominus" && xmlHasDominusBush(doc,object) ? " · remplacement Dominus"
          : xmlRenderable(doc,object,view) ? (object.repairModelId ? " · compatibilité C++" : "")
          : object.duplicateTargetIndex!==undefined ? " · copie, modèle recherché" : " · référence non résolue";
        option.textContent=object.record.name+suffix;
        objects.append(option);
      }
    }
    objects.value=focus===null?"all":String(focus);
    const disabled=!owned()||!ready,current=focus===null?null:doc?.objects.find(o=>o.record.index===focus);
    el<HTMLButtonElement>("[data-xml-stockroom-open]").disabled=!owned();
    picker.disabled=disabled;objects.disabled=disabled;
    for(const button of surface.querySelectorAll<HTMLButtonElement>("[data-xml-source],[data-xml-frame],[data-xml-download]"))button.disabled=disabled;
    const repair = el<HTMLButtonElement>("[data-xml-repair]"), dominus = el<HTMLButtonElement>("[data-xml-dominus]");
    repair.hidden = !doc?.objects.some(object=>object.repairModelId);
    repair.disabled = disabled || repair.hidden;
    dominus.hidden = doc?.id !== "testworld";
    const alternativeModels = dominus.hidden || disabled ? [] : api.query({tag:XML_DOMINUS_BUSH_TAG});
    dominus.disabled = alternativeModels.length !== 3 || alternativeModels.some(model=>model.asset?.status!=="ready");
    dominus.setAttribute("aria-pressed",String(view==="dominus"));
    el<HTMLButtonElement>("[data-xml-isolate]").disabled=disabled||!doc||!current||!xmlRenderable(doc,current,view);
    el<HTMLElement>("[data-xml-source]").setAttribute("aria-pressed",String(view==="source"));el<HTMLElement>("[data-xml-repair]").setAttribute("aria-pressed",String(view==="repaired"));
    el<HTMLElement>("[data-xml-isolate]").setAttribute("aria-pressed",String(isolated));el<HTMLElement>("[data-xml-isolate]").textContent=isolated?"Voir l’ensemble":"Voir l’objet seul";
    const duplicateTarget=doc?.objects.find(object=>object.record.index===current?.duplicateTargetIndex)?.record;
    const placement=doc&&current&&view==="dominus"&&xmlHasDominusBush(doc,current)
      ? "buisson du Dominus à la pose XML"
      : duplicateTarget
      ? `copie de ${duplicateTarget.name} · modèle recherché ${duplicateTarget.pathToMesh.split(/[\\/]+/).at(-1)}`
      : doc&&current&&xmlRenderable(doc,current,view)?"placement XML conservé":"référence non résolue";
    const viewLabel = view==="dominus" ? "trois buissons du Dominus en remplacement"
      : view==="source" ? "lecture de la table XML" : "lecture du chargeur C++, chemins rétablis";
    status.textContent=foreign?"Une autre scène est ouverte. Le Studio la conservera.":notice||(!ready?"Chargement des compositions…":current?`${current.record.name} · ${placement} · masse source : ${current.record.mass}`:`${doc?.label} · ${doc?.objects.filter(o=>xmlRenderable(doc,o,view)).length}/${doc?.objects.length} objets affichables · ${viewLabel}`);
  };
  const change=(id=selected,next=view,index:number|null=focus,alone=isolated)=>{
    if(!owned()||!ready||!source)return;const definition=api.exportDocument();if(!definition)return;api.pause(true);
    const result=api.transaction(xmlViewCommands(source,definition,id,next,index,alone));if(!result.ok){notice=result.error??"La scène est conservée.";render();return;}
    notice="";selected=id;view=next;focus=index;isolated=alone;render();frame(index);needsFrame=false;
    const destination=new URL(location.href);destination.searchParams.set("world",id);history.replaceState(null,"",destination.pathname+destination.search);
  };
  el<HTMLElement>("[data-xml-home]").addEventListener("click",onHome);
  el<HTMLElement>("[data-xml-studio]").addEventListener("click",()=>{if(owned())api.pause(true);onStudio();});
  el<HTMLElement>("[data-xml-stockroom-open]").addEventListener("click",()=>{
    const source=STOCKROOM_DOCUMENTS.find(document=>document.id===stockroomPicker.value);
    if(!source||!owned())return;
    creating=true;
    let result;
    try {result=api.importLegacyXml(stockroomXml(source),{id:"stockroom-"+source.id,label:source.label,nativeSource:true});}
    finally {creating=false;}
    if(!result.ok){notice=result.error??"Ce document n’a pas pu être ouvert.";render();return;}
    api.pause(true);host.applyEnvironment();onStudio();
  });
  el<HTMLElement>("[data-xml-stockroom-download]").addEventListener("click",()=>{
    const source=STOCKROOM_DOCUMENTS.find(document=>document.id===stockroomPicker.value);
    if(!source)return;
    const url=URL.createObjectURL(new Blob([stockroomXmlBytes(source)],{type:"application/xml"}));
    const link=document.createElement("a");link.href=url;link.download=source.file;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  picker.addEventListener("change",()=>change(picker.value as XmlWorldId,source&&xmlDocument(source,picker.value).objects.some(o=>o.repairModelId)?"repaired":"source",null,false));
  objects.addEventListener("change",()=>change(selected,view,objects.value==="all"?null:Number(objects.value),false));
  el<HTMLElement>("[data-xml-source]").addEventListener("click",()=>change(selected,"source",null,false));
  el<HTMLElement>("[data-xml-repair]").addEventListener("click",()=>change(selected,"repaired",null,false));
  el<HTMLElement>("[data-xml-dominus]").addEventListener("click",()=>change(selected,"dominus",null,false));
  el<HTMLElement>("[data-xml-isolate]").addEventListener("click",()=>change(selected,view,focus,!isolated));
  el<HTMLElement>("[data-xml-frame]").addEventListener("click",()=>change(selected,view,null,false));
  el<HTMLElement>("[data-xml-download]").addEventListener("click",()=>{
    if(!owned()||!source)return;const doc=xmlDocument(source,selected),url=URL.createObjectURL(new Blob([Uint8Array.from(atob(doc.sourceXmlBase64),c=>c.charCodeAt(0))],{type:"application/xml"})),link=document.createElement("a");link.href=url;link.download=doc.source.split("/").at(-1)!;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  const resize=()=>frame(focus);window.addEventListener("resize",resize);el<HTMLDetailsElement>("[data-xml-evidence]").addEventListener("toggle",resize);el<HTMLDetailsElement>("[data-xml-stockroom]").addEventListener("toggle",resize);
  const unsubscribe=host.world.subscribeEvents(event=>{if(event.type==="world.loaded"&&!creating&&event.data.reason==="replace"){foreign=true;ready=false;host.cancelCameraMove();render();}});
  const stopFrames=host.subscribeFrame(()=>{if(disposed||performance.now()-sampled<200)return;sampled=performance.now();render();if(ready&&owned()&&(!framed||needsFrame)){framed=true;needsFrame=false;frame(focus);}});
  void fetch(XML_WORLDS_SOURCE,{signal:abort.signal}).then(async r=>{if(!r.ok)throw Error("Source HTTP "+r.status);return await r.json() as XmlWorldsSource;}).then(data=>{
    if(disposed||foreign)return;source=data;const initialView=xmlDocument(data,selected).objects.some(o=>o.repairModelId)?"repaired":"source",definition=buildXmlWorlds(data,selected,initialView);sourceModelIds=definition.entities.filter(e=>e.type==="model"&&!e.tags?.includes(XML_DOMINUS_BUSH_TAG)).map(e=>e.id!);creating=true;let result;try{result=api.create(definition);}finally{creating=false;}if(!result.ok)throw Error(result.error);loaded=true;host.applyEnvironment();api.pause(true);
    for(const doc of data.documents){const option=document.createElement("option");option.value=doc.id;option.textContent=doc.label;picker.append(option);}
    const list=el<HTMLElement>("[data-xml-evidence-list]");for(const [label,lines]of [["Retrouvé",data.evidence.faithful],["Adapté",data.evidence.adapted],["Recherche ouverte",data.evidence.unestablished]] as const){const title=document.createElement("strong"),ul=document.createElement("ul");title.textContent=label;for(const line of lines){const li=document.createElement("li");li.textContent=line;ul.append(li);}list.append(title,ul);}render();
  }).catch((error:unknown)=>{if(!disposed&&!foreign){notice=error instanceof Error?error.message:String(error);render();}});
  const state=()=>{
    const doc=source?xmlDocument(source,selected):null;
    return {id:"xml-worlds",ready:owned()&&ready,framed,foreign,selected,view,focus,isolated,notice,modelCount:api.query({type:"model"}).length,records:doc?.objects.map(o=>({index:o.record.index,name:o.record.name,action:o.record.action,hostAction:o.hostAction,resolution:o.resolution,rendered:xmlRenderable(doc,o,view),mass:o.record.mass}))??[],camera:{position:host.camera.position.toArray(),target:host.orbitTarget.toArray(),near:host.camera.near}};
  };
  render();return {state,advanceTime:()=>state(),dispose:()=>{if(disposed)return;disposed=true;abort.abort();unsubscribe();stopFrames();window.removeEventListener("resize",resize);host.cancelCameraMove();host.setOrbitEnabled(previous.orbit);host.camera.near=previous.near;host.camera.updateProjectionMatrix();document.title=previous.title;surface.remove();}};
}
