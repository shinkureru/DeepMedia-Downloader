import { mkdirSync,readFileSync,writeFileSync,renameSync,existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { homedir } from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { ROOT,InputError,validateOptions,validateUrl,requireInput,downloadArgs,spawnEngine,stopTree,parseEngineLine,cleanLog } from './engine.mjs'
const FINAL=new Set(['completed','failed','cancelled','paused','interrupted'])
export class JobStore extends EventEmitter {
  constructor({dataDir=process.env.DEEPMEDIA_DATA_DIR||path.join(ROOT,'.data'),spawn=spawnEngine,stop=stopTree}={}) {
    super(); this.dir=dataDir;this.file=path.join(dataDir,'state.json');this.spawn=spawn;this.stop=stop
    this.active=null;this.locked=false
    mkdirSync(dataDir,{recursive:true})
    this.settings={directory:path.join(homedir(),'Downloads','DeepMedia'),naming:'title'}
    this.jobs=[]
    if(existsSync(this.file)){
      try {
        const saved=JSON.parse(readFileSync(this.file,'utf8'))
        if(saved.settings&&typeof saved.settings.directory==='string'&&path.isAbsolute(saved.settings.directory)) this.settings={...this.settings,...saved.settings}
        if(Array.isArray(saved.jobs))this.jobs=saved.jobs.map(j=>({...j,status:FINAL.has(j.status)?j.status:'interrupted'}))
      }catch(e){throw new Error('無法讀取本地紀錄；為避免覆蓋原資料，請先備份 '+this.file,{cause:e})}
    }
    this.save()
  }
  save() {
    const temp=this.file+'.tmp'
    writeFileSync(temp,JSON.stringify({settings:this.settings,jobs:this.jobs},null,2),{mode:0o600});renameSync(temp,this.file)
  }
  snapshot(){return {settings:this.settings,jobs:this.jobs,updating:this.locked}}
  emitState(persist=true){if(persist)this.save();this.emit('change',this.snapshot())}
  setSettings(value){
    requireInput(value&&typeof value==='object'&&typeof value.directory==='string'&&path.isAbsolute(value.directory)&&value.directory.length<=1024&&!value.directory.includes('\0'),'儲存路徑必須為絕對路徑')
    requireInput(['title','id','date','playlist'].includes(value.naming),'命名方式不合法')
    this.settings={directory:path.normalize(value.directory),naming:value.naming};this.emitState()
  }
  add(urls,options,title=''){
    requireInput(Array.isArray(urls)&&urls.length>0&&urls.length<=30,'每批次限 1–30 個網址')
    requireInput(this.jobs.length+urls.length<=1000,'紀錄已滿，請先清除已結束的紀錄')
    const o=validateOptions({...options,naming:options?.naming??this.settings.naming})
    const unique=[...new Set(urls.map(validateUrl))]
    const jobs=unique.map(url=>({id:randomUUID(),url,title:unique.length===1?String(title||url).slice(0,500):url,options:o,directory:this.settings.directory,status:'queued',createdAt:new Date().toISOString(),startedAt:null,finishedAt:null,progress:null,files:[],logs:[]}))
    this.jobs.push(...jobs);this.emitState();this.pump();return jobs.map(j=>j.id)
  }
  find(id){const job=this.jobs.find(j=>j.id===id);if(!job)throw new InputError('找不到任務');return job}
  action(id,action){
    const j=this.find(id)
    if(action==='retry'){
      requireInput(['failed','paused','cancelled','interrupted','completed'].includes(j.status),'此任務目前不可重試')
      j.status='queued';j.progress=null;j.startedAt=null;j.finishedAt=null;j.logs=[];j.files=[]
      this.emitState();this.pump();return
    }
    requireInput(['pause','cancel'].includes(action),'未知的操作')
    const status=action==='pause'?'paused':'cancelled'
    if(j.status==='queued'){j.status=status;j.finishedAt=new Date().toISOString();this.emitState();return}
    requireInput(this.active?.job===j && ['downloading','processing'].includes(j.status),'此任務已結束或正在停止')
    this.active.requested=status;j.status='stopping';this.emitState();void this.stop(this.active.child)
  }
  clear(){this.jobs=this.jobs.filter(j=>!FINAL.has(j.status));this.emitState()}
  pump(){
    if(this.active||this.locked)return
    const job=this.jobs.find(j=>j.status==='queued');if(!job)return
    job.status='downloading';job.startedAt=new Date().toISOString();job.finishedAt=null
    let child
    try{ mkdirSync(job.directory,{recursive:true});child=this.spawn(downloadArgs(job.url,job.options,job.directory)) }
    catch(e){job.status='failed';job.logs.push(cleanLog(e.message));job.finishedAt=new Date().toISOString();this.emitState();queueMicrotask(()=>this.pump());return}
    const active={job,child,requested:null};this.active=active;this.emitState()
    let lastEmit=0
    const line=(line)=>{
      if(this.active!==active)return
      const p=parseEngineLine(line)
      if(p.type==='progress'){
        if(!active.requested)job.status=p.stage
        job.progress=p.stage==='processing'&&job.progress?{...p,bytes:job.progress.bytes,total:job.progress.total}:p
      }else if(p.type==='file'){
        if(p.path&&!job.files.includes(p.path))job.files.push(p.path)
      }else if(p.message){job.logs.push(p.message);job.logs=job.logs.slice(-80)}
      if(Date.now()-lastEmit>250){lastEmit=Date.now();this.emitState(false)}
    }
    for(const stream of [child.stdout,child.stderr])if(stream){const rl=createInterface({input:stream,crlfDelay:Infinity});rl.on('line',line)}
    let error=null
    child.once('error',e=>{error=e;job.logs.push(cleanLog(e.message))})
    child.once('close',(code)=>{
      if(this.active!==active)return
      this.active=null
      job.status=active.requested||(code===0&&!error?'completed':'failed')
      if(job.status==='completed' && job.progress)job.progress={...job.progress,percent:100,eta:0}
      if(job.status==='failed')job.logs.push('引擎結束代碼：'+String(code??'未知'))
      job.finishedAt=new Date().toISOString();this.emitState();queueMicrotask(()=>this.pump())
    })
  }
  async shutdown(){
    if(this.active){this.active.requested='interrupted';await this.stop(this.active.child)}
  }
}
