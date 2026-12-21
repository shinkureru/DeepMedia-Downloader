import express from 'express'
import {randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import path from 'node:path'
import {ROOT,InputError,requireInput,validateUrl,inspect,checkTools,spawnEngine,stopTree,cleanLog} from './engine.mjs'
import {JobStore} from './jobs.mjs'
export async function createApp({store=new JobStore(),port=17381,dev=false,inspectVideo=inspect,toolCheck=checkTools}={}){
  const app=express();app.disable('x-powered-by')
  const token=randomBytes(32).toString('hex')
  const hosts=new Set(['127.0.0.1:'+port,'localhost:'+port])
  const origins=new Set([...hosts].map(h=>'http://'+h))
  let analyzing=false,updateChild=null
  app.use((req,res,next)=>{
    if(!hosts.has(req.get('host')) || (req.get('origin')&&!origins.has(req.get('origin'))))return res.status(403).json({error:'拒絕非本地來源'})
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer')
    if(!dev)res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
    if(req.path.startsWith('/api/')){
      res.setHeader('Cache-Control','no-store')
      if(!['GET','HEAD'].includes(req.method)&&(!req.is('application/json')||req.get('x-deepmedia-token')!==token))return res.status(403).json({error:'本地連線驗證失敗，請重新整理'})
    }
    next()
  })
  app.use(express.json({limit:'256kb'}))
  app.get('/api/bootstrap',async(req,res)=>res.json({token,...store.snapshot(),tools:await toolCheck()}))
  app.get('/api/health',async(req,res)=>res.json(await toolCheck()))
  app.get('/api/state',(req,res)=>res.json(store.snapshot()))
  app.get('/api/events',(req,res)=>{
    res.set({'Content-Type':'text/event-stream','Connection':'keep-alive','Cache-Control':'no-cache','X-Accel-Buffering':'no'})
    res.flushHeaders()
    const send=state=>res.write('data: '+JSON.stringify(state)+'\n\n')
    send(store.snapshot());store.on('change',send)
    const pulse=setInterval(()=>res.write(': heartbeat\n\n'),15000)
    req.on('close',()=>{clearInterval(pulse);store.off('change',send)})
  })
  app.post('/api/inspect',async(req,res)=>{
    requireInput(!analyzing&&!store.locked,'目前正在解析或更新，請稍候')
    const url=validateUrl(req.body.url);requireInput(typeof req.body.playlist==='boolean','播放清單選項錯誤')
    analyzing=true
    try{res.json(await inspectVideo(url,req.body.playlist))}finally{analyzing=false}
  })
  app.post('/api/settings',(req,res)=>{store.setSettings(req.body);res.json(store.settings)})
  app.post('/api/jobs',(req,res)=>{
    requireInput(!store.locked,'引擎更新中，請稍候')
    res.status(201).json({ids:store.add(req.body.urls,req.body.options,req.body.title)})
  })
  app.post('/api/jobs/:id/action',(req,res)=>{store.action(req.params.id,req.body.action);res.json({ok:true})})
  app.post('/api/history/clear',(req,res)=>{store.clear();res.json({ok:true})})
  app.post('/api/folder',(req,res)=>{
    const directory=req.body.id?store.find(req.body.id).directory:store.settings.directory
    requireInput(existsSync(directory),'資料夾尚不存在，下載完成後再開啟')
    const command=process.platform==='win32'?'explorer.exe':process.platform==='darwin'?'open':'xdg-open'
    const child=spawn(command,[directory],{shell:false,windowsHide:true,stdio:'ignore',detached:true})
    child.once('error',e=>console.warn('無法開啟資料夾：',cleanLog(e.message)));child.unref();res.json({ok:true})
  })
  app.post('/api/update',async(req,res)=>{
    requireInput(!store.active&&!store.jobs.some(j=>j.status==='queued')&&!store.locked&&!analyzing,'任務或解析尚未結束，無法更新')
    const info=await toolCheck();requireInput(info.managed,'非本程式管理的 yt-dlp，請使用原安裝方式更新')
    requireInput(!store.active&&!store.jobs.some(j=>j.status==='queued')&&!store.locked&&!analyzing,'任務尚未結束，無法更新')
    store.locked=true;store.emitState(false)
    try{
      const child=spawnEngine(['--ignore-config','-U']);updateChild=child
      let output=''
      for(const stream of [child.stdout,child.stderr])stream.on('data',b=>{output=(output+b).slice(-8000)})
      const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve)})
      if(code!==0)throw new Error('更新失敗：'+cleanLog(output))
      res.json({message:cleanLog(output),tools:await toolCheck()})
    }finally{updateChild=null;store.locked=false;store.emitState(false);store.pump()}
  })
  app.use('/api',(req,res)=>res.status(404).json({error:'找不到 API'}))
  if(dev){
    const {createServer}=await import('vite')
    const vite=await createServer({server:{middlewareMode:true},appType:'spa'});app.use(vite.middlewares)
  }else{
    app.use(express.static(path.join(ROOT,'dist'),{index:'index.html'}))
    app.get('/',(req,res)=>res.status(503).send('請先執行 npm run build 或使用 Start.bat'))
  }
  app.use((err,req,res,next)=>{
    if(res.headersSent)return next(err)
    const status=err instanceof InputError?400:err.status===400?400:500
    res.status(status).json({error:cleanLog(err.stderr||err.message||'未知錯誤')})
  })
  return {app,store,close:async()=>{await store.shutdown();if(updateChild)await stopTree(updateChild)}}
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(ROOT,'backend','server.mjs')){
  const port=Number(process.env.DEEPMEDIA_PORT||17381)
  if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('DEEPMEDIA_PORT must be 1024–65535')
  const {app,close}=await createApp({port,dev:process.argv.includes('--dev')})
  const server=app.listen(port,'127.0.0.1',()=>console.log('DeepMedia: http://127.0.0.1:'+port))
  server.on('error',err=>{console.error(err.message);process.exitCode=1})
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await close();server.closeAllConnections();server.close();setTimeout(()=>process.exit(0),3000).unref()})
}
