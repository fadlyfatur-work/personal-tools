import assert from 'node:assert/strict'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'
const {createSaveQueue}=loadSuiteModule('app/office/tasks/save-queue.ts')
const plain=value=>JSON.parse(JSON.stringify(value))

{ // one merged patch, latest value wins
  const calls=[]
  const q=createSaveQueue(async(patch,revision)=>{calls.push([plain(patch),revision]);return{revision:revision+1}},3)
  q.set('title','A');q.set('title','B');q.set('due_date','2026-12-20')
  await q.flush()
  assert.deepEqual(calls,[[{title:'B',due_date:'2026-12-20'},3]])
  assert.equal(q.pending(),false)
}
{ // strictly sequential, next send uses returned revision
  const calls=[];let active=0,overlap=false
  const q=createSaveQueue(async(patch,revision)=>{active++;if(active>1)overlap=true;await new Promise(r=>setTimeout(r,10));active--;calls.push(revision);return{revision:revision+1}},3)
  q.set('title','A');const first=q.flush();await new Promise(r=>setTimeout(r,1));q.set('title','B');const second=q.flush()
  await Promise.all([first,second])
  assert.deepEqual(calls,[3,4]);assert.equal(overlap,false)
}
{ // conflict keeps the unsent patch
  const states=[]
  const q=createSaveQueue(async()=>{throw Object.assign(new Error('Konflik'),{code:'OFFICE_CONFLICT'})},1)
  q.onState(state=>states.push(state))
  q.set('title','X')
  await q.flush().catch(()=>{})
  assert.equal(states.at(-1),'conflict');assert.equal(q.pending(),true)
}
{ // other errors -> error, still pending
  const states=[]
  const q=createSaveQueue(async()=>{throw new Error('Jaringan')},1)
  q.onState(state=>states.push(state))
  q.set('title','X');await q.flush().catch(()=>{})
  assert.equal(states.at(-1),'error');assert.equal(q.pending(),true)
  assert.ok(states.includes('saving'))
}
{ // flush with nothing pending sends nothing
  let sent=0;const q=createSaveQueue(async(p,r)=>{sent++;return{revision:r}},1)
  await q.flush();assert.equal(sent,0)
}
{ // a failed earlier save never resends stale data over a newer successful one
  const sent=[];let calls=0
  const q=createSaveQueue(async(p,r)=>{sent.push(p.title);if(calls++===0)throw new Error('Jaringan');return{revision:r+1}},1)
  q.set('title','A');const first=q.flush()
  await Promise.resolve()
  q.set('title','B');const second=q.flush()
  await first.catch(()=>{});await second
  assert.equal(q.pending(),false,'nothing left after the newer save succeeded')
  await q.flush()
  assert.equal(sent.at(-1),'B','last value sent is the newest');assert.ok(!sent.slice(1).includes('A'),'stale A not resent')
}
{ // closing the panel waits for an in-flight save and surfaces its failure
  const {flushBeforeClose}=loadSuiteModule('app/office/tasks/save-queue.ts')
  const q=createSaveQueue(async()=>{await new Promise(r=>setTimeout(r,5));throw new Error('Jaringan')},1)
  q.set('data',{title:'X'});void q.flush().catch(()=>{})
  assert.equal(q.pending(),true,'blur moved nothing yet; the send owns it once it starts')
  await assert.rejects(flushBeforeClose(q,false,()=>true),/Jaringan/)
  let asked=false,sent=0
  const ok=createSaveQueue(async(p,r)=>{sent++;return{revision:r+1}},1)
  await assert.rejects(flushBeforeClose(ok,true,()=>{asked=true;return false}),/Status belum disimpan/)
  assert.equal(asked,true);assert.equal(sent,0)
  await flushBeforeClose(ok,true,()=>true)
}
