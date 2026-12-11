import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../src/js/leetcode.js', import.meta.url), 'utf8');
const helper = source.slice(source.indexOf('async function uploadLeetoGitChangedFile('), source.indexOf('function uploadGit('));
const b64 = s => Buffer.from(s,'utf8').toString('base64');
const file = (text, sha='remote-sha') => ({status:200,ok:true,json:async()=>({type:'file',encoding:'base64',content:b64(text),sha})});
function fixture(responses, conflict=false) {
  const writes=[], reads=[], cache={shas:{p:{}}}; let saves=0, callbacks=0;
  const ctx={constructGitHubPath:()=> 'https://api.github.com/repos/x/y/contents/p/p.java',basePath:'',difficulty:'Easy',atob,console:{log(){}},fetch:async(url,opts)=>{reads.push({url,opts});const r=responses.shift();if(r instanceof Error)throw r;return r},getAndInitializeStats:async()=>cache,chrome:{storage:{local:{set:async()=>{saves++}}}},upload:async(...args)=>{writes.push(args);if(conflict&&writes.length===1)throw Error('409');if(args[7])args[7]()}};
  const run=vm.runInNewContext(helper+'; uploadLeetoGitChangedFile',ctx);
  return {writes,reads,cache,get saves(){return saves},get callbacks(){return callbacks},run:(text='hello')=>run('token','x/y',b64(text),'p','p.java','msg',()=>callbacks++,false,false)};
}
test('identical remote code skips PUT and refreshes SHA cache',async()=>{const f=fixture([file('hello')]);await f.run();assert.equal(f.writes.length,0);assert.equal(f.cache.shas.p['p.java'],'remote-sha');assert.equal(f.saves,1);assert.equal(f.callbacks,1)});
test('changed code uses current remote SHA',async()=>{const f=fixture([file('old')]);await f.run();assert.equal(f.writes.length,1);assert.equal(f.writes[0][5],'remote-sha');assert.equal(f.writes[0][2],b64('hello'))});
test('missing file creates a new file without SHA',async()=>{const f=fixture([{status:404,ok:false}]);await f.run();assert.equal(f.writes.length,1);assert.equal(f.writes[0][5],undefined)});
test('verification HTTP failure never writes',async()=>{const f=fixture([{status:403,ok:false}]);await assert.rejects(f.run(),/verification failed/);assert.equal(f.writes.length,0)});
test('unsupported remote content never writes',async()=>{const f=fixture([{status:200,ok:true,json:async()=>({type:'file',sha:'x',encoding:'none'})}]);await assert.rejects(f.run(),/could not be verified/);assert.equal(f.writes.length,0)});
test('unicode and wrapped base64 compare by bytes',async()=>{const r=file('தமிழ்');const body=await r.json();body.content=body.content.slice(0,4)+'\n'+body.content.slice(4);r.json=async()=>body;const f=fixture([r]);await f.run('தமிழ்');assert.equal(f.writes.length,0)});
test('conflict rechecks content and avoids redundant retry',async()=>{const f=fixture([file('old'),file('hello','new-sha')],true);await f.run();assert.equal(f.reads.length,2);assert.equal(f.writes.length,1);assert.equal(f.cache.shas.p['p.java'],'new-sha')});
test('network failure propagates without writing',async()=>{const f=fixture([Error('network')]);await assert.rejects(f.run(),/network/);assert.equal(f.writes.length,0)});
test('unchanged topics README skips PUT',async()=>{const src=source.slice(source.indexOf('async function updateReadmeTopicTagsWithProblem('),source.indexOf('/* Main function for uploading code'));let writes=0;const ctx={chrome:{storage:{local:{get:async()=>({leethub_token:'t',leethub_hook:'r',stats:{shas:{}}}),set:async()=>{}}}},readmeFilename:'README.md',getUpdatedData:async()=>({content:b64('same'),sha:'x'}),atob,btoa,escape,unescape,decodeURIComponent,encodeURIComponent,appendProblemToReadme:async(_topic,readme)=>readme,sortTopicsInReadme:r=>r,upload:async()=>{writes++},console:{log(){}}};const run=vm.runInNewContext(src+'; updateReadmeTopicTagsWithProblem',ctx);await run([{name:'Array'}],'p');assert.equal(writes,0)});

test('normal upload reports actual created, updated, unchanged outcomes',async()=>{
  assert.equal(await fixture([{status:404,ok:false}]).run(),'created');
  assert.equal(await fixture([file('old')]).run(),'updated');
  assert.equal(await fixture([file('hello')]).run(),'unchanged');
  assert.equal(await fixture([file('old'),file('hello','new-sha')],true).run(),'unchanged');
});
test('uploadGit returns outcome without making a second PUT',async()=>{
  const code=source.slice(source.indexOf('function uploadGit('),source.indexOf('/* Gets updated GitHub data'));
  const state={leethub_token:'token',mode_type:'commit',leethub_hook:'x/y',stats:{}};
  let calls=0;
  const run=vm.runInNewContext(code+'; uploadGit',{chrome:{storage:{local:{get:async key=>({[key]:state[key]})}}},uploadLeetoGitChangedFile:async()=>{calls++;return 'updated'},upload:async()=>{throw Error('unexpected second PUT')}});
  assert.equal(await run(b64('hello'),'p','p.java','msg','upload'),'updated');assert.equal(calls,1);
});
