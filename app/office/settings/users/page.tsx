'use client'
import {useEffect,useState,type FormEvent} from 'react'
import { RequireAccount, useOffice } from '@/app/office/ui/shell'
import { EmptyState, Modal, SearchBox, Skeleton, Toolbar, ui } from '@/app/office/ui'
import { toolsRequest } from '@/lib/tools/client'

type SuiteUser={user_id:string;name:string;email:string;is_suite_admin:boolean;is_template_admin:boolean;is_active:boolean;revision:number}
export default function UsersPage(){
 const tools=useOffice()
 return <RequireAccount feature="Pengguna">{tools.context?.isSuiteAdmin?<UserManager key={tools.context.userId} actor={tools.context.userId}/>:<><Toolbar title="Pengguna"/><EmptyState title="Halaman ini hanya untuk admin aplikasi."/></>}</RequireAccount>
}
function UserManager({actor}:{actor:string}){
 const[rows,setRows]=useState<SuiteUser[]>([]),[query,setQuery]=useState(''),[offset,setOffset]=useState(0),[attempt,setAttempt]=useState(0),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[selected,setSelected]=useState<SuiteUser|null>(null),[adding,setAdding]=useState(false)
 const[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState('')
 useEffect(()=>{
  const controller=new AbortController()
  toolsRequest<SuiteUser[]>(`/api/tools/users?offset=${offset}&q=${encodeURIComponent(query)}`,{signal:controller.signal}).then(data=>{if(!controller.signal.aborted)setRows(data)}).catch(err=>{if(!controller.signal.aborted){setRows([]);setError(err.message)}}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
  return()=>controller.abort()
 },[query,offset,attempt])
 function reload(){setLoading(true);setError('');setAttempt(value=>value+1)}
 async function create(event:FormEvent){
  event.preventDefault();setBusy(true);setError('');setNotice('')
  try{await toolsRequest('/api/tools/users',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,email,password})});setName('');setEmail('');setPassword('');setAdding(false);reload();setNotice('Akun pengguna dibuat. Akun dapat langsung masuk dengan email dan kata sandi.')}
  catch(err){setError((err as Error).message)}finally{setBusy(false)}
 }
 async function update(event:FormEvent){
  event.preventDefault();if(!selected)return
  if((!selected.is_active||selected.is_suite_admin)&&!window.confirm(`Simpan hak akses untuk ${selected.email}?`))return
  setBusy(true);setError('');setNotice('')
  try{await toolsRequest('/api/tools/users',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({user_id:selected.user_id,revision:selected.revision,name:selected.name,is_suite_admin:selected.is_suite_admin,is_template_admin:selected.is_template_admin,is_active:selected.is_active})});setSelected(null);reload();setNotice('Data dan hak akses pengguna disimpan.')}
  catch(err){setError((err as Error).message)}finally{setBusy(false)}
 }
 const search=(value:string)=>{setQuery(value);setOffset(0);setSelected(null);setLoading(true);setError('')}
 return <>
  <Toolbar title="Pengguna">
   <SearchBox label="Cari email" value={query} onChange={search}/>
   <button type="button" className={ui.button} onClick={()=>{setAdding(true);setNotice('')}}>Tambah pengguna</button>
  </Toolbar>
  {(error||notice)&&<div className={ui.page}>{error&&<p className={ui.error} role="alert">{error}</p>}{notice&&<p className={ui.success} role="status">{notice}</p>}</div>}
  {loading?<Skeleton rows={6}/>:rows.length?rows.map(user=><button key={user.user_id} type="button" disabled={busy} className={ui.row} aria-label={`Kelola ${user.email}`} onClick={()=>{setSelected({...user});setError('');setNotice('')}}>
   <span className={ui.grow}><strong>{user.name}</strong> <span className={ui.muted}>{user.email}</span></span>
   <span className={ui.muted}>{[user.is_suite_admin&&'Admin aplikasi',user.is_template_admin&&'Admin template',!user.is_active&&'Nonaktif'].filter(Boolean).join(' · ')||'Pengguna'}</span>
  </button>):<EmptyState title={query?'Tidak ada pengguna dengan email tersebut.':'Belum ada pengguna. Tambahkan akun pertama.'} action={query?undefined:<button type="button" className={ui.button} onClick={()=>setAdding(true)}>Tambah pengguna</button>}/>}
  {(offset>0||rows.length>=50)&&<div className={ui.page}><button className={ui.secondary} disabled={!offset||loading||busy} onClick={()=>{setOffset(value=>Math.max(0,value-50));setLoading(true)}}>Sebelumnya</button> <span className={ui.muted}>Halaman {Math.floor(offset/50)+1}</span> <button className={ui.secondary} disabled={rows.length<50||offset>=10000||loading||busy} onClick={()=>{setOffset(value=>value+50);setLoading(true)}}>Berikutnya</button></div>}
  <Modal title={selected?`Kelola ${selected.email}`:'Kelola pengguna'} open={Boolean(selected)} busy={busy} onClose={()=>setSelected(null)}>
   {selected&&<form className={ui.form} onSubmit={update}><fieldset disabled={busy} className={ui.form} style={{border:0,margin:0,padding:0}}>
    <label className={ui.label}>Nama<input className={ui.input} required maxLength={100} value={selected.name} onChange={event=>setSelected({...selected,name:event.target.value})}/></label>
    <label className={ui.check}><input type="checkbox" disabled={selected.user_id===actor} checked={selected.is_suite_admin} onChange={event=>setSelected({...selected,is_suite_admin:event.target.checked})}/>Admin aplikasi: dapat mengelola pengguna, tanpa membuka data pribadi pengguna lain</label>
    <label className={ui.check}><input type="checkbox" checked={selected.is_template_admin} onChange={event=>setSelected({...selected,is_template_admin:event.target.checked})}/>Admin Generator surat dan Ruang berkas</label>
    <label className={ui.check}><input type="checkbox" disabled={selected.user_id===actor} checked={selected.is_active} onChange={event=>setSelected({...selected,is_active:event.target.checked})}/>Akses aplikasi aktif (FinTrack memakai login tersendiri)</label>
    <button className={ui.button}>{busy?'Menyimpan…':'Simpan pengguna'}</button>
   </fieldset></form>}
  </Modal>
  <Modal title="Tambah pengguna" open={adding} busy={busy} onClose={()=>setAdding(false)}>
   <form className={ui.form} onSubmit={create}><fieldset disabled={busy} className={ui.form} style={{border:0,margin:0,padding:0}}>
    <label className={ui.label}>Nama<input className={ui.input} autoComplete="off" required maxLength={100} value={name} onChange={event=>setName(event.target.value)}/></label>
    <label className={ui.label}>Email<input className={ui.input} autoComplete="off" type="email" required maxLength={254} value={email} onChange={event=>setEmail(event.target.value)}/></label>
    <label className={ui.label}>Kata sandi awal<input className={ui.input} type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={event=>setPassword(event.target.value)}/></label>
    <p className={ui.muted}>Akun baru memiliki akses pengguna biasa. Atur hak admin lewat Kelola setelah akun dibuat.</p>
    <button className={ui.button}>{busy?'Membuat akun…':'Buat pengguna'}</button>
   </fieldset></form>
  </Modal>
 </>
}
