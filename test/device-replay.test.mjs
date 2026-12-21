import test from "node:test";
import assert from "node:assert/strict";
import {build} from "vite";
const result = await build({configFile:false,logLevel:"silent",build:{
  write:false,minify:false,lib:{entry:"src/device-replay.ts",formats:["es"]}
}});
const code = (Array.isArray(result)?result[0]:result).output.find(c=>c.type==="chunk").code;
const {replay,examples,cubxProgram} = await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));

test("SerialComm consumes exactly eight bytes then resumes line reads, even on detection failure",()=>{
  const run=text=>replay("serialcomm",text);
  assert.equal(run('RX "COMOK"').connected,false);
  assert.equal(run('RX "xxxxCOMOK"').connected,false);
  const first=run('HEX 00 43 4F 4D 4F 4B 2D 0A 31\nRX ",2,3\\r\\n"');
  assert.equal(first.connected,true);
  assert.deepEqual(first.lastLoop,[1,2,3]);
  const bad=run('RX "abcdefgh1,2,3,4\\n4,,5\\n2,3\\n1,2,1e90\\n1,2,NaN\\n"');
  assert.equal(bad.connected,false);
  assert.equal(bad.rejected,4);
  assert.deepEqual(bad.lastLoop,[1,2,3]);
  assert.throws(()=>run('RX "-COMOK--1,"\nSONAR'),/Étape 2/);
  const sonar=run('RX "-COMOK--"\nSONAR\nHEX 00 0A 00 01\nRX "abcd-1.5,2,3\\n"');
  assert.equal(sonar.sonar,"\0\n\0\x01abcd");
  assert.deepEqual(sonar.lastLoop,[-1.5,2,3]);
});

test("CommCheck defers LED writes to complete update lines and never issues a servo frame",()=>{
  const base='RX "Hello\\r\\n"\nLED ON\nRX "Na"\nTIMEOUT';
  assert.equal(replay("arduinoctrl",base).lamp,undefined);
  const result=replay("arduinoctrl",base+'\nRX "no loop\\n"\nLED OFF\nRX "\\n"');
  assert.equal(result.connected,true);
  assert.equal(result.lastLine,"Nano loop");
  assert.deepEqual(result.events.filter(v=>v.startsWith("TX ")),["TX H · attente 2 s","TX A","TX a"]);
  assert.equal(replay("arduinoctrl",'RX "hello\\nHello\\n"').connected,false);
});

test("CubX opt-in generates two independent slots, clears equal times and replays over midnight",()=>{
  const program=cubxProgram("#cubx=2358,2359,0001,0001,0002");
  const run=tail=>replay("atmel-rtc",program+tail).rtc.getState();
  assert.equal(run("").portP1,1);
  assert.equal(run("\n+1").portP1,0);
  assert.equal(run("\n+3").portP1,1);
  assert.equal(run("\n+4").portP1,3);
  assert.equal(run("").clock,"2358");
  assert.equal(cubxProgram("#cubx=2461,0000,0001,0002,0003"),undefined);
  const disabled=cubxProgram("#cubx=0900,1111,1111,2222,2222");
  const result=replay("atmel-rtc",disabled);
  assert.equal(result.rtc.getState().alarms.some(a=>a.enabled),false);
  assert.equal(result.rtc.getState().portP1,1);
  assert.ok(result.events.includes("RX T"));
});

test("bounded traces reject invalid byte, duration, alarm and profile combinations",()=>{
  for(const line of ["TX C8180019001","TX S235A","+1441","+0","RX 42"]) assert.throws(()=>replay("atmel-rtc",line));
  for(const line of ["HEX F","HEX ff GG",'RX "💡"',"RX {}","LED ON","# empty","RX ".repeat(6000),"SONAR\n".repeat(257)]) assert.throws(()=>replay("serialcomm",line));
  for(const [key,text] of Object.entries(examples)) assert.equal(replay(key,text).waiting,"");
});
