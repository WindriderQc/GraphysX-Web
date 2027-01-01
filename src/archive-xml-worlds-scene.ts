import type {AgentWorldCommand,AgentWorldDefinition,AgentWorldEntityDefinition,AgentWorldVector3} from "./agent-world-runtime";
export const XML_WORLDS_SOURCE = "/assets/ports/archive-xml-worlds-v2.json";
export const XML_WORLDS_ID = "archive-xml-worlds";
export const DOMINUS_WORLD_ID = "archive-dominus";
export const supportsXmlPositions = (id?: string) => id === XML_WORLDS_ID || id === DOMINUS_WORLD_ID;
export const XML_DOMINUS_BUSH_TAG = "xml-dominus-bush-alternative";
const DOMINUS_BUSH_URL = "/assets/ports/archive-xml-dominus-bush-v1.json";
const DOMINUS_BUSH_SHA256 = "373fb0495df59489fb913b45241fd814c8f5ead98fdf165e3f32c345e964ba79";
export type XmlWorldId = "myworld" | "myworld-copy" | "testworld";
export type XmlWorldView = "source" | "repaired" | "dominus";
export type XmlOriginalRecord = {index:number;type:number;action:string;name:string;enabled:boolean;mass:number;meshControlled:boolean;newtonMaterial:number;position:number[];rotation:number[];scale:number[];pathToMesh:string;textureName:string};
export type XmlObject = {record:XmlOriginalRecord;resolution:string;hostAction?:string;modelId?:string;repairModelId?:string;duplicateTargetIndex?:number};
export type XmlDocument = {id:XmlWorldId;label:string;source:string;sha256:string;sourceBytes:number;sourceXmlBase64:string;actions:Record<string,string>;objects:XmlObject[]};
export type XmlModel = {id:string;label:string;url:string;assetId?:string;alphaTest?:number;source:string;sha256:string;vertices:number;triangles:number;coordinateMode:"web-origin";nativeBounds:{min:number[];max:number[];size:number[]}};
export type XmlWorldsSource = {schema:string;documents:XmlDocument[];models:XmlModel[];primitiveTexture:{id:"two-way";url:string};evidence:{faithful:string[];adapted:string[];unestablished:string[]}};
const vec = (n:number[]) => n as AgentWorldVector3;
const reflect = (n:number[]) => vec([n[0],n[1],-n[2]]);
// The generic sphere uses fewer latitude rows. Keep the archived 24x24 request
// and its actual equator/radius through ordinary inline-mesh vocabulary.
function sourceSphere(radius:number){
  const positions:number[]=[],normals:number[]=[],uvs:number[]=[],indices:number[]=[],segments=24;
  for(let row=0;row<=segments;row++)for(let col=0;col<=segments;col++){
    const u=col/segments,v=row/segments,theta=v*Math.PI,phi=u*Math.PI*2,n=[-Math.cos(phi)*Math.sin(theta),Math.cos(theta),Math.sin(phi)*Math.sin(theta)];
    positions.push(...n.map(x=>x*radius));normals.push(...n);uvs.push(u,1-v);
  }
  for(let row=0;row<segments;row++)for(let col=0;col<segments;col++){
    const a=row*(segments+1)+col+1,b=a-1,c=b+segments+1,d=c+1;
    if(row!==0)indices.push(a,b,d);if(row!==segments-1)indices.push(b,c,d);
  }
  return {positions,normals,uvs,indices};
}
export const xmlObjectId = (id:string,index:number) => `xml-${id}-object-${index}`;

/** SceneBuilder::Serialize refreshes Pos on the existing records, in list order.
 * Keep the document's own action table and name collisions, including the three Bushx1 rows.
 */
function xmlPositionTemplate(xml: string, replacements?: AgentWorldVector3[]) {
  const positions: AgentWorldVector3[] = [];
  const blocks = /<Pos\b[^>]*\/>|<Pos>[\s\S]*?<\/Pos>/g;
  const template = xml.replace(blocks, block => {
    const position: AgentWorldVector3 = [0, 0, 0];
    let axis = 0;
    const output = block.replace(/([xyz]="|<[xyz]>)([^"<]+)(?="|<)/g, (field, prefix, value) => {
      const number = Number(value);
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(value) || !Number.isFinite(number) || Math.abs(number) > 10000) {
        throw Error("Position XML invalide ou hors des limites du Studio.");
      }
      position[axis] = number;
      const replacement = replacements?.[positions.length]?.[axis];
      axis++;
      if (replacement === undefined) return prefix;
      return replacement === number ? field : prefix + replacement;
    });
    if (axis !== 3) throw Error("Position XML incomplète.");
    positions.push(position);
    return output;
  });
  return { template, positions };
}

export type XmlPositionDocument = Pick<XmlDocument, "label" | "sourceXmlBase64"> & {
  id: XmlWorldId | "object-library";
  objects: { record: XmlOriginalRecord; port?: boolean }[];
};

export function activeXmlDocument(source: XmlWorldsSource, definition: AgentWorldDefinition): XmlDocument {
  const tags = definition.entities.find(e => e.id === "xml-selection")?.tags;
  const id = tags?.find(tag => tag.startsWith("xml-world:"))?.slice(10);
  const doc = source.documents.find(d => d.id === id);
  if (!doc || definition.id !== XML_WORLDS_ID) throw Error("Choisis une composition XML avant de modifier ses positions.");
  return doc;
}

function xmlRecords(doc: XmlPositionDocument, definition: AgentWorldDefinition) {
  const entities = new Map(definition.entities.map(e => [e.id, e]));
  const library = doc.id === "object-library";
  if (definition.id !== (library ? DOMINUS_WORLD_ID : XML_WORLDS_ID)) throw Error("La composition source est absente.");
  return doc.objects.map(({ record, port }) => {
    const parent = library ? (port ? "dominus-source" : "dominus-library") : "xml-" + doc.id;
    const id = library ? "dominus-source-" + record.name.toLowerCase() : xmlObjectId(doc.id, record.index);
    const entity = entities.get(id);
    if (!entities.has(parent) || !entity || entity.parentId !== parent || !sourceRecordTags(record).every(tag => entity.tags?.includes(tag))) {
      throw Error("Le pivot d’origine de " + record.name + " est absent ou déplacé dans la hiérarchie.");
    }
    return entity;
  });
}

function sourceXml(doc: XmlPositionDocument): string {
  return new TextDecoder().decode(Uint8Array.from(atob(doc.sourceXmlBase64), c => c.charCodeAt(0)));
}

export function exportXmlPositions(doc: XmlPositionDocument, definition: AgentWorldDefinition): string {
  const rows = xmlRecords(doc, definition);
  const positions = rows.map(row => reflect(row.transform?.position ?? [0, 0, 0]));
  const result = xmlPositionTemplate(sourceXml(doc), positions);
  if (result.positions.length !== rows.length) throw Error("Nombre de positions XML inattendu.");
  return result.template;
}

export function importXmlPositions(doc: XmlPositionDocument, definition: AgentWorldDefinition, xml: string): AgentWorldCommand[] {
  const rows = xmlRecords(doc, definition);
  const original = xmlPositionTemplate(sourceXml(doc).replace(/\r\n/g, "\n"));
  const edited = xmlPositionTemplate(xml.replace(/\r\n/g, "\n"));
  if (edited.template !== original.template || edited.positions.length !== rows.length) {
    throw Error("Choisis le XML de " + doc.label + " avec seulement les positions modifiées.");
  }
  const commands: AgentWorldCommand[] = [];
  rows.forEach((row, index) => {
    const position = reflect(edited.positions[index]);
    if (!position.every((value, axis) => value === (row.transform?.position?.[axis] ?? 0))) {
      commands.push({ op: "update", id: row.id!, patch: { transform: { position } } });
    }
  });
  return commands;
}
export const xmlDocument = (source:XmlWorldsSource,id:string) => {const d=source.documents.find(d=>d.id===id);if(!d)throw Error("Unknown XML composition");return d;};
export function xmlHasDominusBush(doc: XmlDocument, object: XmlObject): boolean {
  if (doc.id !== "testworld") return false;
  const target = doc.objects.find(candidate => candidate.record.index === (object.duplicateTargetIndex ?? object.record.index));
  return target?.record.pathToMesh.toLowerCase().split(/[\\/]+/).at(-1) === "bush1.x";
}
const bushAlternativeId = (doc: XmlDocument, object: XmlObject) => xmlObjectId(doc.id, object.record.index) + "-dominus-bush";
export const xmlRenderable = (doc: XmlDocument, object: XmlObject, view: XmlWorldView) =>
  object.record.enabled && (object.resolution === "source-primitive" || Boolean(object.modelId)
    || (view === "repaired" && Boolean(object.repairModelId)) || (view === "dominus" && xmlHasDominusBush(doc, object)));

// Ordinary v2 tags retain the complete source record through Studio/JSON saves.
// Bounded chunks respect both the server's 128-character strings and runtime's 32 tags.
export function sourceRecordTags(record:XmlOriginalRecord):string[]{
  const bytes=new TextEncoder().encode(JSON.stringify(record));
  const encoded=btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(""));
  const chunks=encoded.match(/.{1,96}/g)??[];
  if(chunks.length>24)throw Error("Archived record exceeds its metadata budget");
  return chunks.map((chunk,i)=>`xml-record:${i}/${chunks.length}:${chunk}`);
}
export function readXmlSourceRecord(entity:{tags?:string[]}):XmlOriginalRecord|null{
  const chunks=(entity.tags??[]).filter(t=>t.startsWith("xml-record:")).map(t=>{const m=t.match(/^xml-record:(\d+)\/(\d+):(.+)$/);if(!m)throw Error("Malformed XML source metadata");return {index:Number(m[1]),count:Number(m[2]),value:m[3]};}).sort((a,b)=>a.index-b.index);
  if(!chunks.length)return null;
  if(chunks.some((c,i)=>c.index!==i||c.count!==chunks.length))throw Error("Incomplete XML source metadata");
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(chunks.map(c=>c.value).join("")),c=>c.charCodeAt(0)))) as XmlOriginalRecord;
}

export function xmlPrimitive(r:XmlOriginalRecord,id:string,parentId:string,textureId:string):AgentWorldEntityDefinition{
    const base={id,parentId,label:r.name+" · géométrie source",material:{color:"#ffffff",texture:{id:textureId}},tags:["archive","xml-source-visual"],transform:{rotationDegrees:vec([0,0,["PHYSICSCYLINDER","PHYSICCONE"].includes(r.action)?-90:0])}};
    if(r.action==="PHYSICCUBE")return {...base,type:"box",geometry:{width:r.scale[0],height:r.scale[1],depth:r.scale[2]}};
    if(r.action==="PHYSICSPHERE")return {...base,type:"mesh",mesh:sourceSphere(r.scale[0])};
    if(r.action==="PHYSICSCYLINDER"||r.action==="PHYSICCONE")return {...base,type:r.action==="PHYSICCONE"?"cone":"cylinder",geometry:{radius:r.scale[0],height:r.scale[1],radialSegments:12}};
    throw Error("Unknown primitive "+r.action);
}

function visual(source:XmlWorldsSource,doc:XmlDocument,object:XmlObject):AgentWorldEntityDefinition|null{
  const r=object.record,id=xmlObjectId(doc.id,r.index),parentId="xml-"+doc.id;
  if(object.resolution==="source-primitive"){
    return xmlPrimitive(r,id,parentId,source.primitiveTexture.id);
  }
  const modelId=object.modelId??object.repairModelId;if(!modelId)return null;
  const model=source.models.find(m=>m.id===modelId);if(!model)throw Error("Missing XML source model");
  if(model.coordinateMode!=="web-origin")throw Error("XML models must preserve their native pivot");
  return {id,parentId,type:"model",label:r.name,visible:!object.repairModelId,
    asset:{url:model.url,format:"graphysx-mesh-json",...(model.assetId?{id:model.assetId}:{}),...(model.alphaTest?{alphaTest:model.alphaTest}:{})},
    tags:["archive",object.repairModelId?"adapted:xml-path-repair":"xml-source-visual","xml-model:"+model.id]};
}

export function buildXmlWorlds(source:XmlWorldsSource,selected:XmlWorldId="myworld-copy",view:XmlWorldView="source"):AgentWorldDefinition{
  if(source.schema!=="graphysx.archive-xml-worlds/v1"||source.documents.length!==3)throw Error("Unknown XML source manifest");xmlDocument(source,selected);
  const entities:AgentWorldEntityDefinition[]=[
    {id:"xml-selection",type:"group",label:"Vue des compositions XML",tags:["archive","xml-world:"+selected,"xml-view:"+view,"xml-focus:all","xml-isolated:false"]},
    {id:"xml-fill",type:"ambient-light",label:"Lumière de visite",intensity:1.1,material:{color:"#ffffff"}},
    {id:"xml-key",type:"directional-light",label:"Lumière d’inspection",intensity:2.2,material:{color:"#ffffff"},transform:{position:[25,40,30]}},
  ];
  for(const doc of source.documents){
    entities.push({id:"xml-"+doc.id,type:"group",label:doc.label+" · composition enregistrée",visible:doc.id===selected,tags:["archive","xml-document:"+doc.id,"source-sha256:"+doc.sha256,"source-units-preserved"]});
    for(const object of doc.objects){const r=object.record,isPrimitive=object.resolution==="source-primitive",shape=visual(source,doc,object);
      if(r.rotation.some(n=>n!==0))throw Error("The pinned XML compositions have zero source rotations");
      const duplicateTags=object.duplicateTargetIndex===undefined?[]:[`xml-duplicate-of:${xmlObjectId(doc.id,object.duplicateTargetIndex)}`];
      const label = object.duplicateTargetIndex === undefined ? r.name : r.name + " · copie " + (r.index - object.duplicateTargetIndex);
      entities.push({...shape,id:xmlObjectId(doc.id,r.index),type:shape?.type??"group",parentId:"xml-"+doc.id,label,visible:r.enabled&&(!object.repairModelId||view==="repaired"),
        transform:{position:reflect(r.position),rotationDegrees:shape?.transform?.rotationDegrees??[0,0,0],scale:isPrimitive?[1,1,1]:vec(r.scale)},
        tags:["archive","xml-object","xml-world:"+doc.id,"xml-index:"+r.index,"xml-resolution:"+object.resolution,...duplicateTags,...shape?.tags??[],...sourceRecordTags(r)]});
      if (xmlHasDominusBush(doc, object)) {
        entities.push({
          id: bushAlternativeId(doc, object), parentId: xmlObjectId(doc.id, r.index),
          type: "model", label: label + " · variante Dominus", visible: view === "dominus",
          asset: { url: DOMINUS_BUSH_URL, format: "graphysx-mesh-json", colorKey: "#ff00ff", colorKeyTolerance: .04, alphaTest: .04 },
          tags: ["archive", XML_DOMINUS_BUSH_TAG, "source-sha256:" + DOMINUS_BUSH_SHA256],
        });
      }
    }
  }
  return {schema:"graphysx.agent-world/v2",id:XML_WORLDS_ID,label:"MyWorld · MyWorld Copy · TestWorld",environment:{background:"#162b3b",ground:{visible:false,size:1000,color:"#223a49",grid:false,gridColor:"#45606d"},envelope:{cameraFar:10000,fogNear:2000,fogFar:8000}},entities};
}

export function xmlViewCommands(source:XmlWorldsSource,definition:AgentWorldDefinition,id:XmlWorldId,view:XmlWorldView,focus:number|null=null,isolated=false):AgentWorldCommand[]{
  const current=xmlDocument(source,id);if(focus!==null&&!current.objects.some(o=>o.record.index===focus))throw Error("Unknown source record");
  const control=definition.entities.find(e=>e.id==="xml-selection"),tags=control?.tags??[];
  const commands:AgentWorldCommand[]=[{op:"update",id:"xml-selection",patch:{tags:[...tags.filter(t=>!/^xml-(?:world|view|focus|isolated):/.test(t)),"xml-world:"+id,"xml-view:"+view,"xml-focus:"+(focus??"all"),"xml-isolated:"+isolated]}}];
  for(const doc of source.documents){commands.push({op:"update",id:"xml-"+doc.id,patch:{visible:doc.id===id}});
    for(const object of doc.objects){const r=object.record;commands.push({op:"update",id:xmlObjectId(doc.id,r.index),patch:{visible:r.enabled&&(!object.repairModelId||view==="repaired")&&(!isolated||doc.id!==id||r.index===focus)}});
      if (xmlHasDominusBush(doc, object) && definition.entities.some(entity => entity.id === bushAlternativeId(doc, object))) {
        commands.push({ op: "update", id: bushAlternativeId(doc, object), patch: { visible: view === "dominus" } });
      }
    }
  }
  return commands;
}
