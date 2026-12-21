// No third-party content: generate a synthetic DASH video/audio fixture and download locally.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync,readFileSync,existsSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {createServer} from 'node:http'
import path from 'node:path'
import assert from 'node:assert/strict'
import {JobStore} from '../backend/jobs.mjs'
import {checkTools,inspect} from '../backend/engine.mjs'
const dir=mkdtempSync(path.join(tmpdir(),'dm-real-'));let server
try {
  const versions=await checkTools();assert.ok(versions.ytDlp&&versions.ffmpeg&&versions.ffprobe,'real dependencies missing')
  console.log('Real tools:',versions)
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x180:rate=24','-f','lavfi','-i','sine=frequency=440:sample_rate=44100','-t','3','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-f','dash','-seg_duration','1','-init_seg_name','init-$RepresentationID$.m4s','-media_seg_name','chunk-$RepresentationID$-$Number%05d$.m4s','sample.mpd'],{cwd:dir})
  console.log('Fixture files:',readdirSync(dir))
  console.log('MPD:',readFileSync(path.join(dir,'sample.mpd'),'utf8').slice(0,4000))
  server=createServer((req,res)=>{
    const file=path.join(dir,path.basename(decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname)))
    if(!existsSync(file)){console.warn('Fixture request not found:',req.url,'fixture files:',readdirSync(dir));return res.writeHead(404).end()}
    const buffer=readFileSync(file)
    res.setHeader('Content-Type',file.endsWith('.mpd')?'application/dash+xml':'application/octet-stream')
    res.setHeader('Content-Length',buffer.length);res.end(req.method==='HEAD'?undefined:buffer)
  })
  server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r))
  const url='http://127.0.0.1:'+server.address().port+'/sample.mpd'
  const media=await inspect(url,false);console.log('Parsed formats:',media.formats.map(f=>[f.id,f.vcodec,f.acodec]))
  assert.ok(media.formats.some(f=>f.vcodec!=='none'&&f.acodec==='none'))
  assert.ok(media.formats.some(f=>f.vcodec==='none'&&f.acodec!=='none'))
  const store=new JobStore({dataDir:path.join(dir,'state')});store.setSettings({directory:path.join(dir,'out'),naming:'id'})
  const [id]=store.add([url],{container:'mkv'})
  const job=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('Timeout')),60000)
    const listen=()=>{const j=store.find(id);if(['completed','failed'].includes(j.status)){clearTimeout(timeout);store.off('change',listen);resolve(j)}}
    store.on('change',listen);listen()
  })
  console.log('Job:',job.status,job.files,job.logs)
  assert.equal(job.status,'completed');assert.ok(job.files.length===1);assert.ok(existsSync(job.files[0]))
  const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',job.files[0]],{encoding:'utf8'})).streams
  assert.ok(streams.some(s=>s.codec_type==='video'&&s.codec_name==='h264'));assert.ok(streams.some(s=>s.codec_type==='audio'&&s.codec_name==='aac'))
  console.log('PASS: local DASH inspect + actual download + FFmpeg merge, original H.264 and AAC preserved.')
}finally{server?.closeAllConnections();server?.close();rmSync(dir,{recursive:true,force:true})}
