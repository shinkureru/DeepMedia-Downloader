export type Mode='av'|'video'|'audio'|'subtitles'|'thumbnail'
export type Options={
 mode:Mode; height:string; container:string; audioFormat:string; videoId:string; audioId:string;
 videoCodec:string;audioCodec:string;playlist:boolean;subtitles:boolean;autoSubtitles:boolean;
 thumbnail:boolean;metadata:boolean; languages:string;naming:string; fps:string;hdr:boolean;
 playlistItems:string;rateLimit:string;fragmentConcurrency:number;section:string
}
export type Format={id:string;ext:string;resolution:string;width:number|null;height:number|null;fps:number|null;vcodec:string;acodec:string;dynamicRange:string|null;size:number|null;abr:number|null;note:string}
export type Media={id:string;title:string;uploader:string;duration:number|null;thumbnail:string;formats:Format[];playlist:boolean;entries:{id:string;title:string;duration:number|null}[];count:number|null}
export type ToolStatus={ytDlp:string|null;ffmpeg:string|null;ffprobe:string|null;node:string;managed:boolean}
export type Progress={stage:string;percent:number|null;bytes:number|null;total:number|null;speed:number|null;eta:number|null}
export type Status='queued'|'downloading'|'processing'|'stopping'|'completed'|'failed'|'paused'|'cancelled'|'interrupted'
export type Job={id:string;url:string;title:string;options:Options;directory:string;status:Status;createdAt:string;startedAt:string|null;finishedAt:string|null;progress:Progress|null;files:string[];logs:string[]}
export type Settings={directory:string;naming:string}
export type Snapshot={settings:Settings;jobs:Job[];updating:boolean}
export type Bootstrap=Snapshot&{token:string;tools:ToolStatus}
export const defaultOptions:Options={mode:'av',height:'best',container:'auto',audioFormat:'original',videoId:'',audioId:'',videoCodec:'auto',audioCodec:'auto',playlist:false,subtitles:false,autoSubtitles:false,thumbnail:false,metadata:false,languages:'zh.*,en.*',naming:'title',fps:'any',hdr:false,playlistItems:'',rateLimit:'',fragmentConcurrency:1,section:''}
