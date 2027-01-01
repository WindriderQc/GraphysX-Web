// Read-only native inputs. Every generated file stays in this product checkout.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {SELECTOR_SKIES,SELECTOR_FACES,selectorIcon} from './selector-source.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),check=process.argv.includes('--check');
const hash=b=>createHash('sha256').update(b).digest('hex'),canonical=b=>Buffer.from(b.toString('utf8').replace(/\r\n/g,'\n'));
const evidence=JSON.parse(await fs.readFile(path.join(root,'scripts/fixtures/selectors-sources.json'),'utf8'));
for(const asset of evidence.assets){let b=await fs.readFile(path.join(root,'public',asset.url));if(asset.hashEncoding==='git-lf')b=canonical(b);if(b.length!==asset.bytes||hash(b)!==asset.sha256)throw Error('Selector asset drift: '+asset.url);}
if(process.argv.includes('--audit-source')){
 const archive=process.env.GRAPHYSX_ARCHIVE_ROOT??'C:/Users/Yanik/codes/GraphysX';
 for(const pin of evidence.sourceFiles){const b=await fs.readFile(path.join(archive,pin.path));if(b.length!==pin.bytes||hash(b)!==pin.sha256)throw Error('Native selector source drift: '+pin.path);}
}
const heightFile=path.join(root,'scripts/fixtures/selectors-height.json');
if(process.argv.includes('--recover-height')){
 if(check)throw Error('--recover-height cannot be used with --check');
 const code=`from PIL import Image\nimport sys,json,hashlib,base64\nim=Image.open(sys.argv[1]).convert('RGB')\nw,h=im.size\ns=129\np=im.load()\nvalues=bytes(round(sum(p[round(x*(w-1)/(s-1)),round((s-1-z)*(h-1)/(s-1))])/3) for z in range(s) for x in range(s))\nprint(json.dumps({'schema':'graphysx.selector-height/v1','width':w,'height':h,'samples':s,'decodedRgbSha256':hashlib.sha256(im.tobytes()).hexdigest(),'encodedHeights':base64.b64encode(values).decode(),'sampling':'Nearest source pixels, luminance mean rounded to 8 bits; rows reversed at the native +Z to web -Z boundary.'}))`;
 const value=JSON.parse(execFileSync('python',['-c',code,path.join(root,'public/assets/selectors/car/height.jpg')],{encoding:'utf8',maxBuffer:2*1024*1024}));
 value.imageSha256=hash(await fs.readFile(path.join(root,'public/assets/selectors/car/height.jpg')));await fs.writeFile(heightFile,JSON.stringify(value,null,2)+'\n');
}
const height=JSON.parse(await fs.readFile(heightFile,'utf8'));
if(height.imageSha256!==hash(await fs.readFile(path.join(root,'public/assets/selectors/car/height.jpg')))||Buffer.from(height.encodedHeights,'base64').length!==height.samples**2)throw Error('Selector height fixture drift');
// The published selector snapshot uses the original vehicle manifest.
const impreza=JSON.parse(await fs.readFile(path.join(root,'public/assets/ports/impreza/manifest.json'),'utf8'));
const skies=SELECTOR_SKIES.map((sky,index)=>({...sky,icon:{id:`archive-selector-sky-${sky.id}`,url:`/assets/ports/archive-selector-sky-${sky.id}.json`},sourcePosition:[Math.cos(index*2*Math.PI/5)*125,0,Math.sin(index*2*Math.PI/5)*125],faces:SELECTOR_FACES.map(face=>`/assets/sky/${sky.id}/${face}.jpg`)}));
const payload={schema:'graphysx.archive-selectors/v1',sourceFiles:evidence.sourceFiles,assets:evidence.assets,skies,
  sky:{iconSize:50,rotationDegreesPerSecond:50,camera:{position:[150,200,500],target:[0,0,0],fov:45,near:.1,far:1000},panorama:{position:[1000,5,0],target:[0,3,0],aim:[10,0,10],radius:500,degreesPerSourceFrame:.1}},
  car:{models:Object.fromEntries(['chassis','leftWheel','rightWheel'].map(k=>[k,impreza.models[k]])),vehicle:{...impreza.vehicle,source:'Yanik C++ BCKUP/CubXSolution/Vehicule.cpp'},spawn:[30,100.2,0],quantity:1,selectionCallback:'empty',
    terrain:{heightmap:'/assets/selectors/car/height.jpg',texture:'/assets/selectors/car/ground.jpg',size:100,sourceOrigin:[-50,0,-50],heightScale:22,...height},
    water:{height:2,extent:[-2048,-2048,2048,2048],distortionTexture:'/assets/selectors/car/distortiontexture.dds',repeat:[16,16],amplitude:150,clipOffset:.75,bumpSpeed:[.5,.5]},
    camera:{position:[75,100,50],target:[0,0,0],fov:45,near:.1,far:1000}},
  faithful:['Five source sky names/order, 50-unit icons, 125-unit ring and 50 degrees/s spin.','Click stops rotation, zooms to the cube, selects its panorama and resumes rotation.','One Impreza, original TVM chassis/four wheel geometry, textures, source terrain/ground/DDS and source camera/drop references.','Water.cpp specifies two optical passes, a 4096-unit floor at Y=2, 16x16 DDS repeats, amplitude 150, a +0.75 plane offset and a (0.5,0.5) bump speed.','Car MeshClickedAction is empty in C++; inspection and Studio access do not pretend it committed a vehicle selection.'],
  adapted:['Existing TV3D directional/polar mapping is retained. LostValley uses the earlier compass-corrected JPEG export, not the misleading compass-literal aliases; original BMPs are hash-pinned.','TV3D ChaseCamera speed 2 approaches the icon until its bounding box is reached. CubXSolution accumulates .1 degrees/frame, normalized to 60 frames/s on the Web. Responsive framing, reduced motion and pointer interruption are current UX.','Terrain uses a 129x129 sampled grid and the prior web 22-unit vertical presentation; TV3D GenerateTerrain precision/height interpretation is not certified.','Car uses the existing Rapier vehicle adapter and a reversible +400Y presentation lift. A settled preview is current; replay restores the native 100.2-unit drop.','The native DDS feeds a wrapped luminance-to-normal reconstruction and separately clipped WebGL reflection/refraction views. Shader mixing, mip filtering and capture cadence are Web adaptations. The 2000-unit Web water remains a selectable comparison.','The selected sky belongs to the v2 document. Passing it to the garage is an explicit URL/scene choice, never a global sky preference.'],
  remaining:['Pixel-level water shader parity and Newton suspension/render parity.','Exact SDK GenerateTerrain sampling/height scale and original mesh-click vehicle confirmation were not established; the latter callback is empty.']};
const outputs=new Map(skies.map(sky=>[`public${sky.icon.url}`,selectorIcon(sky)]));outputs.set('public/assets/ports/archive-selectors-v2.json',payload);
for(const [file,data]of outputs){const target=path.join(root,file),text=JSON.stringify(data,null,2)+'\n';if(check){if((await fs.readFile(target,'utf8')).replace(/\r\n/g,'\n')!==text)throw Error('Regenerate selector output: '+file);}else{await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,text);}}
console.log(JSON.stringify({passed:true,sourcePins:evidence.sourceFiles.length,assetPins:evidence.assets.length,skies:5,icons:5,cars:1,heightSamples:height.samples,check}));
