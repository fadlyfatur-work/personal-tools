'use client'
import {useState,type FormEvent} from 'react'
import {FileArrowUp,LinkSimple} from '@phosphor-icons/react'
import {toolsRequest} from '@/lib/tools/client'
import {Spinner,ui} from '@/app/office/ui'
import {MAX_BYTES,json,message} from './files'
import f from './files.module.css'

// XHR instead of supabase-js so the upload can report progress.
function uploadWithProgress(signedUrl:string,file:File,onProgress:(percent:number)=>void){
  return new Promise<void>((resolve,reject)=>{
    const body=new FormData();body.append('cacheControl','3600');body.append('',file)
    const xhr=new XMLHttpRequest()
    xhr.open('PUT',signedUrl)
    xhr.setRequestHeader('x-upsert','false')
    xhr.setRequestHeader('apikey',process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY||'')
    xhr.upload.onprogress=event=>{if(event.lengthComputable)onProgress(Math.min(99,Math.round(event.loaded/event.total*100)))}
    xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(new Error('Unggah gagal. Coba lagi.'))
    xhr.onerror=()=>reject(new Error('Koneksi terputus saat mengunggah. Coba lagi.'))
    xhr.send(body)
  })
}

export function AddItemForm({roomId,onBusy,onAdded,extra}:{roomId:string;onBusy(busy:boolean):void;onAdded():Promise<void>|void;extra?:React.ReactNode}){
  const[kind,setKind]=useState<'file'|'url'>('file'),[name,setName]=useState(''),[url,setUrl]=useState(''),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState<number|null>(null)
  async function submit(event:FormEvent){
    event.preventDefault();setBusy(true);onBusy(true);setError('')
    try{
      if(kind==='url')await toolsRequest(`/api/files/admin/rooms/${roomId}/items`,json({name,url}))
      else{
        if(!file)throw new Error('Pilih file terlebih dahulu.')
        if(file.size>MAX_BYTES)throw new Error('File melebihi 50 MB.')
        setProgress(0)
        const slot=await toolsRequest<{id:string;signedUrl:string}>(`/api/files/admin/rooms/${roomId}/items`,json({name,size:file.size,mime:file.type,file_name:file.name}))
        await uploadWithProgress(slot.signedUrl,file,setProgress)
        await toolsRequest(`/api/files/admin/rooms/${roomId}/items/${slot.id}/complete`,{method:'POST'})
        setProgress(100)
      }
      await onAdded()
    }catch(err){setError(message(err));setProgress(null)}finally{setBusy(false);onBusy(false)}
  }
  return <form className={f.form} onSubmit={submit}>
    <label className={ui.label}>Nama dokumen<input className={ui.input} required maxLength={200} autoFocus value={name} onChange={event=>setName(event.target.value)}/></label>
    <fieldset className={f.kind}><legend className={ui.label}>Jenis</legend>
      <label><input type="radio" name="kind" value="file" checked={kind==='file'} onChange={()=>setKind('file')}/><FileArrowUp size={16} aria-hidden="true"/>File</label>
      <label><input type="radio" name="kind" value="url" checked={kind==='url'} onChange={()=>setKind('url')}/><LinkSimple size={16} aria-hidden="true"/>URL</label>
    </fieldset>
    {kind==='file'
      ?<label className={ui.label}>File (maks. 50 MB)<input className={ui.input} type="file" required onChange={event=>{const next=event.target.files?.[0]||null;setFile(next);if(next&&!name)setName(next.name.replace(/\.[^.]+$/,''))}}/></label>
      :<label className={ui.label}>Alamat URL<input className={ui.input} type="url" required placeholder="https://" maxLength={2000} value={url} onChange={event=>setUrl(event.target.value)}/></label>}
    {progress!==null&&<div className={f.upload} role="status" aria-live="polite"><Spinner label="Mengunggah"/><span>{progress<100?`Mengunggah ${progress}%`:'Selesai'}</span><div className={f.uploadBar} aria-hidden="true"><span style={{width:`${progress}%`}}/></div></div>}
    {error&&<p role="alert" className={ui.error}>{error}</p>}
    <div className={f.actions}>{extra}<button className={ui.button} disabled={busy}>{busy?(kind==='file'?`Mengunggah${progress!==null?` ${progress}%`:'…'}`:'Menyimpan…'):'Simpan'}</button></div>
  </form>
}
