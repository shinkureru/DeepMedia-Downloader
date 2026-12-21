import {test} from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import {validateUrl,validateOptions,downloadArgs,metadataArgs,parseEngineLine,formatSelector,publicMetadata} from '../backend/engine.mjs'
const url='https://www.youtube.com/watch?v=example'
test('HTTP(S) URL only and no credentials',()=>{
 assert.equal(validateUrl(url),url)
 for(const value of ['--exec=bad','file:///tmp/test','https://a:b@example.com','https://a.com\n--exec','not-a-url',null])assert.throws(()=>validateUrl(value))
})
test('options reject injection and unsupported values',()=>{
 for(const input of [{mode:'other'},{videoId:'--exec'},{audioId:'1+2'},{naming:'../../x'},{fragmentConcurrency:10},{playlist:'yes'},{languages:'en;echo'},{rateLimit:'--exec'}])assert.throws(()=>validateOptions(input))
})
test('highest quality default uses stream copy and end-of-options',()=>{
 const args=downloadArgs(url,{},path.resolve('out'))
 assert.equal(args[args.indexOf('-f')+1],'bv+ba/b')
 assert.deepEqual(args.slice(-2),['--',url]);assert.ok(args.includes('--continue'));assert.ok(args.includes('--no-overwrites'));assert.ok(args.includes('--ignore-config'));assert.ok(args.includes('--no-plugin-dirs'))
 assert.ok(!args.includes('--recode-video'))
})
test('format caps and exact IDs',()=>{
 assert.equal(formatSelector(validateOptions({height:'2160',fps:'60',videoCodec:'av1'})),'bv[height<=2160][fps<=60][vcodec^=av01]+ba/b[height<=2160][fps<=60][vcodec^=av01]')
 assert.equal(formatSelector(validateOptions({videoId:'399',audioId:'251'})),'399+251')
 assert.equal(formatSelector(validateOptions({mode:'audio',audioId:'251'})),'251')
})
test('subtitle and thumbnail only skip media',()=>{
 const args=downloadArgs(url,{mode:'subtitles',autoSubtitles:true,playlist:true,playlistItems:'1:3'},path.resolve('out'))
 for(const x of ['--skip-download','--write-subs','--write-auto-subs','--yes-playlist','--playlist-items'])assert.ok(args.includes(x))
 assert.ok(!args.includes('-f'))
 assert.ok(downloadArgs(url,{mode:'thumbnail'},path.resolve('out')).includes('--write-thumbnail'))
})
test('audio conversion is explicit, container remux does not recode',()=>{
 const args=downloadArgs(url,{mode:'audio',audioFormat:'mp3'},path.resolve('out'));assert.ok(args.includes('-x'));assert.ok(args.includes('mp3'))
 assert.ok(!downloadArgs(url,{mode:'audio'},path.resolve('out')).includes('-x'))
 const video=downloadArgs(url,{container:'mkv'},path.resolve('out'));assert.ok(video.includes('--merge-output-format'));assert.ok(video.includes('--remux-video'))
})
test('playlist preview limited, input path must be absolute',()=>{
 assert.ok(metadataArgs(url,true).includes('--flat-playlist'));assert.ok(metadataArgs(url,false).includes('--no-playlist'))
 assert.throws(()=>downloadArgs(url,{},'relative'))
})
test('structured progress/file output and log redaction',()=>{
 const out=parseEngineLine('DM_PROGRESS:{"downloaded_bytes":50,"total_bytes":100,"speed":12,"eta":4}')
 assert.equal(out.percent,50);assert.equal(out.stage,'downloading');assert.equal(out.speed,12)
 assert.equal(parseEngineLine('DM_POST:{"status":"started"}').stage,'processing')
 assert.deepEqual(parseEngineLine('DM_FILE:"C:/my video.mp4"'),{type:'file',path:'C:/my video.mp4'})
 assert.match(parseEngineLine('ERROR https://example.com/?secret=yes').message,/網址已隱藏/)
 assert.equal(parseEngineLine('DM_PROGRESS:bad').type,'log')
})
test('public metadata omits stream URL, headers and cookies',()=>{
 const m=publicMetadata({title:'demo',formats:[{format_id:'1',url:'https://secret',http_headers:{Cookie:'secret'},height:1080,vcodec:'h264',acodec:'none'}],thumbnail:'http://notsecure'})
 assert.equal(m.formats[0].height,1080);assert.equal(m.thumbnail,'');assert.equal(Object.hasOwn(m.formats[0],'url'),false)
})

test('section validates times and keeps distinct filename',()=>{
 const args=downloadArgs(url,{section:'00:00:01-00:00:03'},path.resolve('out'));assert.equal(args[args.indexOf('--download-sections')+1],'*00:00:01-00:00:03');assert.match(args[args.indexOf('-o')+1],/section 00-00-01/);assert.throws(()=>validateOptions({section:'00:00:03-00:00:01'}));assert.throws(()=>validateOptions({section:'00:00:01-00:00:03',playlist:true}));
})
