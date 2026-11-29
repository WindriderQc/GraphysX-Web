import assert from 'node:assert/strict';
import test from 'node:test';
import {connect} from 'node:net';
import {once} from 'node:events';
import {startReplayServer} from '../world-service/replay.mjs';
import {parseRecording} from '../world-service/recording.mjs';

const recording=()=>parseRecording(JSON.stringify({kind:'hello',format:'graphysx-world-stream/v1',tickHz:60,tick:0,document:{schema:'graphysx.agent-world/v2',id:'shutdown-test',entities:[]},ids:{}})+'\n');

test('replay shutdown drains a pipelined spectator request instead of admitting a new endless stream',async()=>{
 const replay=await startReplayServer({recording:recording(),realtime:false}),url=new URL(replay.url),client=connect(Number(url.port),url.hostname);let shutdown,timer,bytes='';
 client.on('data',data=>bytes+=data);client.on('error',()=>{});
 try{
  await once(client,'connect');
  const disconnected=once(client,'close'),closed=once(replay.server,'close');
  // Simulate an operator requesting shutdown while HTTP requests have already
  // arrived on a keep-alive socket. A second pipelined request still gets parsed.
  replay.server.prependListener('request',()=>{shutdown??=replay.close();});
  client.write('GET /healthz HTTP/1.1\r\nHost: localhost\r\n\r\nGET /spectate HTTP/1.1\r\nHost: localhost\r\n\r\n');
  await Promise.race([Promise.all([closed,disconnected]),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Replay shutdown retained a queued spectator stream')),2000);})]);
  await shutdown;assert.match(bytes,/HTTP\/1\.1 503/);assert.ok(!bytes.includes('event: hello'),'Shutdown must not admit a fresh SSE spectator');assert.equal(replay.spectatorCount,0);
 }finally{clearTimeout(timer);client.destroy();replay.server.closeAllConnections();await replay.close();}
});

test('replay shutdown is idempotent and closes an existing spectator',async()=>{
 const replay=await startReplayServer({recording:recording(),realtime:false});let reader;
 try{
  const response=await fetch(replay.url+'/spectate');reader=response.body.getReader();assert.equal(response.status,200);assert.ok((await reader.read()).value.length>0);assert.equal(replay.spectatorCount,1);
  const first=replay.close(),second=replay.close();await Promise.all([first,second]);assert.equal(replay.server.listening,false);assert.equal(replay.spectatorCount,0);assert.equal((await reader.read()).done,true);
 }finally{await reader?.cancel();replay.server.closeAllConnections();await replay.close();}
});
