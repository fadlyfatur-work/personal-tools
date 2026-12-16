'use client'
import {useEffect,useState}from 'react'
import { toolsRequest } from '@/lib/tools/client'
import { RequireAccount, useOffice } from '@/app/office/ui/shell'
import { EmptyState, Modal, Toolbar, ui } from '@/app/office/ui'
const ROLE:Record<string,string>={"owner":"Pemilik","admin":"Admin","member":"Anggota","viewer":"Pembaca"}
type Member={user_id:string;name:string;email:string;role:string}
type Invite={id:string;email:string;role:string;expires_at:string;accepted_at:string|null;revoked_at:string|null}
export default function Workspaces(){
  const tools=useOffice()
  return <WorkspaceManager key={`${tools.context?.userId||'guest'}:${tools.workspaceId||'default'}`} tools={tools}/>
}
function WorkspaceManager({tools}:{tools:ReturnType<typeof useOffice>}){
  const [name,setName]=useState(''),[email,setEmail]=useState(''),[role,setRole]=useState('member'),[members,setMembers]=useState<Member[]>([]),[invites,setInvites]=useState<Invite[]>([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[link,setLink]=useState(''),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0),[dialog,setDialog]=useState<'create'|'invite'|null>(null)
  const manage=tools.context&&['owner','admin'].includes(tools.context.role)
  useEffect(()=>{let active=true;if(manage)toolsRequest<{members:Member[];invites:Invite[]}>(`/api/tools/workspaces/${tools.workspaceId}/members`).then(data=>{if(active){setMembers(data.members);setInvites(data.invites)}}).catch(err=>{if(active)setError(err.message)});return()=>{active=false}},[tools.workspaceId,manage,attempt])
  async function create(event:React.FormEvent):Promise<boolean>{event.preventDefault();setBusy(true);setError('');try{const result=await toolsRequest<{id:string}>('/api/tools/workspaces',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});tools.setWorkspaceId(result.id);setName('');setNotice('Ruang kerja dibuat.');return true}catch(err){setError((err as Error).message);return false}finally{setBusy(false)}}
  async function invite(event:React.FormEvent){event.preventDefault();setBusy(true);setError('');try{const result=await toolsRequest<{url:string}>(`/api/tools/workspaces/${tools.workspaceId}/members`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,role})});setLink(result.url);setAttempt(v=>v+1);setNotice('Undangan dibuat. Salin tautan dan bagikan kepada penerima.')}catch(err){setError((err as Error).message)}finally{setBusy(false)}}
  async function change(member:Member,nextRole:string,remove=false){if(!window.confirm(remove?`Keluarkan ${member.name} dari ruang kerja?`:`Ubah peran ${member.name} menjadi ${nextRole}?`))return;setBusy(true);setError('');try{await toolsRequest(`/api/tools/workspaces/${tools.workspaceId}/members`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({user_id:member.user_id,role:nextRole,remove})});setAttempt(v=>v+1);tools.reload();setNotice('Keanggotaan diperbarui.')}catch(err){setError((err as Error).message)}finally{setBusy(false)}}
  const roles=(['viewer','member','admin','owner'] as const).filter(value=>tools.context?.role==='owner'||!['admin','owner'].includes(value))
  return <RequireAccount feature="Ruang kerja">
    <Toolbar title="Ruang kerja">
      {manage&&<button type="button" className={ui.secondary} onClick={()=>{setLink('');setDialog('invite')}}>Undang rekan</button>}
      <button type="button" className={ui.button} onClick={()=>setDialog('create')}>Buat ruang kerja</button>
    </Toolbar>
    {(error||notice)&&<div className={ui.page}>{error&&<p className={ui.error} role="alert">{error}</p>}{notice&&<p className={ui.success} role="status">{notice}</p>}</div>}
    {!manage?<EmptyState title="Anda anggota ruang kerja ini. Hanya pemilik atau admin yang dapat mengundang dan mengubah peran."/>:<>
      {members.map(member=><div key={member.user_id} className={ui.row}>
        <span className={ui.grow}><strong>{member.name}</strong> <span className={ui.muted}>{member.email}</span></span>
        {member.role!=='owner'&&member.user_id!==tools.context?.userId?<select className={ui.input} aria-label={`Peran ${member.name}`} disabled={busy} value={member.role} onChange={e=>void change(member,e.target.value)}>{roles.includes(member.role as never)?null:<option value={member.role}>{ROLE[member.role]??member.role}</option>}{roles.map(value=><option key={value} value={value}>{ROLE[value]}</option>)}</select>:<span className={ui.muted}>{ROLE[member.role]??member.role}</span>}
        {member.role!=='owner'&&member.user_id!==tools.context?.userId&&<button type="button" className={ui.ghost} disabled={busy} onClick={()=>void change(member,member.role,true)}>Keluarkan</button>}
      </div>)}
      {!!invites.length&&<details className={ui.page}><summary className={ui.label}>Undangan terbaru ({invites.length})</summary>{invites.map(item=><p key={item.id} className={ui.muted}>{item.email} · {ROLE[item.role]??item.role} · {item.accepted_at?'Diterima':item.revoked_at?'Dicabut':new Date(item.expires_at)<new Date()?'Kedaluwarsa':'Menunggu'}</p>)}</details>}
    </>}
    <Modal title="Buat ruang kerja" open={dialog==='create'} busy={busy} onClose={()=>setDialog(null)}>
      <form className={ui.form} onSubmit={e=>void create(e).then(ok=>{if(ok)setDialog(null)})}><label className={ui.label}>Nama ruang kerja<input className={ui.input} autoFocus value={name} onChange={e=>setName(e.target.value)} minLength={1} maxLength={100} required/></label><button className={ui.button} disabled={busy}>Buat ruang kerja</button></form>
    </Modal>
    <Modal title="Undang rekan" open={dialog==='invite'} busy={busy} onClose={()=>setDialog(null)}>
      <form className={ui.form} onSubmit={e=>void invite(e)}><label className={ui.label}>Email penerima<input className={ui.input} autoFocus type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label className={ui.label}>Peran<select className={ui.input} value={role} onChange={e=>setRole(e.target.value)}>{tools.context?.role==='owner'&&<option value="admin">Admin</option>}<option value="member">Anggota</option><option value="viewer">Pembaca</option></select></label><button className={ui.button} disabled={busy}>Buat undangan</button>{link&&<label className={ui.label}>Tautan undangan (berlaku tujuh hari)<input className={ui.input} readOnly value={link} onFocus={e=>e.target.select()}/></label>}</form>
    </Modal>
  </RequireAccount>
}
