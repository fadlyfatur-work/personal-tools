'use client'
import {useCallback,useEffect,useState} from 'react'
import {FileText,GearSix,LockSimple} from '@phosphor-icons/react'
import {toolsRequest,ToolsRequestError} from '@/lib/tools/client'
import type {AccessTag,DocumentTemplate} from '@/lib/documents/types'
import {DocumentAccess,type DocumentGrant} from './document-access'
import {TemplateForm} from './template-form'
import {EmptyState,SidePanel,Skeleton,Toolbar,ui} from '@/app/office/ui'
import styles from './documents.module.css'

const json=(body:unknown,method='PATCH'):RequestInit=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})

function Settings({onChanged}:{onChanged:()=>void}){
  const[tag,setTag]=useState<AccessTag|null>(null),[templates,setTemplates]=useState<DocumentTemplate[]>([]),[names,setNames]=useState<Record<string,string>>({}),[pin,setPin]=useState('')
  const[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const load=useCallback(()=>Promise.all([toolsRequest<AccessTag[]>('/api/documents/admin/tags'),toolsRequest<DocumentTemplate[]>('/api/documents/admin/templates')]).then(([tags,list])=>{
    const active=list.filter(item=>item.status==='published'||item.status==='inactive')
    setTag(tags.find(item=>item.id===active[0]?.access_tag_id)||tags.find(item=>item.active)||null);setTemplates(active);setNames(Object.fromEntries(active.map(item=>[item.id,item.name])))
  }),[])
  useEffect(()=>{load().catch(err=>setError(err.message))},[load])
  async function action(work:()=>Promise<void>,message:string){
    setBusy(true);setError('');setNotice('')
    try{await work();await load();onChanged();setNotice(message)}catch(err){setError(err instanceof ToolsRequestError||err instanceof Error?err.message:'Tindakan belum berhasil.')}finally{setBusy(false)}
  }
  const changePin=()=>{
    if(!tag||!window.confirm('Ganti PIN generator surat? PIN lama langsung tidak berlaku dan semua akses yang terbuka berakhir.'))return
    void action(async()=>{await toolsRequest(`/api/documents/admin/tags/${tag.id}`,json({name:tag.name,kind:tag.kind,organization:tag.organization,division:tag.division,pin,revision:tag.revision}));setPin('')},'PIN diganti. Berikan PIN baru kepada pengguna.')
  }
  const rename=(item:DocumentTemplate)=>void action(()=>toolsRequest(`/api/documents/admin/templates/${item.id}`,json({code:item.code,name:names[item.id],kind:item.kind,organization:item.organization,division:item.division,description:item.description,access_tag_id:item.access_tag_id,revision:item.revision})),'Nama disimpan.')
  const toggle=(item:DocumentTemplate)=>void action(()=>item.status==='published'
    ?toolsRequest(`/api/documents/admin/templates/${item.id}`,json({revision:item.revision,status:'inactive'}))
    :toolsRequest(`/api/documents/admin/templates/${item.id}/publish`,json({revision:item.revision,version_id:item.active_version_id,reviewed:true},'POST')),
    item.status==='published'?'Surat dinonaktifkan.':'Surat diaktifkan.')
  return <>
    {error&&<p role="alert" className={ui.error}>{error}</p>}{notice&&<p role="status" className={ui.success}>{notice}</p>}
    <form onSubmit={event=>{event.preventDefault();changePin()}}>
      <label className={ui.label}>PIN baru (5–12 digit angka)<input className={ui.input} type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{5,12}" minLength={5} maxLength={12} required value={pin} onChange={event=>setPin(event.target.value)}/></label>
      <button className={ui.button} disabled={busy||!tag}>Ganti PIN</button>
      {!tag&&<p className={ui.muted}>Kelompok akses belum ada. Jalankan skrip penyiapan terlebih dahulu.</p>}
    </form>
    <h3 className={styles.settingsHead}>Surat</h3>
    {!templates.length&&<p className={ui.muted}>Belum ada surat. Jalankan skrip penyiapan terlebih dahulu.</p>}
    {templates.map(item=><form key={item.id} className={styles.entry} onSubmit={event=>{event.preventDefault();rename(item)}}>
      <label className={ui.label}>Nama tombol ({item.code})<input className={ui.input} required maxLength={160} value={names[item.id]??''} onChange={event=>setNames({...names,[item.id]:event.target.value})}/></label>
      <div className={styles.actions}>
        <button className={ui.secondary} disabled={busy||!names[item.id]?.trim()||names[item.id]===item.name}>Simpan nama</button>
        <button type="button" className={item.status==='published'?ui.danger:ui.button} disabled={busy||!item.active_version_id} onClick={()=>toggle(item)}>{item.status==='published'?'Nonaktifkan':'Aktifkan'}</button>
        <span className={ui.muted}>{item.status==='published'?'Aktif':'Nonaktif'}</span>
      </div>
    </form>)}
  </>
}

export function LetterPicker({templates,selected,onSelect}:{templates:Pick<DocumentTemplate,'id'|'code'|'name'>[];selected:string|null;onSelect(code:string):void}){
  return <div className={styles.picker} role="group" aria-label="Pilih surat">{templates.map(template=><button key={template.id} type="button" aria-pressed={selected===template.code} className={styles.pick} onClick={()=>onSelect(template.code)}><FileText size={18} aria-hidden="true"/>{template.name}</button>)}</div>
}

export function Generators({access,reset,lock}:{access:DocumentGrant;reset:()=>void;lock:()=>Promise<void>}){
  const admin=access.admin
  const[templates,setTemplates]=useState<DocumentTemplate[]|null>(null),[error,setError]=useState(''),[showSettings,setShowSettings]=useState(false),[tick,setTick]=useState(0)
  // Old links (/documents/<kode>) land here with ?surat=; selection then stays in state, never in the URL.
  const[selected,setSelected]=useState<string|null>(()=>typeof window==='undefined'?null:new URLSearchParams(window.location.search).get('surat'))
  useEffect(()=>{
    const controller=new AbortController()
    toolsRequest<DocumentTemplate[]>('/api/documents/templates',{signal:controller.signal}).then(data=>{if(!controller.signal.aborted){setTemplates(data);setError('')}}).catch(err=>{
      if(controller.signal.aborted)return
      if(err instanceof ToolsRequestError&&err.status===401)reset();else setError(err.message)
    })
    return()=>controller.abort()
  },[tick,reset])
  const until=access.expiresAt?new Date(access.expiresAt*1000).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}):''
  return <>
    <Toolbar title="Generator surat">
      <span className={ui.muted}>{admin?'Mode admin':`Akses terbuka${until?` · sampai ${until}`:''}`}</span>
      {admin&&<button type="button" className={ui.ghost} aria-expanded={showSettings} onClick={()=>setShowSettings(value=>!value)}><GearSix size={16} aria-hidden="true"/>Pengaturan</button>}
      <button type="button" className={ui.ghost} onClick={()=>void lock()}><LockSimple size={16} aria-hidden="true"/>Kunci</button>
    </Toolbar>
    <div className={styles.split}>
      <div className={`${ui.page} ${styles.page} ${styles.embedded} ${styles.generator}`}>
        {error&&<div role="alert" className={ui.error}>{error} <button className={ui.secondary} onClick={()=>setTick(value=>value+1)}>Coba lagi</button></div>}
        {!templates&&!error&&<Skeleton rows={3}/>}
        {templates&&!templates.length&&<EmptyState title={admin?'Belum ada surat aktif. Aktifkan surat lewat Pengaturan.':'Belum ada surat aktif. Hubungi pengelola untuk mengaktifkannya.'} action={admin?<button type="button" className={ui.button} onClick={()=>setShowSettings(true)}>Buka Pengaturan</button>:undefined}/>}
        {!!templates?.length&&<LetterPicker templates={templates} selected={selected} onSelect={setSelected}/>}
        {!!templates?.length&&!templates.some(template=>template.code===selected)&&<p className={ui.muted}>Pilih surat di atas untuk mulai mengisi.</p>}
        {selected&&templates?.some(template=>template.code===selected)&&<TemplateForm key={selected} code={selected} reset={reset} onBack={()=>setSelected(null)}/>}
      </div>
      {admin&&<SidePanel title="Pengaturan" open={showSettings} onClose={()=>setShowSettings(false)}>
        {showSettings&&<Settings onChanged={()=>setTick(value=>value+1)}/>}
      </SidePanel>}
    </div>
  </>
}
export default function DocumentsPage(){
  return <DocumentAccess>{(access,reset,lock)=><Generators access={access} reset={reset} lock={lock}/>}</DocumentAccess>
}
