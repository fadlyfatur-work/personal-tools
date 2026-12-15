'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {ArrowLeft,FileArrowUp,FolderOpen,GearSix,LinkSimple,LockSimple,MagnifyingGlass,Plus,X} from '@phosphor-icons/react'
import {toolsRequest,ToolsRequestError} from '@/lib/tools/client'
import {SuiteFrame} from '@/app/tools/components/suite-frame'
import docs from '../documents/documents.module.css'
import styles from './files.module.css'

type Room={id:string;name:string;description:string;active:boolean;revision:number;pin_configured:boolean;unlocked:boolean}
type FileItem={id:string;name:string;size_bytes:number;mime:string;url:string|null;created_at:string}
const MAX_BYTES=50*1024*1024
const formatSize=(bytes:number)=>bytes<1024?`${bytes} B`:bytes<1048576?`${(bytes/1024).toFixed(1)} KB`:`${(bytes/1048576).toFixed(1)} MB`
const formatDate=(value:string)=>new Date(value).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'})
const json=(body:unknown,method='POST'):RequestInit=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
const message=(err:unknown)=>err instanceof ToolsRequestError||err instanceof Error?err.message:'Tindakan belum berhasil. Coba lagi.'
const matches=(text:string,query:string)=>text.toLocaleLowerCase('id').includes(query.trim().toLocaleLowerCase('id'))
function SearchBox({value,onChange,label}:{value:string;onChange:(value:string)=>void;label:string}){
  return <label className={styles.search}><MagnifyingGlass size={16} aria-hidden="true"/><span className="sr-only">{label}</span><input type="search" placeholder={label} value={value} onChange={event=>onChange(event.target.value)}/></label>
}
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
function Spinner({label}:{label?:string}){return <span className={styles.spinner} role={label?'status':undefined} aria-label={label}/>}
const pinInput={type:'password',inputMode:'numeric',pattern:'[0-9]{5,12}',minLength:5,maxLength:12} as const

function RoomForm({room,onSaved,onCancel}:{room?:Room;onSaved:(room:Room)=>void;onCancel:()=>void}){
  const[form,setForm]=useState({name:room?.name||'',description:room?.description||'',pin:''}),[busy,setBusy]=useState(false),[error,setError]=useState('')
  async function save(event:React.FormEvent){
    event.preventDefault()
    if(form.pin&&room&&!window.confirm('Ganti PIN ruang? Semua akses dengan PIN lama berakhir.'))return
    setBusy(true);setError('')
    try{onSaved(await toolsRequest<Room>(room?`/api/files/admin/rooms/${room.id}`:'/api/files/admin/rooms',json({name:form.name,description:form.description,pin:form.pin||undefined,revision:room?.revision},room?'PATCH':'POST')))}
    catch(err){setError(message(err))}finally{setBusy(false)}
  }
  return <form className={docs.panel} onSubmit={save}>
    <h2>{room?'Pengaturan ruang':'Ruang baru'}</h2>
    <div className={docs.grid}>
      <label className={docs.label}>Nama ruang<input className={docs.input} required maxLength={100} value={form.name} onChange={event=>setForm({...form,name:event.target.value})}/></label>
      <label className={docs.label}>{room?'PIN baru (kosongkan jika tetap)':'PIN (5–12 digit)'}<input className={docs.input} {...pinInput} autoComplete="new-password" required={!room} value={form.pin} onChange={event=>setForm({...form,pin:event.target.value})}/></label>
    </div>
    <label className={docs.label}>Keterangan<input className={docs.input} maxLength={500} value={form.description} onChange={event=>setForm({...form,description:event.target.value})}/></label>
    {error&&<p role="alert" className={docs.error}>{error}</p>}
    <div className={docs.actions}><button className={docs.button} disabled={busy}>{busy&&<Spinner/>}{busy?'Menyimpan…':'Simpan'}</button><button type="button" className={docs.secondary} onClick={onCancel}>Batal</button></div>
  </form>
}

function PinForm({room,onUnlocked}:{room:Room;onUnlocked:()=>void}){
  const[pin,setPin]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
  async function submit(event:React.FormEvent){
    event.preventDefault();setBusy(true);setError('')
    try{await toolsRequest(`/api/files/rooms/${room.id}/access`,json({pin}));onUnlocked()}catch(err){setError(message(err))}finally{setBusy(false)}
  }
  return <form className={`${docs.panel} ${styles.pinForm}`} onSubmit={submit}>
    <label className={docs.label}>PIN ruang {room.name}<input className={docs.input} {...pinInput} autoComplete="off" required autoFocus value={pin} onChange={event=>setPin(event.target.value)}/></label>
    {error&&<p role="alert" className={docs.error}>{error}</p>}
    <button className={docs.button} disabled={busy}>{busy&&<Spinner/>}{busy?'Memeriksa…':'Buka ruang'}</button>
  </form>
}

function AddItemDialog({roomId,open,onClose,onAdded}:{roomId:string;open:boolean;onClose:()=>void;onAdded:()=>Promise<void>}){
  const dialog=useRef<HTMLDialogElement>(null)
  const[kind,setKind]=useState<'file'|'url'>('file'),[name,setName]=useState(''),[url,setUrl]=useState(''),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState<number|null>(null)
  useEffect(()=>{const node=dialog.current;if(!node)return;if(open&&!node.open)node.showModal();if(!open&&node.open)node.close()},[open])
  function reset(){setKind('file');setName('');setUrl('');setFile(null);setError('');setProgress(null)}
  async function submit(event:React.FormEvent){
    event.preventDefault();setBusy(true);setError('')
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
      await onAdded();reset();onClose()
    }catch(err){setError(message(err));setProgress(null)}finally{setBusy(false)}
  }
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="add-item-title" onClose={()=>{if(!busy){reset();onClose()}}} onCancel={event=>{if(busy)event.preventDefault()}}>
    <form onSubmit={submit}>
      <div className={styles.dialogHead}><h2 id="add-item-title">Tambah dokumen</h2><button type="button" className={docs.ghost} aria-label="Tutup" disabled={busy} onClick={()=>{reset();onClose()}}><X size={18} aria-hidden="true"/></button></div>
      <label className={docs.label}>Nama dokumen<input className={docs.input} required maxLength={200} autoFocus value={name} onChange={event=>setName(event.target.value)}/></label>
      <fieldset className={styles.kind}><legend>Jenis</legend>
        <label><input type="radio" name="kind" value="file" checked={kind==='file'} onChange={()=>setKind('file')}/><FileArrowUp size={16} aria-hidden="true"/>File</label>
        <label><input type="radio" name="kind" value="url" checked={kind==='url'} onChange={()=>setKind('url')}/><LinkSimple size={16} aria-hidden="true"/>URL</label>
      </fieldset>
      {kind==='file'
        ?<label className={docs.label}>File (maks. 50 MB)<input className={docs.input} type="file" required onChange={event=>{const next=event.target.files?.[0]||null;setFile(next);if(next&&!name)setName(next.name.replace(/\.[^.]+$/,''))}}/></label>
        :<label className={docs.label}>Alamat URL<input className={docs.input} type="url" required placeholder="https://" maxLength={2000} value={url} onChange={event=>setUrl(event.target.value)}/></label>}
      {progress!==null&&<div className={styles.upload} role="status" aria-live="polite"><Spinner/><span>{progress<100?`Mengunggah ${progress}%`:'Selesai'}</span><div className={styles.uploadBar} aria-hidden="true"><span style={{width:`${progress}%`}}/></div></div>}
      {error&&<p role="alert" className={docs.error}>{error}</p>}
      <div className={docs.actions}><button className={docs.button} disabled={busy}>{busy&&<Spinner/>}{busy?(kind==='file'?`Mengunggah${progress!==null?` ${progress}%`:'…'}`:'Menyimpan…'):'Simpan'}</button><button type="button" className={docs.secondary} disabled={busy} onClick={()=>{reset();onClose()}}>Batal</button></div>
    </form>
  </dialog>
}

function RoomView({room,admin,onBack,onChanged}:{room:Room;admin:boolean;onBack:()=>void;onChanged:(room?:Room)=>void}){
  const[items,setItems]=useState<FileItem[]|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(''),[panel,setPanel]=useState<''|'settings'>(''),[adding,setAdding]=useState(false),[query,setQuery]=useState('')
  const load=useCallback(()=>toolsRequest<{items:FileItem[]}>(`/api/files/rooms/${room.id}/items`).then(data=>setItems(data.items)),[room.id])
  useEffect(()=>{load().catch(err=>{if(err instanceof ToolsRequestError&&err.status===401)onChanged({...room,unlocked:false});else setError(message(err))})},[load,room,onChanged])
  async function run(key:string,work:()=>Promise<void>,done?:string){setBusy(key);setError('');setNotice('');try{await work();if(done)setNotice(done)}catch(err){setError(message(err))}finally{setBusy('')}}
  const open=(item:FileItem)=>run(item.id,async()=>{
    const{url,external}=await toolsRequest<{url:string;external?:boolean}>(`/api/files/rooms/${room.id}/items/${item.id}/download`)
    if(external)window.open(url,'_blank','noopener,noreferrer');else window.location.assign(url)
  })
  const remove=(item:FileItem)=>{if(window.confirm(`Hapus "${item.name}"?`))void run(item.id,async()=>{await toolsRequest(`/api/files/admin/rooms/${room.id}/items/${item.id}`,{method:'DELETE'});await load()})}
  const patch=(body:Record<string,unknown>,done:string,confirm?:string)=>{if(!confirm||window.confirm(confirm))void run('room',async()=>{onChanged({...await toolsRequest<Room>(`/api/files/admin/rooms/${room.id}`,json({...body,name:room.name,revision:room.revision},'PATCH')),unlocked:true})},done)}
  const deleteRoom=()=>{if(window.confirm(`Hapus ruang "${room.name}" beserta semua isinya? Tindakan ini tidak dapat dibatalkan.`))void run('room',async()=>{await toolsRequest(`/api/files/admin/rooms/${room.id}`,{method:'DELETE'});onChanged();onBack()})}
  const lock=()=>void run('lock',async()=>{await toolsRequest(`/api/files/rooms/${room.id}/access`,{method:'DELETE'});onChanged({...room,unlocked:false})})
  return <div className={docs.generator}>
    <div className={docs.toolbar}>
      <button className={docs.ghost} onClick={onBack}><ArrowLeft size={16} aria-hidden="true"/>Semua ruang</button>
      <div className={docs.toolbarActions}>
        {admin&&<button className={docs.ghost} aria-expanded={panel==='settings'} onClick={()=>setPanel(panel==='settings'?'':'settings')}><GearSix size={16} aria-hidden="true"/>Pengaturan</button>}
        {!admin&&<button className={docs.ghost} disabled={busy==='lock'} onClick={lock}><LockSimple size={16} aria-hidden="true"/>Kunci</button>}
      </div>
    </div>
    {admin&&panel==='settings'&&<>
      <RoomForm key={room.revision} room={room} onSaved={saved=>{onChanged({...saved,unlocked:true});setPanel('');setNotice('Ruang disimpan.')}} onCancel={()=>setPanel('')}/>
      <div className={docs.actions}>
        <button className={docs.secondary} disabled={!!busy||!room.pin_configured} onClick={()=>patch({revoke:true},'PIN dicabut.','Cabut PIN dan akhiri semua akses yang terbuka?')}>Cabut PIN</button>
        <button className={docs.secondary} disabled={!!busy} onClick={()=>patch({active:!room.active},room.active?'Ruang dinonaktifkan.':'Ruang diaktifkan.',room.active?'Nonaktifkan ruang? Akses yang terbuka berakhir.':undefined)}>{room.active?'Nonaktifkan':'Aktifkan'}</button>
        <button className={docs.remove} disabled={!!busy} onClick={deleteRoom}>Hapus ruang</button>
      </div>
    </>}
    {admin&&<AddItemDialog roomId={room.id} open={adding} onClose={()=>setAdding(false)} onAdded={async()=>{await load();setNotice('Dokumen ditambahkan.')}}/>}
    <section className={docs.panel}>
      <div className={styles.roomHead}>
        <div><h2>{room.name}</h2>{room.description&&<p className={docs.help}>{room.description}</p>}</div>
        {admin&&<button className={docs.button} aria-haspopup="dialog" onClick={()=>setAdding(true)}><Plus size={16} aria-hidden="true"/>Tambah</button>}
      </div>
      {!!items?.length&&<SearchBox value={query} onChange={setQuery} label="Cari nama dokumen"/>}
      {error&&<p role="alert" className={docs.error}>{error}</p>}{notice&&<p role="status" className={docs.success}>{notice}</p>}
      {!items&&!error&&<p role="status" className={styles.loading}><Spinner/>Memuat isi ruang…</p>}
      {items&&!items.length&&<p className={docs.muted}>{admin?'Belum ada isi. Klik Tambah untuk mengunggah file atau menyimpan URL.':'Ruang ini belum berisi berkas.'}</p>}
      {!!items?.length&&!items.some(item=>matches(item.name,query))&&<p className={docs.muted}>Tidak ada dokumen bernama &quot;{query}&quot;.</p>}
      {!!items?.some(item=>matches(item.name,query))&&<table className={styles.table}><thead><tr><th>Nama</th><th>Jenis / ukuran</th><th>Ditambahkan</th><th><span className="sr-only">Aksi</span></th></tr></thead><tbody>{items.filter(item=>matches(item.name,query)).map(item=><tr key={item.id}>
        <td>{item.name}</td><td>{item.url?'Tautan':formatSize(item.size_bytes)}</td><td>{formatDate(item.created_at)}</td>
        <td><div className={styles.rowActions}><button className={docs.secondary} disabled={busy===item.id} onClick={()=>void open(item)}>{busy===item.id&&<Spinner/>}{item.url?'Buka':'Unduh'}</button>{admin&&<button className={docs.remove} disabled={busy===item.id} onClick={()=>remove(item)}>Hapus</button>}</div></td>
      </tr>)}</tbody></table>}
    </section>
  </div>
}

function Rooms(){
  const[data,setData]=useState<{admin:boolean;rooms:Room[]}|null>(null),[error,setError]=useState(''),[selectedId,setSelectedId]=useState(''),[creating,setCreating]=useState(false),[query,setQuery]=useState('')
  const load=useCallback(()=>toolsRequest<{admin:boolean;rooms:Room[]}>('/api/files/rooms').then(setData).catch(err=>setError(message(err))),[])
  useEffect(()=>{void load()},[load])
  const changed=useCallback((room?:Room)=>{
    if(room)setData(current=>current&&{...current,rooms:current.rooms.map(item=>item.id===room.id?room:item)})
    else void load()
  },[load])
  const selected=data?.rooms.find(room=>room.id===selectedId)
  if(selected&&data)return selected.unlocked
    ?<RoomView room={selected} admin={data.admin} onBack={()=>setSelectedId('')} onChanged={changed}/>
    :<div className={docs.generator}><div className={docs.toolbar}><button className={docs.ghost} onClick={()=>setSelectedId('')}><ArrowLeft size={16} aria-hidden="true"/>Semua ruang</button></div><PinForm room={selected} onUnlocked={()=>changed({...selected,unlocked:true})}/></div>
  return <div className={docs.generator}>
    {data?.admin&&<div className={docs.toolbar}><p className={docs.toolbarStatus}>Mode admin</p><div className={docs.toolbarActions}><button className={docs.ghost} aria-expanded={creating} onClick={()=>setCreating(value=>!value)}><Plus size={16} aria-hidden="true"/>Ruang baru</button></div></div>}
    {creating&&<RoomForm onSaved={room=>{setCreating(false);void load().then(()=>setSelectedId(room.id))}} onCancel={()=>setCreating(false)}/>}
    {error&&<p role="alert" className={docs.error}>{error}</p>}
    {!data&&!error&&<p role="status" className={styles.loading}><Spinner/>Memuat ruang…</p>}
    {data&&!data.rooms.length&&<div className={docs.empty}><h2>Belum ada ruang</h2><p>{data.admin?'Klik Ruang baru untuk membuat ruang dan PIN.':'Hubungi pengelola untuk membuat ruang.'}</p></div>}
    {!!data?.rooms.length&&<SearchBox value={query} onChange={setQuery} label="Cari nama ruang"/>}
    {!!data?.rooms.length&&!data.rooms.some(room=>matches(room.name,query))&&<p className={docs.muted}>Tidak ada ruang bernama &quot;{query}&quot;.</p>}
    {!!data?.rooms.length&&<ul className={styles.rooms}>{data.rooms.filter(room=>matches(room.name,query)).map(room=><li key={room.id}><button className={styles.room} onClick={()=>setSelectedId(room.id)}>
      <strong><FolderOpen size={18} aria-hidden="true"/>{room.name}</strong>
      {room.description&&<span>{room.description}</span>}
      <span className={styles.badge}>{!room.active?'Nonaktif':!room.pin_configured?'PIN dicabut':room.unlocked?(data.admin?'Admin':'Terbuka'):'Perlu PIN'}</span>
    </button></li>)}</ul>}
  </div>
}
export default function FilesPage(){
  return <SuiteFrame title="Ruang berkas" description="Pilih ruang, masukkan PIN, lalu unduh berkas." section="files"><div className={`${docs.page} ${docs.embedded}`}><Rooms/></div></SuiteFrame>
}
