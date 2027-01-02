import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const canonicalText=s=>s.replace(/\r\n/g,'\n');
export const sha=s=>createHash('sha256').update(s).digest('hex');

export function parseCensus(text){
 let section='';const rows=[];
 for(const [index,line] of canonicalText(text).split('\n').entries()){
  if(line.startsWith('## '))section=line.slice(3);
  const cells=line.split('|').slice(1,-1).map(s=>s.trim());
  if(cells.length!==4||!/^`(?:RESTORED|PARTIAL)`$/.test(cells[2]))continue;
  rows.push({name:cells[0],section,line:index+1,evidence:cells[1],datedStatus:cells[2].replaceAll('`',''),datedFinding:cells[3]});
 }
 return rows;
}

export function renderCensus(census){
 const linked=census.records.filter(r=>r.destinations.length).length;
 const out=['# Les 54 fiches historiques, rapprochées du produit actuel','',`Rapprochement du ${census.reviewed}. **${linked} fiches ont une destination ou un sous-ensemble actuel ; ${54-linked} restent sans accès produit établi.** Ces nombres mesurent des liens documentés, pas une restauration complète ni 54 réceptions navigateur.`,
 '', 'Le recensement du 18 juillet est conservé dans une fixture et identifié par empreinte. Ses anciens états ne sont jamais réutilisés comme note d’achèvement. Les écrans, les jeux et les maquettes restent des catégories distinctes ; les alias ne créent pas de scènes supplémentaires.',
 '', 'Chaque destination de catalogue donne son vrai identifiant et son entrée dans l’interface. Un identifiant de catalogue n’est pas une URL `?scene=`. Les routes directes sont indiquées uniquement lorsqu’elles existent.',
 '', 'Les contrôles liés sont des points d’entrée reproductibles ; leur présence ne signifie pas qu’ils ont tous été exécutés sur cette révision. Les résultats de chaque livraison restent dans la PR et les reçus de qualification. Aucune ligne n’autorise une suppression de l’archive.', ''];
 for(const r of census.records){
  out.push(`<a id="${r.id}"></a>`,`## ${r.number}. ${r.name}`,'',`Source : ${r.original.section}, ligne ${r.original.line} du recensement. État daté : \`${r.original.datedStatus}\`.`,
   '',`**Aujourd’hui : ${r.disposition==='source-only'?'sources ou ancien aperçu seulement':'destination actuelle, avec limites explicites'}.** ${r.current}`,'');
  if(r.destinations.length)for(const d of r.destinations)out.push(`- ${d.entry} — ${d.kind==='route'?`[${d.id}](https://graphysx.specialblend.ca/${d.id})`:`\`${d.id}\``} ; [branchement](../${d.file}).`);
  else out.push('- Aucun accès produit exact établi : ne pas confondre les données/aperçus conservés avec un monde v2 livré.');
  out.push('',`À poursuivre : ${r.remaining}`,'',`Implémentation / données : ${r.implementation.map(f=>`[${f}](../${f})`).join(', ')}.`,
   '',`Contrôles liés : ${r.verification.length?r.verification.map(f=>`[${path.basename(f)}](../${f})`).join(', '):'aucune réception du portage actuel ; à ajouter lors de son intégration'}.`,'');
 }
 return out.join('\n').trimEnd()+'\n';
}

export function renderBacklog(census) {
 const mapped = census.records.filter(record => record.destinations.length).length;
 const cell = value => value.replaceAll('|', '\\|');
 const out = [
  '# Tout le travail restant sur la reprise GraphysX',
  '',
  `État du ${census.reviewed}, après la [passe sur les huit chantiers](REVIVAL_STATUS.md#passe-sur-les-huit-chantiers-du-15-décembre-2026). **${mapped}/${census.records.length} fiches historiques ont une destination actuelle.** Chaque fiche garde les écarts de fidélité, les recherches ou les validations encore ouverts. Le nombre de fiches reliées mesure la couverture du catalogue. Pour les sources, les accès et les contrôles, consulter le [recensement complet](REVIVAL_CENSUS.md).`,
  '',
  '## Chantiers après BallZ2015',
  '',
 ];
 for (const {title, work, references} of census.backlog) {
  out.push(`### ${title}`, '', `${work} ${references.map(file => `[${file}](${file})`).join(' · ')}`, '');
 }
 out.push('## Travail restant dans les 54 fiches', '',
  '| Fiche source | Reste à faire ou à qualifier |', '| --- | --- |');
 for (const {id, number, name, remaining} of census.records) {
  out.push(`| [${number}. ${cell(name)}](REVIVAL_CENSUS.md#${id}) | ${cell(remaining)} |`);
 }
 return out.join('\n') + '\n';
}

export async function auditCensus(census,{archive}={}){
 assert.equal(census.schema,'graphysx.revival-census/v1');assert.equal(census.records.length,54);
 const snapshot=canonicalText(await fs.readFile(path.join(root,census.source.snapshot),'utf8'));
 assert.equal(sha(snapshot),census.source.canonicalSha256,'Census snapshot changed');
 const originals=parseCensus(snapshot);assert.equal(originals.length,54);assert.equal(new Set(originals.map(r=>r.name)).size,54);
 assert.ok(census.backlog.length > 0, 'An actionable backlog must accompany the source records');
 for (const {title, work, references} of census.backlog) {
  assert.ok(title.trim() && work.trim() && references.length);
  for (const file of references) {
   assert.ok(/^[\w-]+\.md$/.test(file), file);
   await fs.access(path.join(root, 'docs', file));
  }
 }
 for(const [i,r] of census.records.entries()){
  assert.equal(r.number,i+1);assert.equal(r.id,'archive-census-'+String(i+1).padStart(2,'0'));assert.equal(r.name,originals[i].name);assert.deepEqual(r.original,originals[i]);
  assert.ok(['mapped-current','source-only'].includes(r.disposition));assert.equal(r.disposition==='mapped-current',r.destinations.length>0);assert.ok(r.current&&r.remaining&&r.implementation.length);
  for(const f of [...r.implementation,...r.verification]){assert.ok(!path.isAbsolute(f)&&!f.includes('..'),f);await fs.access(path.join(root,f));}
  for(const d of r.destinations){
   assert.ok(['route','shelf-scene','game','workflow'].includes(d.kind));assert.ok(d.entry&&d.id&&d.token);assert.ok((await fs.readFile(path.join(root,d.file),'utf8')).includes(d.token),r.name+' has an unregistered destination');
   if(d.kind==='route')assert.ok(d.id==='?intro=0'||d.id==='?library=local'||d.id==='math-lab.html'||/^\?app=(cubx|impreza|flightx|maison|playground|dominus|tracks|ring-field|ballz18|impact|harbor|fronde|decale|duo|rebond|sillage|zombiekiller|sky-selector|car-selector|blender-level1|spline-flight|gate-studies|device-lab|native-games)$/.test(d.id)||/^\?app=xml-worlds(?:&world=(myworld|myworld-copy|testworld))?$/.test(d.id));
   else assert.ok(!d.id.startsWith('?scene='),'Catalogue ids must not masquerade as stored documents');
  }
 }
 if(archive){const live=await fs.readFile(path.join(archive,'ARCHIVE_SCENE_CENSUS.md'));assert.equal(sha(live),census.source.originalSha256,'Live archive census bytes differ');assert.deepEqual(parseCensus(live.toString('utf8')),originals);}
 return {records:54,mapped:census.records.filter(r=>r.destinations.length).length,sourceOnly:census.records.filter(r=>!r.destinations.length).length};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const census=JSON.parse(await fs.readFile(path.join(root,'docs/revival-census.json'),'utf8'));
 const archive=process.argv.find(a=>a.startsWith('--archive='))?.slice(10),result=await auditCensus(census,{archive});
 for (const [name, report] of [['REVIVAL_CENSUS.md', renderCensus(census)], ['REVIVAL_BACKLOG.md', renderBacklog(census)]]) {
  const file = path.join(root, 'docs', name);
  if (process.argv.includes('--write')) await fs.writeFile(file, report);
  else assert.equal(canonicalText(await fs.readFile(file, 'utf8')), report, `${name}: run node scripts/audit-revival-census.mjs --write`);
 }
 console.log(JSON.stringify(result));
}
