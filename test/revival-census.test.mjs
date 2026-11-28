import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {auditCensus,renderCensus,canonicalText} from '../scripts/audit-revival-census.mjs';
const read=f=>fs.readFile(new URL('../'+f,import.meta.url),'utf8');
test('all 54 dated source records retain their identity and map only to registered current destinations',async()=>{
 const census=JSON.parse(await read('docs/revival-census.json'));
 const result=await auditCensus(census);assert.equal(result.mapped+result.sourceOnly,54);
 assert.ok(result.sourceOnly>0,'Unported content remains explicit');
 assert.equal(canonicalText(await read('docs/REVIVAL_CENSUS.md')),renderCensus(census));
 const changed=structuredClone(census);changed.records.pop();await assert.rejects(auditCensus(changed));
 const dead=structuredClone(census);dead.records[0].destinations[0].token='nonexistent-census-destination';await assert.rejects(auditCensus(dead));
});
