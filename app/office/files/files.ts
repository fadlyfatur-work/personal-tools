import {ToolsRequestError} from '@/lib/tools/client'

export type Room={id:string;name:string;description:string;active:boolean;revision:number;pin_configured:boolean;unlocked:boolean}
export type FileItem={id:string;name:string;size_bytes:number;mime:string;url:string|null;created_at:string}

export const MAX_BYTES=50*1024*1024
export const PIN_PATTERN=/^\d{5,12}$/
export const pinInput={type:'password',inputMode:'numeric',pattern:'[0-9]{5,12}',minLength:5,maxLength:12} as const

export const formatSize=(bytes:number)=>bytes<1024?`${bytes} B`:bytes<1048576?`${(bytes/1024).toFixed(1)} KB`:`${(bytes/1048576).toFixed(1)} MB`
export const formatDate=(value:string)=>new Date(value).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'})
export const json=(body:unknown,method='POST'):RequestInit=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
export const message=(err:unknown)=>err instanceof ToolsRequestError||err instanceof Error?err.message:'Tindakan belum berhasil. Coba lagi.'
export const matches=(text:string,query:string)=>text.toLocaleLowerCase('id').includes(query.trim().toLocaleLowerCase('id'))

export function roomWizardCanNext(step:0|1|2,draft:{name:string;pin:string}){
  if(step===0)return Boolean(draft.name.trim())
  if(step===1)return PIN_PATTERN.test(draft.pin)
  return true
}

export function pickItem<T extends {id:string}>(items:T[]|null,id:string|null):T|null{
  return items&&id?items.find(item=>item.id===id)??null:null
}
