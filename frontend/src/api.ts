export async function request<T>(path:string,token?:string,body?:unknown):Promise<T>{
 const response=await fetch('/api'+path,{cache:'no-store',...(body!==undefined?{method:'POST',headers:{'Content-Type':'application/json','X-DeepMedia-Token':token||''},body:JSON.stringify(body)}:{})})
 const data=await response.json()
 if(!response.ok)throw new Error(typeof data.error==='string'?data.error:'操作失敗')
 return data as T
}
