'use client'
import {useCallback,useEffect,useMemo,useState,type FormEvent} from 'react'
import {ArrowLeft,FileText,FolderOpen,GearSix,LinkSimple,LockSimple,Plus} from '@phosphor-icons/react'
import {toolsRequest,ToolsRequestError} from '@/lib/tools/client'
import {EmptyState,Modal,PasswordInput,SearchBox,SidePanel,Skeleton,Spinner,Toolbar,ui} from '@/app/office/ui'
import {AddItemForm} from './add-item'
import {RoomWizard} from './room-wizard'
import {formatDate,formatSize,json,matches,message,pickItem,pinInput,type FileItem,type Room} from './files'
import f from './files.module.css'

function setParam(key:string,value:string|null){
  const url=new URL(window.location.href)
  if(value)url.searchParams.set(key,value);else url.searchParams.delete(key)
  window.history.replaceState(null,'',url)
}
const readParam=(key:string)=>typeof window==='undefined'?null:new URLSearchParams(window.location.search).get(key)
const roomStatus=(room:Room,admin:boolean)=>!room.active?'Nonaktif':!room.pin_configured?'PIN dicabut':room.unlocked?(admin?'Admin':'Terbuka'):'Perlu PIN'

function PinForm({room,onUnlocked}:{room:Room;onUnlocked:()=>void}){
  const[pin,setPin]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
  async function submit(event:FormEvent){
    event.preventDefault();setBusy(true);setError('')
    try{await toolsRequest(`/api/files/rooms/${room.id}/access`,json({pin}));onUnlocked()}catch(err){setError(message(err))}finally{setBusy(false)}
  }
  return <form className={f.pin} onSubmit={submit}>
    <label className={ui.label}>Masukkan PIN untuk membuka {room.name}<PasswordInput what="PIN" {...pinInput} autoComplete="off" required autoFocus value={pin} onChange={event=>setPin(event.target.value)}/></label>
    {error&&<p role="alert" className={ui.error}>{error}</p>}
    <button className={ui.button} disabled={busy}>{busy?<><Spinner label="Memeriksa"/>Memeriksa…</>:'Buka ruang'}</button>
  </form>
}

function RoomSettings({room,onChanged,onDeleted}:{room:Room;onChanged(room:Room):void;onDeleted():void}){
  const[form,setForm]=useState({name:room.name,description:room.description,pin:''}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  async function run(work:()=>Promise<void>,done:string,confirm?:string){
    if(confirm&&!window.confirm(confirm))return
    setBusy(true);setError('');setNotice('')
    try{await work();setNotice(done)}catch(err){setError(message(err))}finally{setBusy(false)}
  }
  const patch=(body:Record<string,unknown>)=>toolsRequest<Room>(`/api/files/admin/rooms/${room.id}`,json({name:room.name,...body,revision:room.revision},'PATCH')).then(saved=>onChanged({...saved,unlocked:true}))
  return <>
    <form className={f.form} onSubmit={event=>{event.preventDefault();void run(()=>patch({name:form.name,description:form.description,pin:form.pin||undefined}).then(()=>setForm(value=>({...value,pin:''}))),'Ruang disimpan.',form.pin?'Ganti PIN ruang? Semua akses dengan PIN lama berakhir.':undefined)}}>
      <label className={ui.label}>Nama ruang<input className={ui.input} required maxLength={100} value={form.name} onChange={event=>setForm({...form,name:event.target.value})}/></label>
      <label className={ui.label}>Keterangan<input className={ui.input} maxLength={500} value={form.description} onChange={event=>setForm({...form,description:event.target.value})}/></label>
      <label className={ui.label}>PIN baru (kosongkan jika tetap)<PasswordInput what="PIN" {...pinInput} autoComplete="new-password" value={form.pin} onChange={event=>setForm({...form,pin:event.target.value})}/></label>
      <div className={f.actions}><button className={ui.button} disabled={busy}>Simpan</button></div>
    </form>
    {error&&<p role="alert" className={ui.error}>{error}</p>}{notice&&<p role="status" className={ui.success}>{notice}</p>}
    <div className={f.stack}>
      {room.pin_configured&&<button type="button" className={ui.secondary} disabled={busy} onClick={()=>void run(()=>patch({revoke:true}),'PIN dicabut.','Cabut PIN dan akhiri semua akses yang terbuka?')}>Cabut PIN</button>}
      <button type="button" className={ui.secondary} disabled={busy} onClick={()=>void run(()=>patch({active:!room.active}),room.active?'Ruang dinonaktifkan.':'Ruang diaktifkan.',room.active?'Nonaktifkan ruang? Akses yang terbuka berakhir.':undefined)}>{room.active?'Nonaktifkan ruang':'Aktifkan ruang'}</button>
      <button type="button" className={ui.danger} disabled={busy} onClick={()=>void run(async()=>{await toolsRequest(`/api/files/admin/rooms/${room.id}`,{method:'DELETE'});onDeleted()},'Ruang dihapus.',`Hapus ruang "${room.name}" beserta semua isinya? Tindakan ini tidak dapat dibatalkan.`)}>Hapus ruang</button>
    </div>
  </>
}

function ItemPanel({room,item,admin,onChanged,onRemoved}:{room:Room;item:FileItem;admin:boolean;onChanged(item:FileItem):void;onRemoved():void}){
  const[name,setName]=useState(item.name),[renaming,setRenaming]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
  async function run(work:()=>Promise<void>){setBusy(true);setError('');try{await work()}catch(err){setError(message(err))}finally{setBusy(false)}}
  const open=()=>run(async()=>{
    const{url,external}=await toolsRequest<{url:string;external?:boolean}>(`/api/files/rooms/${room.id}/items/${item.id}/download`)
    if(external)window.open(url,'_blank','noopener,noreferrer');else window.location.assign(url)
  })
  const rename=(event:FormEvent)=>{event.preventDefault();void run(async()=>{const saved=await toolsRequest<{name:string}>(`/api/files/admin/rooms/${room.id}/items/${item.id}`,json({name},'PATCH'));onChanged({...item,name:saved.name});setRenaming(false)})}
  const remove=()=>{if(window.confirm(`Hapus "${item.name}"? Tindakan ini tidak dapat dibatalkan.`))void run(async()=>{await toolsRequest(`/api/files/admin/rooms/${room.id}/items/${item.id}`,{method:'DELETE'});onRemoved()})}
  return <>
    <dl className={f.facts}>
      <dt>Jenis</dt><dd>{item.url?'Tautan':item.mime||'File'}</dd>
      {!item.url&&<><dt>Ukuran</dt><dd>{formatSize(item.size_bytes)}</dd></>}
      <dt>Ditambahkan</dt><dd>{formatDate(item.created_at)}</dd>
    </dl>
    <button type="button" className={ui.button} disabled={busy} onClick={()=>void open()}>{busy&&!renaming?<Spinner label="Menyiapkan"/>:null}{item.url?'Buka tautan':'Unduh'}</button>
    {admin&&(renaming
      ?<form className={f.form} onSubmit={rename}><label className={ui.label}>Nama baru<input className={ui.input} required maxLength={200} autoFocus value={name} onChange={event=>setName(event.target.value)}/></label><div className={f.actions}><button type="button" className={ui.ghost} onClick={()=>{setName(item.name);setRenaming(false)}}>Batal</button><button className={ui.button} disabled={busy}>Simpan nama</button></div></form>
      :<div className={f.stack}><button type="button" className={ui.secondary} onClick={()=>setRenaming(true)}>Ganti nama</button><button type="button" className={ui.danger} disabled={busy} onClick={remove}>Hapus</button></div>)}
    {error&&<p role="alert" className={ui.error}>{error}</p>}
  </>
}

export function RoomView({room,admin,onBack,onChanged}:{room:Room;admin:boolean;onBack:()=>void;onChanged:(room?:Room)=>void}){
  const[items,setItems]=useState<FileItem[]|null>(null),[error,setError]=useState(''),[query,setQuery]=useState(''),[adding,setAdding]=useState(false),[addBusy,setAddBusy]=useState(false)
  const[panel,setPanel]=useState<{kind:'item';id:string}|{kind:'settings'}|null>(()=>{const id=readParam('item');return id?{kind:'item',id}:null})
  const load=useCallback(()=>toolsRequest<{items:FileItem[]}>(`/api/files/rooms/${room.id}/items`).then(data=>setItems(data.items)),[room.id])
  useEffect(()=>{load().catch(err=>{if(err instanceof ToolsRequestError&&err.status===401)onChanged({...room,unlocked:false});else setError(message(err))})},[load,room,onChanged])
  const item=panel?.kind==='item'?pickItem(items,panel.id):null
  // A ?item= id that is not in this room clears itself once the list is known.
  useEffect(()=>{if(items&&panel?.kind==='item'&&!item)setParam('item',null)},[items,panel,item])
  const show=(next:typeof panel)=>{setPanel(next);setParam('item',next?.kind==='item'?next.id:null)}
  const close=useCallback(()=>{setPanel(null);setParam('item',null)},[])
  const visible=useMemo(()=>items?.filter(entry=>matches(entry.name,query))??null,[items,query])
  const lock=()=>void toolsRequest(`/api/files/rooms/${room.id}/access`,{method:'DELETE'}).then(()=>onChanged({...room,unlocked:false})).catch(err=>setError(message(err)))
  return <>
    <Toolbar title={<span className={f.crumb}><button type="button" className={ui.ghost} onClick={()=>{setParam('item',null);onBack()}}><ArrowLeft size={14} aria-hidden="true"/>Ruang berkas</button><span aria-hidden="true">/</span>{room.name}</span>}>
      {!!items?.length&&<SearchBox value={query} onChange={setQuery} label="Cari nama dokumen"/>}
      {admin&&<button type="button" className={ui.ghost} aria-expanded={panel?.kind==='settings'} onClick={()=>show(panel?.kind==='settings'?null:{kind:'settings'})}><GearSix size={16} aria-hidden="true"/>Pengaturan</button>}
      {!admin&&<button type="button" className={ui.ghost} onClick={lock}><LockSimple size={16} aria-hidden="true"/>Kunci</button>}
      {admin&&<button type="button" className={ui.button} aria-haspopup="dialog" onClick={()=>setAdding(true)}><Plus size={16} aria-hidden="true"/>Tambah</button>}
    </Toolbar>
    <div className={f.split}>
      <div className={f.list}>
        {room.description&&<p className={`${ui.muted} ${f.lead}`}>{room.description}</p>}
        {error&&<div className={ui.page}><p role="alert" className={ui.error}>{error}</p></div>}
        {!items&&!error&&<Skeleton rows={6}/>}
        {items&&!items.length&&<EmptyState title={admin?'Ruang ini masih kosong. Tambahkan file atau tautan pertama.':'Ruang ini belum berisi berkas.'} action={admin?<button type="button" className={ui.button} onClick={()=>setAdding(true)}>Tambah</button>:undefined}/>}
        {!!items?.length&&!visible?.length&&<EmptyState title={`Tidak ada dokumen bernama "${query}".`}/>}
        {!!visible?.length&&<div role="list" aria-label={`Isi ${room.name}`}>{visible.map(entry=><button key={entry.id} type="button" role="listitem" className={`${ui.row} ${f.itemRow}`} aria-current={item?.id===entry.id||undefined} onClick={()=>show({kind:'item',id:entry.id})}>
          {entry.url?<LinkSimple size={16} aria-hidden="true"/>:<FileText size={16} aria-hidden="true"/>}
          <span className={f.name}>{entry.name}</span>
          <span className={ui.muted}>{entry.url?'Tautan':formatSize(entry.size_bytes)}</span>
          <span className={`${ui.muted} ${f.date}`}>{formatDate(entry.created_at)}</span>
        </button>)}</div>}
      </div>
      <SidePanel title={item?.name??'Pengaturan ruang'} open={Boolean(item)||panel?.kind==='settings'} onClose={close}>
        {item&&<ItemPanel key={item.id} room={room} item={item} admin={admin} onChanged={next=>setItems(list=>list?.map(entry=>entry.id===next.id?next:entry)??null)} onRemoved={()=>{close();void load()}}/>}
        {panel?.kind==='settings'&&admin&&<RoomSettings key={room.revision} room={room} onChanged={saved=>onChanged(saved)} onDeleted={()=>{onChanged();onBack()}}/>}
      </SidePanel>
    </div>
    {admin&&adding&&<Modal title="Tambah dokumen" open onClose={()=>setAdding(false)} busy={addBusy}><AddItemForm roomId={room.id} onBusy={setAddBusy} onAdded={async()=>{await load();setAdding(false)}}/></Modal>}
  </>
}

export function Rooms(){
  const[data,setData]=useState<{admin:boolean;rooms:Room[]}|null>(null),[error,setError]=useState(''),[selectedId,setSelectedId]=useState(()=>readParam('room')??''),[creating,setCreating]=useState(false),[query,setQuery]=useState('')
  const load=useCallback(()=>toolsRequest<{admin:boolean;rooms:Room[]}>('/api/files/rooms').then(setData).catch(err=>setError(message(err))),[])
  useEffect(()=>{void load()},[load])
  const changed=useCallback((room?:Room)=>{
    if(room)setData(current=>current&&{...current,rooms:current.rooms.map(item=>item.id===room.id?room:item)})
    else void load()
  },[load])
  const select=(id:string)=>{setSelectedId(id);setParam('room',id||null)}
  const selected=data?.rooms.find(room=>room.id===selectedId)
  if(selected&&data)return selected.unlocked
    ?<RoomView key={selected.id} room={selected} admin={data.admin} onBack={()=>select('')} onChanged={changed}/>
    :<><Toolbar title={<span className={f.crumb}><button type="button" className={ui.ghost} onClick={()=>select('')}><ArrowLeft size={14} aria-hidden="true"/>Ruang berkas</button><span aria-hidden="true">/</span>{selected.name}</span>}/><PinForm room={selected} onUnlocked={()=>changed({...selected,unlocked:true})}/></>
  const visible=data?.rooms.filter(room=>matches(room.name,query))??[]
  return <>
    <Toolbar title="Ruang berkas">
      {!!data?.rooms.length&&<SearchBox value={query} onChange={setQuery} label="Cari nama ruang"/>}
      {data?.admin&&<button type="button" className={ui.button} aria-haspopup="dialog" onClick={()=>setCreating(true)}><Plus size={16} aria-hidden="true"/>Ruang baru</button>}
    </Toolbar>
    {error&&<div className={ui.page}><p role="alert" className={ui.error}>{error}</p></div>}
    {!data&&!error&&<Skeleton rows={5}/>}
    {data&&!data.rooms.length&&<EmptyState title={data.admin?'Belum ada ruang. Buat ruang pertama beserta PIN-nya.':'Belum ada ruang berkas. Hubungi pengelola untuk membuat ruang.'} action={data.admin?<button type="button" className={ui.button} onClick={()=>setCreating(true)}>Ruang baru</button>:undefined}/>}
    {!!data?.rooms.length&&!visible.length&&<EmptyState title={`Tidak ada ruang bernama "${query}".`}/>}
    {!!visible.length&&<ul className={f.rooms} aria-label="Daftar ruang">{visible.map(room=><li key={room.id}><button type="button" className={f.roomCard} onClick={()=>select(room.id)}>
      <span className={f.roomHead}><span className={f.roomIcon}><FolderOpen size={20} aria-hidden="true"/></span><span className={f.badge} data-state={roomStatus(room,Boolean(data?.admin))}>{roomStatus(room,Boolean(data?.admin))}</span></span>
      <span className={f.roomName}>{room.name}</span>
      {room.description&&<span className={f.roomDesc}>{room.description}</span>}
    </button></li>)}</ul>}
    {creating&&<RoomWizard onClose={()=>setCreating(false)} onCreated={room=>{setCreating(false);void load().then(()=>select(room.id))}}/>}
  </>
}
