import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const s=fs.readFileSync(new URL('../src/js/leetcode.js',import.meta.url),'utf8');
const b64=x=>Buffer.from(x).toString('base64');
const src=s.slice(s.indexOf('async function updateReadmeTopicTagsWithProblem('),s.indexOf('/* Main function for uploading code'));
function fixture(reads, errors=[]) {
 const writes=[];
 const run=vm.runInNewContext(src+'; updateReadmeTopicTagsWithProblem', {chrome:{storage:{local:{get:async()=>({leethub_token:'t',leethub_hook:'r'})}}},readmeFilename:'README.md',defaultRepoReadme:'initial',atob,btoa,escape,unescape,encodeURIComponent,decodeURIComponent,getUpdatedData:async()=>{const r=reads.shift();if(r instanceof Error)throw r;return {sha:r[0],content:b64(r[1])}},appendProblemToReadme:async(t,r)=>r+' '+t,sortTopicsInReadme:r=>r,upload:async(...a)=>{writes.push(a);const e=errors.shift();if(e)throw e}});
 return {writes,run:()=>run([{name:'Array'}],'p')};
}
test('missing root README is created with topics in one write',async()=>{const f=fixture([Error('404')]);await f.run();assert.equal(f.writes.length,1);assert.equal(f.writes[0][5],undefined);assert.equal(atob(f.writes[0][2]),'initial Array')});
test('topic conflict merges against newest content',async()=>{const f=fixture([['old','first'],['new','concurrent']], [Error('409')]);await f.run();assert.equal(f.writes.length,2);assert.equal(f.writes[1][5],'new');assert.equal(atob(f.writes[1][2]),'concurrent Array')});
test('root read failure prevents writes',async()=>{const f=fixture([Error('403')]);await assert.rejects(f.run(),/403/);assert.equal(f.writes.length,0)});
test('root write failure propagates',async()=>{const f=fixture([['old','first']],[Error('500')]);await assert.rejects(f.run(),/500/)});
test('second topic conflict propagates',async()=>{const f=fixture([['old','first'],['new','other']],[Error('409'),Error('409')]);await assert.rejects(f.run(),/409/);assert.equal(f.writes.length,2)});
const helper=s.slice(s.indexOf('async function uploadLeetoGitChangedFile('),s.indexOf('function uploadGit('));
for(const exists of [true,false])test(exists?'existing problem README preserved':'missing problem README created',async()=>{const writes=[];const run=vm.runInNewContext(helper+'; uploadLeetoGitChangedFile',{constructGitHubPath:()=> 'url',basePath:'',difficulty:'Easy',atob,console:{log(){}},fetch:async()=>exists?{status:200,ok:true,json:async()=>({type:'file',sha:'x',encoding:'base64',content:b64('custom')})}:{status:404},getAndInitializeStats:async()=>({shas:{p:{}}}),chrome:{storage:{local:{set:async()=>{}}}},upload:async(...a)=>writes.push(a)});await run('t','r',b64('statement'),'p','README.md','msg',undefined,false,false);assert.equal(writes.length,exists?0:1)});

test('root README returns actual create/update/skip outcomes',async()=>{
  assert.equal(await fixture([Error('404')]).run(),'created');
  assert.equal(await fixture([['sha','existing']]).run(),'updated');
});
