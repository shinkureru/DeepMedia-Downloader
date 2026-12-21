import { spawn, execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
const exec = promisify(execFile)
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const bin = path.join(ROOT,'.runtime','bin')
const exe = process.platform === 'win32' ? '.exe' : ''
export const engine = process.env.DEEPMEDIA_YTDLP || (existsSync(path.join(bin,'yt-dlp'+exe)) ? path.join(bin,'yt-dlp'+exe) : 'yt-dlp')
const ffmpeg = process.env.DEEPMEDIA_FFMPEG || (existsSync(path.join(bin,'ffmpeg'+exe)) ? path.join(bin,'ffmpeg'+exe) : 'ffmpeg')
const ffprobe = process.env.DEEPMEDIA_FFPROBE || (existsSync(path.join(bin,'ffprobe'+exe)) ? path.join(bin,'ffprobe'+exe) : 'ffprobe')
const options = { windowsHide:true, shell:false, cwd:ROOT, encoding:'utf8', env:{...process.env,PYTHONIOENCODING:'utf-8',PYTHONUTF8:'1'} }
export class InputError extends Error {}
export const requireInput = (condition,message) => { if (!condition) throw new InputError(message) }
export function validateUrl(value) {
  requireInput(typeof value==='string' && value.length<=8192 && value.trim()===value && !/[\u0000-\u0020\u007f]/.test(value),'請輸入有效的 HTTP(S) 網址')
  let url
  try { url=new URL(value) } catch { throw new InputError('請輸入有效的 HTTP(S) 網址') }
  requireInput(['http:','https:'].includes(url.protocol) && url.hostname && !url.username && !url.password,'僅接受不含帳密的 HTTP(S) 網址')
  return value
}
const formatId = /^[A-Za-z0-9_.-]{1,80}$/
const modes = ['av','video','audio','subtitles','thumbnail']
const heights = ['best','4320','2160','1440','1080','720','480','360']
const containers = ['auto','mkv','mp4','webm']
const audios = ['original','mp3','m4a','opus','wav','flac']
const naming = { title:'%(title).160B [%(id)s].%(ext)s',id:'%(id)s.%(ext)s',date:'%(upload_date)s - %(title).150B [%(id)s].%(ext)s', playlist:'%(playlist_index)03d - %(title).145B [%(id)s].%(ext)s' }
export function validateOptions(input={}) {
  requireInput(input && typeof input==='object' && !Array.isArray(input),'下載選項錯誤')
  const o = {
    mode:input.mode??'av',height:input.height??'best',container:input.container??'auto',audioFormat:input.audioFormat??'original',
    videoId:input.videoId??'',audioId:input.audioId??'',videoCodec:input.videoCodec??'auto',audioCodec:input.audioCodec??'auto',
    playlist:input.playlist??false,subtitles:input.subtitles??false,autoSubtitles:input.autoSubtitles??false,
    thumbnail:input.thumbnail??false,metadata:input.metadata??false,naming:input.naming??'title',
    languages:input.languages??'zh.*,en.*',fps:input.fps??'any',hdr:input.hdr??false,
    playlistItems:input.playlistItems??'',rateLimit:input.rateLimit??'',fragmentConcurrency:input.fragmentConcurrency??1,section:input.section??''
  }
  requireInput(modes.includes(o.mode)&&heights.includes(o.height)&&containers.includes(o.container)&&audios.includes(o.audioFormat),'不支援的畫質或容器')
  requireInput(['auto','av1','vp9','h264','hevc'].includes(o.videoCodec)&&['auto','opus','aac'].includes(o.audioCodec)&&['any','60','30'].includes(o.fps),'編碼選項錯誤')
  requireInput(Object.hasOwn(naming,o.naming),'命名規則錯誤')
  for (const k of ['playlist','subtitles','autoSubtitles','thumbnail','metadata','hdr']) requireInput(typeof o[k]==='boolean','布林選項錯誤')
  for (const k of ['videoId','audioId']) requireInput(typeof o[k]==='string' && (o[k]==='' || formatId.test(o[k]) && !o[k].startsWith('-')),'格式 ID 不合法')
  requireInput(typeof o.languages==='string'&&o.languages.length<=100&&/^[a-zA-Z0-9,_.\- *]+$/.test(o.languages),'字幕語系格式錯誤')
  requireInput(typeof o.playlistItems==='string'&&o.playlistItems.length<=120&&/^[\d,:\- ]*$/.test(o.playlistItems),'播放清單索引錯誤')
  requireInput(typeof o.rateLimit==='string'&&/^(?:\d{1,6}(?:\.\d{1,2})?[KMGkmg]?)?$/.test(o.rateLimit),'限速格式錯誤（例如 5M）')
  requireInput(typeof o.section==='string'&&/^(?:\d{1,3}:[0-5]\d:[0-5]\d-\d{1,3}:[0-5]\d:[0-5]\d)?$/.test(o.section),'影片區段格式為 HH:MM:SS-HH:MM:SS')
  if(o.section){const toSeconds=s=>s.split(':').reduce((n,x)=>n*60+Number(x),0);const [a,b]=o.section.split('-');requireInput(toSeconds(a)<toSeconds(b),'區段結束時間須晚於開始時間');requireInput(!o.playlist&&['av','video','audio'].includes(o.mode),'區段擷取僅適用單部影音')}
  requireInput(Number.isInteger(o.fragmentConcurrency)&&o.fragmentConcurrency>=1&&o.fragmentConcurrency<=8,'分段並行數須為 1–8')
  return o
}
export function baseArgs() {
  const args=['--ignore-config','--no-plugin-dirs','--no-color','--js-runtimes','node:'+process.execPath]
  if(path.isAbsolute(ffmpeg))args.push('--ffmpeg-location',path.dirname(ffmpeg))
  return args
}
export function metadataArgs(url,playlist=false) {
  validateUrl(url)
  requireInput(typeof playlist==='boolean','播放清單選項錯誤')
  return [...baseArgs(),'--skip-download','--dump-single-json',playlist?'--yes-playlist':'--no-playlist',...(playlist?['--flat-playlist','--playlist-end','100']:[]),'--',url]
}
export function formatSelector(o) {
  const h=o.height==='best'?'':'[height<='+o.height+']'
  const fps=o.fps==='any'?'':'[fps<='+o.fps+']'
  const vMap={av1:'av01',vp9:'vp9',h264:'avc1',hevc:'hev1'}
  const aMap={opus:'opus',aac:'mp4a'}
  const v=o.videoCodec==='auto'?'':'[vcodec^='+vMap[o.videoCodec]+']'
  const a=o.audioCodec==='auto'?'':'[acodec^='+aMap[o.audioCodec]+']'
  const hdr=o.hdr?'[dynamic_range!=SDR][dynamic_range!=none]':''
  const vf=h+fps+v+hdr
  const video=o.videoId||'bv'+vf, audio=o.audioId||'ba'+a
  if(o.mode==='audio')return audio
  if(o.mode==='video')return video
  if(o.videoId||o.audioId)return video+'+'+audio
  return 'bv'+vf+'+ba'+a+'/b'+vf+a
}
export function downloadArgs(url,raw,directory) {
  validateUrl(url);const o=validateOptions(raw)
  requireInput(typeof directory==='string' && path.isAbsolute(directory) && directory.length<=1024 && !directory.includes('\0'),'請使用絕對儲存路徑')
  const args=[...baseArgs(),o.playlist?'--yes-playlist':'--no-playlist','--continue','--no-overwrites','--windows-filenames','--newline','--progress','--no-simulate',
    '--progress-template','download:DM_PROGRESS:%(progress)j','--progress-template','postprocess:DM_POST:%(progress)j',
    '--print','after_move:DM_FILE:%(filepath)j','-P',directory,'-o',o.section?naming[o.naming].replace('.%(ext)s',' [section '+o.section.replaceAll(':','-')+'].%(ext)s'):naming[o.naming],
    '--concurrent-fragments',String(o.fragmentConcurrency)]
  if(o.playlist&&o.playlistItems)args.push('--playlist-items',o.playlistItems)
  if(o.rateLimit)args.push('--limit-rate',o.rateLimit)
  if(o.section)args.push('--download-sections','*'+o.section)
  if(o.mode==='subtitles'||o.mode==='thumbnail') args.push('--skip-download')
  else {
    args.push('-f',formatSelector(o))
    if(o.mode==='audio'&&o.audioFormat!=='original')args.push('-x','--audio-format',o.audioFormat,'--audio-quality','0')
    if(['av','video'].includes(o.mode)&&o.container!=='auto')args.push('--merge-output-format',o.container,'--remux-video',o.container)
  }
  if(o.mode==='subtitles'||o.subtitles||o.autoSubtitles) {
    if(o.mode==='subtitles'||o.subtitles)args.push('--write-subs')
    if(o.autoSubtitles)args.push('--write-auto-subs')
    args.push('--sub-langs',o.languages.replaceAll(' ',''))
  }
  if(o.mode==='thumbnail'||o.thumbnail)args.push('--write-thumbnail')
  if(o.metadata)args.push('--write-info-json')
  return [...args,'--',url]
}
export function spawnEngine(args, extra={}) {
  return spawn(engine,args,{...options,detached:process.platform!=='win32',stdio:['ignore','pipe','pipe'],...extra})
}
export async function stopTree(child) {
  if(!child?.pid)return
  if(process.platform==='win32') { try { await exec('taskkill',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,shell:false}) } catch { if(child.exitCode===null)child.kill() } }
  else { try { process.kill(-child.pid,'SIGTERM') } catch { child.kill() } const id=child.pid;const timer=setTimeout(()=>{try{process.kill(-id,'SIGKILL')}catch{}},2500);timer.unref() }
}
export async function checkTools() {
  const version=async(cmd,args)=>{try {const {stdout}=await exec(cmd,args,{...options,timeout:10000,maxBuffer:1024*1024});return stdout.split(/\r?\n/)[0].trim()}catch{return null}}
  const [yt,ff,fp]=await Promise.all([version(engine,['--version']),version(ffmpeg,['-version']),version(ffprobe,['-version'])])
  return {ytDlp:yt,ffmpeg:ff,ffprobe:fp,node:process.version,managed:engine===path.join(bin,'yt-dlp'+exe)}
}
export function publicMetadata(raw) {
  const f=x=>({id:String(x.format_id??''),ext:x.ext??'',resolution:x.resolution??'',width:x.width??null,height:x.height??null,fps:x.fps??null,vcodec:x.vcodec??'none',acodec:x.acodec??'none',dynamicRange:x.dynamic_range??null,size:x.filesize??x.filesize_approx??null,abr:x.abr??null,note:x.format_note??''})
  const formats=Array.isArray(raw.formats)?raw.formats.filter(x=>x.format_id&&x.vcodec!=='images').map(f):[]
  return {id:String(raw.id??''),title:String(raw.title??'未命名影片'),uploader:String(raw.uploader??raw.channel??''),duration:raw.duration??null,thumbnail:typeof raw.thumbnail==='string'&&/^https:\/\//i.test(raw.thumbnail)?raw.thumbnail:'',formats,playlist:Boolean(raw.entries),entries:Array.isArray(raw.entries)?raw.entries.filter(Boolean).slice(0,100).map(x=>({id:x.id,title:x.title,duration:x.duration??null})):[],count:raw.playlist_count??raw.entries?.length??null}
}
export async function inspect(url,playlist) {
  const args=metadataArgs(url,playlist)
  const {stdout}=await exec(engine,args,{...options,timeout:90000,maxBuffer:32*1024*1024})
  return publicMetadata(JSON.parse(stdout))
}
export function cleanLog(line) {
  return String(line).replace(/[\x00-\x1f\x7f]/g,' ').replace(/https?:\/\/[^\s]+/gi,'[網址已隱藏]').slice(0,1000)
}
export function parseEngineLine(line) {
  const prefixes=['DM_PROGRESS:','DM_POST:','DM_FILE:']
  const prefix=prefixes.find(p=>line.startsWith(p))
  if(!prefix)return {type:'log',message:cleanLog(line)}
  try {
    const data=JSON.parse(line.slice(prefix.length))
    if(prefix==='DM_FILE:')return {type:'file',path:typeof data==='string'?data:''}
    const num=n=>typeof n==='number'&&Number.isFinite(n)?n:null
    const bytes=num(data.downloaded_bytes),total=num(data.total_bytes)??num(data.total_bytes_estimate)
    return {type:'progress',stage:prefix==='DM_POST:'?'processing':'downloading',percent:total>0&&bytes!==null?Math.min(100,bytes/total*100):null,bytes,total,speed:num(data.speed),eta:num(data.eta)}
  }catch{return {type:'log',message:'引擎回傳無法解析的進度資料'}}
}
