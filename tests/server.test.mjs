import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {createApp} from '../backend/server.mjs'
import {JobStore} from '../backend/jobs.mjs'
test('loopback API enforces Host, Origin, token and JSON; metadata and settings flow',async t=>{
 const dir=mkdtempSync(path.join(tmpdir(),'dm-api-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const port=19482,store=new JobStore({dataDir:dir})
 const tools={ytDlp:'fake',ffmpeg:'fake',ffprobe:'fake',node:'fake',managed:false}
 const {app}=await createApp({store,port,toolCheck:async()=>tools,inspectVideo:async()=>({title:'synthetic',formats:[]})})
 const server=app.listen(port,'127.0.0.1');t.after(()=>{server.closeAllConnections();server.close()});await new Promise(r=>server.once('listening',r))
 const base='http://127.0.0.1:'+port
 const {token}=await (await fetch(base+'/api/bootstrap')).json()
 assert.ok(token)
 assert.equal((await fetch(base+'/api/state',{headers:{Origin:'https://evil.example'}})).status,403)
 const post=(route,body,header={})=>fetch(base+'/api'+route,{method:'POST',headers:{'Content-Type':'application/json',...header},body:JSON.stringify(body)})
 assert.equal((await post('/settings',{directory:dir,naming:'id'})).status,403)
 assert.equal((await post('/settings',{directory:dir,naming:'id'},{'X-DeepMedia-Token':token})).status,200)
 assert.equal((await post('/settings',{directory:'relative',naming:'id'},{'X-DeepMedia-Token':token})).status,400)
 assert.equal((await post('/inspect',{url:'file:///secret',playlist:false},{'X-DeepMedia-Token':token})).status,400)
 assert.equal((await (await post('/inspect',{url:'https://example.com/test',playlist:false},{'X-DeepMedia-Token':token})).json()).title,'synthetic')
 assert.equal((await post('/update',{},{'X-DeepMedia-Token':token})).status,400)
 const raw=await import('node:http')
 const status=await new Promise((resolve,reject)=>{raw.get(base+'/api/state',{headers:{Host:'evil.example'}},r=>{r.resume();resolve(r.statusCode)}).on('error',reject)})
 assert.equal(status,403)
 const sse=await fetch(base+'/api/events');assert.ok(sse.headers.get('content-type').includes('text/event-stream'));const reader=sse.body.getReader();const first=await reader.read();assert.match(new TextDecoder().decode(first.value),/data:/);await reader.cancel()
})
