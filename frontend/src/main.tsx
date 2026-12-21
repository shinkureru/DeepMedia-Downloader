import React,{useEffect,useState,useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import 'bootstrap/dist/css/bootstrap.min.css'
import 'bootstrap-icons/font/bootstrap-icons.css'
import './style.css'
import {request} from './api'
import {Bootstrap,defaultOptions,Format,Job,Media,Options,Settings,Snapshot,ToolStatus} from './types'
const Icon=({name,className=''}:{name:string;className?:string})=><i className={'bi bi-'+name+' '+className} aria-hidden="true"/>
const fmtSize=(n:number|null|undefined)=>n==null?'—':n<1024?n+' B':n<1024**2?(n/1024).toFixed(1)+' KB':n<1024**3?(n/1024**2).toFixed(1)+' MB':(n/1024**3).toFixed(2)+' GB'
const fmtTime=(n:number|null|undefined)=>n==null?'—':[Math.floor(n/3600),Math.floor(n%3600/60),Math.floor(n%60)].map((x,i)=>i?String(x).padStart(2,'0'):String(x)).join(':')
const statusLabel:Record<Job['status'],string>={queued:'等待下載',downloading:'下載中',processing:'影音處理中',stopping:'停止中',completed:'已完成',failed:'失敗',paused:'已暫停',cancelled:'已取消',interrupted:'已中斷'}
const statusClass:Record<Job['status'],string>={queued:'text-bg-secondary',downloading:'text-bg-primary',processing:'text-bg-info',stopping:'text-bg-warning',completed:'text-bg-success',failed:'text-bg-danger',paused:'text-bg-warning',cancelled:'text-bg-secondary',interrupted:'text-bg-warning'}
const activeStatus=['queued','downloading','processing','stopping']
const qualityChoices=[['best','最高可用畫質'],['4320','8K · 4320p 以下'],['2160','4K · 2160p 以下'],['1440','2K · 1440p 以下'],['1080','Full HD · 1080p 以下'],['720','HD · 720p 以下'],['480','480p 以下'],['360','360p 以下']]
const formatLabel=(f:Format)=>[f.id,f.height?f.height+'p':f.resolution||'',f.fps?f.fps+' FPS':'',f.dynamicRange&&f.dynamicRange!=='SDR'?f.dynamicRange:'',f.ext.toUpperCase(),f.vcodec==='none'?f.acodec:f.vcodec,fmtSize(f.size)].filter(Boolean).join(' · ')
function Select({label,value,onChange,items,disabled=false}:{label:string;value:string;onChange:(v:string)=>void;items:string[][];disabled?:boolean}){
 return <label className="form-label field w-100">{label}<select className="form-select mt-1" value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}>{items.map(([key,text])=><option key={key} value={key}>{text}</option>)}</select></label>
}
function Check({label,value,onChange,disabled=false}:{label:string;value:boolean;onChange:(v:boolean)=>void;disabled?:boolean}){
 return <label className="form-check d-flex gap-2 align-items-start"><input type="checkbox" className="form-check-input flex-shrink-0" checked={value} onChange={e=>onChange(e.target.checked)} disabled={disabled}/><span>{label}</span></label>
}
function App(){
 const [token,setToken]=useState(''),[tools,setTools]=useState<ToolStatus|null>(null),[state,setState]=useState<Snapshot>({jobs:[],settings:{directory:'',naming:'title'},updating:false})
 const [urls,setUrls]=useState(''),[media,setMedia]=useState<Media|null>(null),[options,setOptions]=useState<Options>({...defaultOptions}),[folder,setFolder]=useState(''),[advanced,setAdvanced]=useState(false),[allFormats,setAllFormats]=useState(false)
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState(''),[connected,setConnected]=useState(false),[filter,setFilter]=useState('all')
 const change=<K extends keyof Options>(key:K,value:Options[K])=>setOptions(o=>({...o,[key]:value}))
 const list=useMemo(()=>urls.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),[urls])
 const valid=list.length>0&&list.length<=30&&list.every(x=>/^https?:\/\/\S+$/i.test(x))
 const refresh=async()=>{try{const data=await request<Bootstrap>('/bootstrap');setToken(data.token);setTools(data.tools);setState(data);setFolder(data.settings.directory);change('naming',data.settings.naming);setConnected(true);setError('')}catch(e){setError('無法連接本地服務：'+(e as Error).message);setConnected(false)}}
 useEffect(()=>{void refresh()},[])
 useEffect(()=>{if(!token)return;const events=new EventSource('/api/events');events.onopen=()=>setConnected(true);events.onmessage=e=>{try{setState(JSON.parse(e.data))}catch{}};events.onerror=()=>setConnected(false);return()=>events.close()},[token])
 const perform=async(name:string,fn:()=>Promise<void>)=>{setBusy(name);setError('');setMessage('');try{await fn()}catch(e){setError((e as Error).message)}finally{setBusy('')}}
 const analyze=()=>perform('inspect',async()=>{setMedia(null);const data=await request<Media>('/inspect',token,{url:list[0],playlist:options.playlist});setMedia(data);setOptions(o=>({...o,videoId:'',audioId:''}));setMessage(data.playlist?'已解析播放清單，預覽最多 100 筆':'影片格式解析完成')})
 const add=()=>perform('add',async()=>{
  if(folder!==state.settings.directory||options.naming!==state.settings.naming)await request('/settings',token,{directory:folder,naming:options.naming})
  await request('/jobs',token,{urls:list,options,title:media?.title??''});setMessage('已加入下載佇列')
 })
 const jobAction=(id:string,action:string)=>perform(action,async()=>{await request('/jobs/'+id+'/action',token,{action})})
 const openFolder=(id?:string)=>perform('folder',async()=>{await request('/folder',token,{id});setMessage('已要求開啟儲存資料夾')})
 const update=()=>perform('update',async()=>{const result=await request<{message:string;tools:ToolStatus}>('/update',token,{});setTools(result.tools);setMessage(result.message||'引擎更新完成')})
 const videoFormats=media?.formats.filter(f=>f.vcodec!=='none'&&f.acodec==='none').reverse()??[]
 const audioFormats=media?.formats.filter(f=>f.vcodec==='none'&&f.acodec!=='none').reverse()??[]
 const max=media?.formats.filter(f=>f.height!==null).sort((a,b)=>(b.height??0)-(a.height??0)||(b.fps??0)-(a.fps??0))[0]
 const currentJobs=state.jobs.filter(j=>activeStatus.includes(j.status)),finished=state.jobs.filter(j=>!activeStatus.includes(j.status))
 const rows=(filter==='active'?currentJobs:filter==='history'?finished:[...currentJobs,...finished.slice().reverse()])
 const missing=tools&&(!tools.ytDlp||!tools.ffmpeg||!tools.ffprobe)
 const disable=!token||!connected||Boolean(busy)||state.updating
 return <div className="app-shell">
  <header className="app-header"><div className="container d-flex align-items-center justify-content-between gap-3 py-3">
   <div className="d-flex gap-3 align-items-center"><div className="brand-icon"><Icon name="download"/></div><div><h1>DeepMedia <span>Downloader</span></h1><p className="mb-0 header-sub">本地影音素材下載器</p></div></div>
   <div className="d-flex gap-2 align-items-center"><span className={'connection '+(connected?'online':'')}><span className="dot"/>{connected?'本地服務已連線':'未連線'}</span><button className="btn btn-sm btn-outline-light refresh" onClick={()=>void refresh()} disabled={Boolean(busy)} title="重新連線" aria-label="重新連線"><Icon name="arrow-clockwise"/></button></div>
  </div></header>
  <main className="container py-4">
   {error&&<div className="alert alert-danger d-flex align-items-start gap-2" role="alert"><Icon name="exclamation-triangle-fill"/><span className="flex-grow-1 break-text">{error}</span><button className="btn-close" onClick={()=>setError('')} aria-label="關閉"/></div>}
   {message&&<div className="alert alert-success d-flex gap-2" role="status"><Icon name="check-circle"/><span className="flex-grow-1 break-text">{message}</span><button className="btn-close" onClick={()=>setMessage('')} aria-label="關閉"/></div>}
   {missing&&<div className="alert alert-warning"><Icon name="info-circle"/> 缺少必要引擎：{[!tools.ytDlp?'yt-dlp':'',!tools.ffmpeg?'FFmpeg':'',!tools.ffprobe?'FFprobe':''].filter(Boolean).join('、')}。請使用 Start.bat 安裝，或依 README 設定執行檔。</div>}
   <div className="row g-4">
    <section className="col-lg-8">
     <div className="main-card mb-4">
      <div className="section-title"><Icon name="link-45deg"/><h2>影片來源</h2></div>
      <label htmlFor="urls" className="form-label field">影片網址 <span className="text-secondary fw-normal">（每行一個，最多 30 個）</span></label>
      <textarea id="urls" className="form-control url-input" rows={2} value={urls} onChange={e=>{setUrls(e.target.value);setMedia(null);setOptions(o=>({...o,videoId:'',audioId:''}))}} placeholder="https://www.youtube.com/watch?v=…"/>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3">
       <Check label="完整播放清單" value={options.playlist} onChange={v=>{change('playlist',v);setMedia(null);setOptions(o=>({...o,videoId:'',audioId:'',section:''}))}}/>
       <div className="d-flex gap-2 align-items-center"><span className="small text-secondary">{list.length||0} 個網址</span><button className="btn btn-outline-primary" disabled={disable||!valid||list.length!==1||!tools?.ytDlp} onClick={analyze}>{busy==='inspect'?<><span className="spinner-border spinner-border-sm me-2"/>解析中…</>:<><Icon name="search"/> 解析影片</>}</button></div>
      </div>
      {media&&<div className="media-preview mt-3">
       <div className="d-flex align-items-center gap-3">
        {media.thumbnail?<img className="thumb" src={media.thumbnail} referrerPolicy="no-referrer" alt="影片封面"/>:<div className="thumb placeholder-thumb"><Icon name={media.playlist?'collection-play':'play-circle'}/></div>}
        <div className="flex-grow-1 overflow-hidden"><h3 className="media-title">{media.title}</h3><div className="text-secondary small">{media.uploader}{media.duration?' · '+fmtTime(media.duration):''}{media.playlist?' · '+(media.count??media.entries.length)+' 部影片':''}</div>
        <div className="d-flex gap-2 mt-2 flex-wrap">{max&&<span className="badge text-bg-primary">最高 {max.height}p{max.fps?' · '+max.fps+' FPS':''}</span>}<span className="badge text-bg-secondary">{media.playlist?'播放清單':media.formats.length+' 種格式'}</span></div></div>
       </div>
       {media.playlist&&<details className="mt-3"><summary>播放清單預覽（最多 100 筆）</summary><ol className="playlist-preview small">{media.entries.map((x,i)=><li key={x.id+'-'+i}>{x.title||x.id}</li>)}</ol></details>}
       {!media.playlist&&media.formats.length>0&&<><button className="btn btn-sm btn-outline-secondary mt-3" onClick={()=>setAllFormats(v=>!v)}><Icon name={allFormats?'chevron-up':'list-ul'}/> {allFormats?'收合格式':'查看所有串流格式'}</button>{allFormats&&<div className="table-responsive format-table mt-2"><table className="table table-sm table-hover mb-0"><thead><tr><th>ID</th><th>畫質 / FPS</th><th>格式</th><th>編碼</th><th>大小估計</th></tr></thead><tbody>{media.formats.slice().reverse().map((f,i)=><tr key={f.id+'-'+i}><td><code>{f.id}</code></td><td>{f.height?f.height+'p':f.resolution||'音訊'} {f.fps??''}{f.dynamicRange&&f.dynamicRange!=='SDR'?' '+f.dynamicRange:''}</td><td>{f.ext}</td><td>{f.vcodec==='none'?f.acodec:f.vcodec+(f.acodec!=='none'?' / '+f.acodec:'')}</td><td>{fmtSize(f.size)}</td></tr>)}</tbody></table></div>}</>}
      </div>}
     </div>
     <div className="main-card">
      <div className="section-title"><Icon name="sliders"/><h2>下載設定</h2></div>
      <div className="mode-grid mb-4">{([['av','film','影片＋音訊'],['video','camera-video','僅影片'],['audio','music-note-beamed','僅音訊'],['subtitles','badge-cc','字幕'],['thumbnail','image','縮圖']] as const).map(([mode,icon,label])=><button key={mode} className={'mode-button '+(options.mode===mode?'selected':'')} type="button" onClick={()=>setOptions(o=>({...o,mode,videoId:'',audioId:'',section:''}))} aria-pressed={options.mode===mode}><Icon name={icon}/><span>{label}</span></button>)}</div>
      <div className="row g-3">
       {['av','video'].includes(options.mode)&&<><div className="col-md-6"><Select label="畫質上限" value={options.height} onChange={v=>change('height',v)} items={qualityChoices} disabled={!!options.videoId}/></div><div className="col-md-6"><Select label="影片容器" value={options.container} onChange={v=>change('container',v)} items={[['auto','自動（不轉碼）'],['mkv','MKV · Matroska'],['mp4','MP4 · 相容性視編碼'],['webm','WebM']]}/></div></>}
       {options.mode==='audio'&&<div className="col-12"><Select label="音訊格式" value={options.audioFormat} onChange={v=>change('audioFormat',v)} items={[['original','來源音訊（不轉碼）'],['mp3','MP3'],['m4a','M4A'],['opus','Opus'],['wav','WAV'],['flac','FLAC']]}/></div>}
       {options.mode==='subtitles'&&<div className="col-12"><label className="form-label field w-100">字幕語系<input className="form-control mt-1" value={options.languages} onChange={e=>change('languages',e.target.value)} placeholder="zh.*,en.*"/></label></div>}
       <div className="col-12"><div className="quality-note"><Icon name="shield-check" className="text-success"/> {options.mode==='audio'&&options.audioFormat!=='original'?'指定音訊格式可能重新編碼。':'保留來源編碼；影音合併與容器轉換不重新編碼。'}</div></div>
       <div className="col-md-6"><Check label="額外儲存字幕" value={options.subtitles} onChange={v=>change('subtitles',v)} disabled={options.mode==='subtitles'}/></div>
       <div className="col-md-6"><Check label="包含自動字幕" value={options.autoSubtitles} onChange={v=>change('autoSubtitles',v)}/></div>
       <div className="col-md-6"><Check label="額外儲存縮圖" value={options.thumbnail} onChange={v=>change('thumbnail',v)} disabled={options.mode==='thumbnail'}/></div>
       <div className="col-md-6"><Check label="儲存影片資訊 JSON" value={options.metadata} onChange={v=>change('metadata',v)}/></div>
       {(options.subtitles||options.autoSubtitles)&&options.mode!=='subtitles'&&<div className="col-12"><label className="form-label field w-100">字幕語系<input className="form-control mt-1" value={options.languages} onChange={e=>change('languages',e.target.value)}/></label></div>}
      </div>
      <div className="border-top mt-3 pt-3">
       <button className="btn btn-link px-0 text-decoration-none fw-semibold" onClick={()=>setAdvanced(v=>!v)} aria-expanded={advanced}><Icon name="gear"/> 進階設定 <Icon name={advanced?'chevron-up':'chevron-down'}/></button>
       {advanced&&<div className="row g-3 mt-0">
        {['av','video'].includes(options.mode)&&<><div className="col-md-6"><Select label="影片編碼" value={options.videoCodec} onChange={v=>change('videoCodec',v)} items={[['auto','自動'],['av1','AV1'],['vp9','VP9'],['h264','H.264 / AVC'],['hevc','HEVC']]}/></div><div className="col-md-6"><Select label="FPS 上限" value={options.fps} onChange={v=>change('fps',v)} items={[['any','不限'],['60','60 FPS'],['30','30 FPS']]}/></div><div className="col-12"><Check label="僅選 HDR（有提供時）" value={options.hdr} onChange={v=>change('hdr',v)}/></div></>}
        {['av','audio'].includes(options.mode)&&<div className="col-md-6"><Select label="音訊編碼" value={options.audioCodec} onChange={v=>change('audioCodec',v)} items={[['auto','自動'],['opus','Opus'],['aac','AAC']]}/></div>}
        {media&&!media.playlist&&!options.playlist&&list.length===1&&<>{['av','video'].includes(options.mode)&&<div className="col-12"><Select label="指定影片串流（覆蓋自動篩選）" value={options.videoId} onChange={v=>change('videoId',v)} items={[['','自動'],...videoFormats.map(f=>[f.id,formatLabel(f)])]}/></div>}{['av','audio'].includes(options.mode)&&<div className="col-12"><Select label="指定音訊串流" value={options.audioId} onChange={v=>change('audioId',v)} items={[['','自動'],...audioFormats.map(f=>[f.id,formatLabel(f)])]}/></div>}</>}
        <div className="col-md-6"><label className="form-label field w-100">速度限制<input className="form-control mt-1" placeholder="不限（例如 5M）" value={options.rateLimit} onChange={e=>change('rateLimit',e.target.value)}/></label></div>
        <div className="col-md-6"><label className="form-label field w-100">分段並行下載<input className="form-control mt-1" type="number" min={1} max={8} value={options.fragmentConcurrency} onChange={e=>change('fragmentConcurrency',Number(e.target.value))}/></label></div>
        {!options.playlist&&['av','video','audio'].includes(options.mode)&&<div className="col-12"><label className="form-label field w-100">影片區段<input value={options.section} onChange={e=>change('section',e.target.value)} className="form-control mt-1" placeholder="完整影片（例如 00:01:00-00:02:30）"/><small className="text-secondary fw-normal">依來源及 FFmpeg 支援，實際切點可能受關鍵影格限制。</small></label></div>}
        {options.playlist&&<div className="col-12"><label className="form-label field w-100">播放清單範圍<input value={options.playlistItems} onChange={e=>change('playlistItems',e.target.value)} className="form-control mt-1" placeholder="全部（例如 1:5,8）"/></label></div>}
       </div>}
      </div>
      <div className="border-top mt-3 pt-3"><button className="btn btn-primary btn-download w-100" disabled={disable||!valid||!folder.trim()||Boolean(missing)||!tools?.ytDlp} onClick={add}>{busy==='add'?<span className="spinner-border spinner-border-sm"/>:<Icon name="download"/>} 加入下載佇列</button><small className="text-secondary d-block mt-2 text-center">僅下載您擁有或獲得授權的影音內容。</small></div>
     </div>
    </section>
    <aside className="col-lg-4">
     <div className="main-card mb-4">
      <div className="section-title"><Icon name="folder2-open"/><h2>儲存位置</h2></div>
      <label className="form-label field w-100">本地資料夾<input value={folder} onChange={e=>setFolder(e.target.value)} className="form-control mt-1" placeholder="C:\\Users\\…\\Downloads"/></label>
      <Select label="檔名規則" value={options.naming} onChange={v=>change('naming',v)} items={[['title','標題 [影片 ID]'],['id','影片 ID'],['date','上傳日期 + 標題'],['playlist','播放清單序號 + 標題']]}/>
      <div className="d-flex gap-2 mt-2"><button className="btn btn-outline-primary flex-fill" disabled={disable||!folder.trim()} onClick={()=>perform('save',async()=>{await request<Settings>('/settings',token,{directory:folder,naming:options.naming});setMessage('儲存設定完成')})}><Icon name="check-lg"/> 儲存</button><button className="btn btn-outline-secondary flex-fill" disabled={disable} onClick={()=>openFolder()}><Icon name="folder2-open"/> 開啟</button></div>
     </div>
     <div className="main-card mb-4"><div className="section-title"><Icon name="cpu"/><h2>下載引擎</h2></div>
      {[['yt-dlp',tools?.ytDlp],['FFmpeg',tools?.ffmpeg?.split(' ').slice(0,3).join(' ')],['FFprobe',tools?.ffprobe?.split(' ').slice(0,3).join(' ')],['Node.js',tools?.node]].map(([label,value])=><div key={label} className="engine-row"><span>{label}</span><span className={value?'engine-version':'text-danger'}><Icon name={value?'check-circle-fill':'exclamation-circle'}/>{' '}{value||'未偵測'}</span></div>)}
      <button className="btn btn-outline-secondary w-100 mt-3" onClick={update} disabled={disable||!tools?.managed||currentJobs.length>0}><Icon name="arrow-repeat"/> {state.updating?'更新中…':'更新 yt-dlp'}</button>
      {!tools?.managed&&tools?.ytDlp&&<p className="small text-secondary mt-2 mb-0">系統安裝版請使用原本的安裝方式更新。</p>}
      <a href="https://github.com/yt-dlp/yt-dlp" target="_blank" rel="noreferrer" className="small d-block mt-3">官方 yt-dlp 專案 <Icon name="box-arrow-up-right"/></a>
     </div>
     <div className="stats-card"><div><span>等待與處理中</span><strong>{currentJobs.length}</strong></div><div><span>已完成</span><strong>{state.jobs.filter(j=>j.status==='completed').length}</strong></div></div>
    </aside>
   </div>
   <section className="main-card mt-4"><div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-3">
    <div className="section-title mb-0"><Icon name="list-task"/><h2>下載佇列與紀錄</h2><span className="badge rounded-pill text-bg-secondary">{state.jobs.length}</span></div>
    <div className="d-flex flex-wrap gap-2"><div className="btn-group btn-group-sm" role="group" aria-label="任務篩選">{[['all','全部'],['active','處理中'],['history','歷史']].map(([k,l])=><button key={k} type="button" className={'btn '+(filter===k?'btn-primary':'btn-outline-secondary')} onClick={()=>setFilter(k)}>{l}</button>)}</div><button className="btn btn-sm btn-outline-secondary" disabled={disable||!finished.length} onClick={()=>{if(confirm('清除已結束的下載紀錄？不會刪除影片檔案。'))void perform('clear',async()=>{await request('/history/clear',token,{})})}}><Icon name="trash"/> 清除紀錄</button></div></div>
    {rows.length===0?<div className="empty"><Icon name="inbox"/><strong>尚無下載任務</strong><span>貼上網址並加入下載佇列，即可開始。</span></div>:<div className="job-list">{rows.map(job=><article key={job.id} className="job-row">
     <div className="d-flex gap-3 align-items-start"><div className="job-icon"><Icon name={job.status==='completed'?'check-lg':job.status==='failed'?'exclamation-lg':'film'}/></div><div className="flex-grow-1 overflow-hidden"><div className="d-flex align-items-center flex-wrap gap-2"><strong className="job-title break-text">{job.title}</strong><span className={'badge '+statusClass[job.status]}>{statusLabel[job.status]}</span></div><div className="small text-secondary break-text">{new Date(job.createdAt).toLocaleString('zh-TW')} · {job.options.mode==='av'?'影片＋音訊':job.options.mode==='audio'?'音訊':job.options.mode==='video'?'影片':job.options.mode==='subtitles'?'字幕':'縮圖'} · {job.directory}</div>
     {job.progress&&<div className="mt-2"><div className="progress" role="progressbar" aria-label="目前串流下載進度" aria-valuenow={job.progress.percent??undefined} aria-valuemin={0} aria-valuemax={100}><div className={'progress-bar '+(job.progress.percent===null?'progress-bar-striped progress-bar-animated':'')} style={{width:(job.progress.percent??100)+'%'}}/></div><div className="meta small text-secondary mt-1"><span>{job.progress.percent==null?'處理中':Math.round(job.progress.percent)+'%'}</span><span>{fmtSize(job.progress.bytes)} / {fmtSize(job.progress.total)}</span><span>{job.progress.speed?fmtSize(job.progress.speed)+'/s':'—'}</span><span>剩餘 {fmtTime(job.progress.eta)}</span></div></div>}
     {job.files.length>0&&<details className="small mt-2"><summary>{job.files.length} 個輸出檔案</summary>{job.files.map(f=><div key={f} className="break-text">{f}</div>)}</details>}
     {job.logs.length>0&&<details className="small mt-2" open={job.status==='failed'||undefined}><summary>引擎訊息</summary><pre className="job-log">{job.logs.join('\n')}</pre></details>}
     </div><div className="job-actions d-flex flex-wrap gap-1">
     {['queued','downloading','processing'].includes(job.status)&&<><button className="btn btn-sm btn-outline-secondary" disabled={disable} onClick={()=>jobAction(job.id,'pause')} title="暫停"><Icon name="pause-fill"/> 暫停</button><button className="btn btn-sm btn-outline-danger" disabled={disable} onClick={()=>jobAction(job.id,'cancel')}><Icon name="x-lg"/> 取消</button></>}
     {!activeStatus.includes(job.status)&&<><button className="btn btn-sm btn-outline-primary" disabled={disable} onClick={()=>jobAction(job.id,'retry')}><Icon name="arrow-repeat"/> {job.status==='paused'||job.status==='interrupted'?'繼續':'重試'}</button><button className="btn btn-sm btn-outline-secondary" disabled={disable} onClick={()=>openFolder(job.id)}><Icon name="folder2-open"/></button></>}
     </div></div></article>)}</div>}
   </section>
   <footer className="d-flex flex-wrap justify-content-between gap-2 mt-4 text-secondary small"><span>DeepMedia Downloader · v1.0.0</span><span><Icon name="lock"/> 僅在 localhost 運行 · 不使用雲端下載服務</span></footer>
  </main>
 </div>
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>)
