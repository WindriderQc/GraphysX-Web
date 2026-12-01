import {BoxGeometry} from 'three';

export const SELECTOR_SKIES = [
  {id:'clearblue',name:'ClearBlue',label:'Clear Blue'},
  {id:'skyx',name:'SkyX',label:'SkyX'},
  {id:'clearnight',name:'ClearNight',label:'Clear Night'},
  {id:'lostvalley',name:'LostValley',label:'Lost Valley'},
  {id:'winter',name:'Winter',label:'Winter'},
];
export const SELECTOR_FACES = ['left','right','up','down','front','back'];

/** Match archiveSkyboxUrls and its two polar rotations without rewriting source pixels. */
export function selectorIcon(sky) {
  const g=new BoxGeometry(50,50,50),uv=g.getAttribute('uv');
  for(const {start,count,materialIndex}of g.groups){
    if(materialIndex!==2&&materialIndex!==3)continue;
    const indices=new Set(Array.from(g.index.array.slice(start,start+count)));
    for(const index of indices){const u=uv.getX(index),v=uv.getY(index);uv.setXY(index,...(materialIndex===2?[1-v,u]:[v,1-u]));}
  }
  const result={
    source:'CLSkybox::CreateBox(50,50,50,true)',
    sourceBounds:{min:[-25,-25,-25],max:[25,25,25],size:[50,50,50]},origin:'preserved',
    catalog:{label:`Ciel ${sky.label} · cube C++`,category:'archive-prop'},
    provenance:{archiveSource:'Yanik C++ BCKUP/CubXSolution/CLSkybox.cpp',adaptation:'Generated v2 box; Three directional slots and polar UV rotations match the existing TV3D sky adapter.'},
    meshes:[{name:`SkyboxCubeIcon · ${sky.name}`,positions:Array.from(g.getAttribute('position').array),normals:Array.from(g.getAttribute('normal').array),uvs:Array.from(uv.array),indices:Array.from(g.index.array),groups:g.groups,
      materials:SELECTOR_FACES.map(face=>({name:`${sky.name} · ${face}`,textureUrl:`/assets/sky/${sky.id}/${face}.jpg`,specular:[0,0,0],specularPower:0}))}],
  };
  g.dispose();return result;
}
