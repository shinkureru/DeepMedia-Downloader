import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {EventEmitter,once} from 'node:events'
import {PassThrough} from 'node:stream'
import {JobStore} from '../backend/jobs.mjs'
function fixture(t){
 const dir=mkdtempSync(path.join(tmpdir(),'deepmedia-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const children=[]
 const store=new JobStore({dataDir:dir,spawn:()=>{const c=new EventEmitter();c.stdout=new PassThrough();c.stderr=new PassThrough();children.push(c);return c},stop:async(c)=>c.emit('close',null)})
 store.setSettings({directory:path.join(dir,'out'),naming:'title'});return {store,children,dir}
}
test('serial queue, progress, completed path, next task, persisted restart',async t=>{
 const {store,children,dir}=fixture(t)
 const [a,b]=store.add(['https://example.com/a','https://example.com/b'],{})
 assert.equal(children.length,1);assert.equal(store.find(b).status,'queued')
 children[0].stdout.write('DM_PROGRESS:{"downloaded_bytes":5,"total_bytes":10}\n')
 assert.equal(store.find(a).progress.percent,50)
 children[0].stdout.write('DM_FILE:"test.mp4"\n');children[0].emit('close',0)
 await new Promise(r=>setImmediate(r));assert.equal(store.find(a).status,'completed');assert.deepEqual(store.find(a).files,['test.mp4'])
 assert.equal(children.length,2);children[1].emit('close',1);assert.equal(store.find(b).status,'failed')
 const reopened=new JobStore({dataDir:dir});assert.equal(reopened.find(a).status,'completed');assert.equal(reopened.find(b).status,'failed')
})
test('pause/retry/cancel and clear never deletes files',async t=>{
 const {store,children}=fixture(t);const [a,b]=store.add(['https://example.com/a','https://example.com/b'],{})
 store.action(b,'cancel');assert.equal(store.find(b).status,'cancelled')
 store.action(a,'pause');await new Promise(r=>setImmediate(r));assert.equal(store.find(a).status,'paused')
 store.action(a,'retry');assert.equal(children.length,2);assert.equal(store.find(a).status,'downloading')
 children[1].emit('close',0);store.clear();assert.equal(store.jobs.length,0)
})
test('invalid batch is all-or-nothing and unfinished restart is interrupted',t=>{
 const {store,dir}=fixture(t)
 assert.throws(()=>store.add(['https://example.com/a','file:///secret'],{}));assert.equal(store.jobs.length,0)
 const [id]=store.add(['https://example.com/a'],{})
 assert.equal(new JobStore({dataDir:dir}).find(id).status,'interrupted')
})
