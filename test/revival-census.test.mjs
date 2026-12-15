import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {auditCensus,renderBacklog,renderCensus,canonicalText} from '../scripts/audit-revival-census.mjs';
const read=f=>fs.readFile(new URL('../'+f,import.meta.url),'utf8');
test('all 54 dated source records retain their identity and map only to registered current destinations',async()=>{
 const census=JSON.parse(await read('docs/revival-census.json'));
 const result=await auditCensus(census);assert.equal(result.mapped+result.sourceOnly,54);
 assert.ok(census.records.every(r=>r.remaining.trim().length>0),'Every linked subset retains explicit remaining fidelity work');
 const lab=census.records.find(r=>r.number===20);assert.equal(lab.disposition,'mapped-current');assert.match(lab.remaining,/physique|matériel/);assert.match(lab.current,/simulation/);
 assert.equal(canonicalText(await read('docs/REVIVAL_CENSUS.md')),renderCensus(census));
 const backlog=canonicalText(await read('docs/REVIVAL_BACKLOG.md'));
 assert.equal(backlog,renderBacklog(census));
 assert.deepEqual([...backlog.matchAll(/REVIVAL_CENSUS\.md#(archive-census-\d{2})/g)].map(match=>match[1]),census.records.map(r=>r.id));
 const changed=structuredClone(census);changed.records.pop();await assert.rejects(auditCensus(changed));
 const dead=structuredClone(census);dead.records[0].destinations[0].token='nonexistent-census-destination';await assert.rejects(auditCensus(dead));
});
