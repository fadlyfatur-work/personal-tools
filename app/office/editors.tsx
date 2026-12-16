'use client'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useOffice } from '@/app/office/ui/shell'
import { ui } from '@/app/office/ui'
import { toolsRequest } from '@/lib/tools/client'
import { reminderRecipient, statusLabels, type OfficeKind, type OfficeRecord } from '@/lib/office/domain'
import ed from './editors.module.css'
export type Member = { id: string; name: string }
type Checklist = { id: string; text: string; done: boolean }
type Reference = { kind: 'task' | 'meeting' | 'template'; id?: string; code?: string }
export type Draft = Record<string, unknown>
type Event = { id: string; revision: number; action: string; created_at: string; snapshot: OfficeRecord }
type Attachment = { id: string; name: string; url: string | null; size_bytes: number }
export type Detail = { record: OfficeRecord; can_edit: boolean; history: Event[]; attachments: Attachment[]; activities: OfficeRecord[]; followups: OfficeRecord[]; notes: { id: string; content: string; created_at: string }[]; action_items: { id: string; task_id: string | null }[] }
export function today() { return new Intl.DateTimeFormat('en-CA',{ timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit' }).format(new Date()) }
export function displayTime(value: string) { return new Intl.DateTimeFormat('id-ID',{ dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta' }).format(new Date(value)) }
export function initial(kind: OfficeKind, userId: string, taskId = ''): Draft {
 const common = { title:'',visibility:'private',status:'draft' }
 if(kind==='tasks') return {...common,status:'todo',description:'',assignee_id:userId,priority:'normal',category:'',due_date:null,checklist:[]}
 if(kind==='followups') return {title:'',task_id:taskId,contact:'',requested_on:today(),due_date:today(),status:'waiting',result:'',reminder_at:null}
 if(kind==='activities') return {task_id:taskId,occurred_on:today(),progress:'',obstacle:'',result:'',evidence_url:''}
 return {...common,content:'',category:'',tags:[],revision_note:'',links:[]}
}
export function Field({label,children,wide=false}:{label:string;children:ReactNode;wide?:boolean}) { return <label className={`${ui.label} ${wide?ed.wide:''}`}><span>{label}</span>{children}</label> }
export function Message({error,notice}:{error?:string;notice?:string}) { return <>{error&&<p className={ui.error} role="alert">{error}</p>}{notice&&<p className={ui.success} role="status">{notice}</p>}</> }
export function useOfficeApi(workspaceId:string) {
 return useCallback(<T,>(path:string,init?:RequestInit) => toolsRequest<T>(path,{...init,headers:{...(init?.body instanceof FormData?{}:{'Content-Type':'application/json'}),'x-tools-workspace':workspaceId,...init?.headers}}),[workspaceId])
}
export type Api = ReturnType<typeof useOfficeApi>
export function Editor({kind,data,setData,members,tasks=[],api}:{kind:OfficeKind;data:Draft;setData:(data:Draft)=>void;members:Member[];tasks?:OfficeRecord[];api?:Api}) {
 const set=(key:string,value:unknown)=>setData({...data,[key]:value})
 const input=(key:string,label:string,type='text',required=false)=><Field label={label}><input className={ui.input} type={type} required={required} maxLength={type==='text'?200:undefined} value={String(data[key]??'')} onChange={e=>set(key,e.target.value||(type==='date'?null:''))}/></Field>
 const area=(key:string,label:string,required=false)=><Field wide label={label}><textarea className={ui.input} rows={key==='content'?12:3} required={required} maxLength={20000} value={String(data[key]??'')} onChange={e=>set(key,e.target.value)}/></Field>
 const pic=(key:string,label:string)=><Field label={label}><select className={ui.input} value={String(data[key]??'')} onChange={e=>set(key,e.target.value||null)}><option value="">Belum ditetapkan</option>{members.map(row=><option value={row.id} key={row.id}>{row.name}</option>)}</select></Field>
 const status=(values:string[])=><Field label="Status"><select className={ui.input} value={String(data.status)} onChange={e=>set('status',e.target.value)}>{values.map(value=><option key={value} value={value}>{statusLabels[value]}</option>)}</select></Field>
 return <div className={ed.fields}>
  {kind!=='activities'&&input('title',kind==='followups'?'Perihal tindak lanjut':'Judul','text',true)}
  {!['activities','followups'].includes(kind)&&<Field label="Lingkup"><select className={ui.input} value={String(data.visibility)} onChange={e=>set('visibility',e.target.value)}><option value="private">Pribadi, hanya pemilik</option><option value="workspace">Bersama workspace</option></select></Field>}
  {kind==='tasks'&&<>{area('description','Deskripsi')}{pic('assignee_id','Penanggung jawab')}{status(['todo','doing','waiting','done','cancelled'])}<Field label="Prioritas"><select className={ui.input} value={String(data.priority)} onChange={e=>set('priority',e.target.value)}><option value="low">Rendah</option><option value="normal">Normal</option><option value="high">Tinggi</option></select></Field>{input('category','Kategori')}{input('due_date','Tenggat','date')}<div className={ed.wide}><h3>Checklist</h3>{(data.checklist as Checklist[]).map(item=><div className={ed.check} key={item.id}><input type="checkbox" aria-label={`Selesai: ${item.text}`} checked={item.done} onChange={e=>set('checklist',(data.checklist as Checklist[]).map(row=>row.id===item.id?{...row,done:e.target.checked}:row))}/><input aria-label="Isi checklist" className={ui.input} required maxLength={500} value={item.text} onChange={e=>set('checklist',(data.checklist as Checklist[]).map(row=>row.id===item.id?{...row,text:e.target.value}:row))}/><button className={ui.secondary} type="button" onClick={()=>set('checklist',(data.checklist as Checklist[]).filter(row=>row.id!==item.id))}>Hapus</button></div>)}<button className={ui.secondary} type="button" onClick={()=>set('checklist',[...(data.checklist as Checklist[]),{id:crypto.randomUUID(),text:'',done:false}])}>Tambah checklist</button></div></>}
  {kind==='followups'&&<><Field label="Task terkait"><select className={ui.input} required value={String(data.task_id)} disabled={tasks.length===0} onChange={e=>set('task_id',e.target.value)}><option value="">Pilih task</option>{tasks.map(task=><option key={task.id} value={task.id}>{task.title}</option>)}</select></Field>{input('contact','PIC / pihak yang dihubungi','text',true)}{input('requested_on','Tanggal permintaan','date',true)}{input('due_date','Target respons','date',true)}{status(['waiting','needed','done','cancelled'])}<Field label="Pengingat (waktu perangkat)"><input className={ui.input} type="datetime-local" value={localDateTime(data.reminder_at)} onChange={e=>set('reminder_at',e.target.value?new Date(e.target.value).toISOString():null)}/></Field>{area('result','Hasil tindak lanjut')}</>}
  {kind==='activities'&&<>{input('occurred_on','Tanggal aktivitas','date',true)}{area('progress','Progres / pekerjaan',true)}{area('obstacle','Kendala')}{area('result','Hasil')}{input('evidence_url','URL bukti','url')}</>}
  {kind==='knowledge'&&<>{status(['draft','published','archived'])}{input('category','Kategori')}<TagField tags={data.tags as string[]} setTags={tags=>set('tags',tags)}/>{area('content','Artikel / snippet')}{area('revision_note','Catatan revisi')}{api&&<ReferencePicker api={api} links={data.links as Reference[]} setLinks={links=>set('links',links)}/>}</>}
 </div>
}
function localDateTime(value:unknown){if(!value)return '';const date=new Date(String(value));if(Number.isNaN(date.getTime()))return '';return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function TagField({tags,setTags}:{tags:string[];setTags:(tags:string[])=>void}){const[text,setText]=useState(tags.join(', '));return <Field label="Tag (pisahkan dengan koma)"><input className={ui.input} maxLength={1800} value={text} onChange={e=>{setText(e.target.value);setTags(e.target.value.split(',').map(tag=>tag.trim()).filter(Boolean))}}/></Field>}
function ReferencePicker({api,links,setLinks}:{api:Api;links:Reference[];setLinks:(links:Reference[])=>void}) {
 const [kind,setKind]=useState<Reference['kind']>('task'),[options,setOptions]=useState<{id:string;label:string}[]>([]),[query,setQuery]=useState(''),[selected,setSelected]=useState(''),[error,setError]=useState(''),[gate,setGate]=useState(false),[busy,setBusy]=useState(false)
 function endpoint(type:Reference['kind'],search:string){return type==='template'?`/api/documents/templates?q=${encodeURIComponent(search)}`:`/api/office/${type==='task'?'tasks':'meetings'}?q=${encodeURIComponent(search)}`}
 function mapRows(rows:{id:string;title?:string;name?:string;code?:string}[],type:Reference['kind']){return rows.map(row=>({id:type==='template'?row.code!:row.id,label:row.title??row.name??'Catatan'}))}
 useEffect(()=>{let current=true;api<{id:string;title?:string;name?:string;code?:string}[]>(endpoint(kind,'')).then(rows=>{if(current){setOptions(mapRows(rows,kind));setGate(false);setError('')}}).catch(e=>{if(current){setOptions([]);setGate(kind==='template'&&e.status===401);setError(kind==='template'&&e.status===401?'':e.message)}});return()=>{current=false}},[api,kind])
 async function search(){setBusy(true);setError('');try{const rows=await api<{id:string;title?:string;name?:string;code?:string}[]>(endpoint(kind,query));setOptions(mapRows(rows,kind));setSelected('');setGate(false)}catch(e){setOptions([]);setError((e as Error).message)}finally{setBusy(false)}}
 return <div className={ed.wide}><h3>Tautan terkait</h3><p className={ed.caption}>Pilih catatan yang dapat Anda akses. Tautan tidak memberikan izin tambahan kepada pembaca artikel.</p>{links.map((link,index)=><div className={ed.attachment} key={index}><span>{link.kind==='task'?'Task terkait':link.kind==='meeting'?'Rapat terkait':'Template terkait'}{kind===link.kind&&options.find(row=>row.id===(link.id??link.code))?`: ${options.find(row=>row.id===(link.id??link.code))!.label}`:''}</span><button type="button" className={ui.secondary} onClick={()=>setLinks(links.filter((_,i)=>i!==index))}>Hapus tautan</button></div>)}<Field label="Jenis referensi"><select className={ui.input} value={kind} onChange={e=>{setKind(e.target.value as Reference['kind']);setSelected('');setQuery('')}}><option value="task">Task</option><option value="meeting">Rapat</option><option value="template">Template Documents</option></select></Field>{gate?<p className={ed.readonly}><Link href="/office/letters" target="_blank">Buka koleksi Documents dengan PIN</Link>, lalu pilih ulang jenis Template untuk memuat pilihan yang diizinkan.</p>:<><div className={ed.inline}><Field label="Cari nama referensi"><input className={ui.input} value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void search()}}}/></Field><button type="button" className={ui.secondary} disabled={busy} onClick={()=>void search()}>Cari referensi</button></div><Field label="Catatan yang dapat ditautkan"><select className={ui.input} value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Pilih catatan</option>{options.map(row=><option key={row.id} value={row.id}>{row.label}</option>)}</select></Field>{!options.length&&<p className={ed.caption}>Tidak ada pilihan yang sesuai. Ubah pencarian atau buat catatan terlebih dahulu.</p>}<button type="button" className={ui.secondary} disabled={!selected||links.length>=30||links.some(row=>row.kind===kind&&(row.id??row.code)===selected)} onClick={()=>{setLinks([...links,kind==='template'?{kind,code:selected}:{kind,id:selected}]);setSelected('')}}>Tambahkan referensi</button></>}<Message error={error}/></div>
}
export async function downloadFile(path:string,workspaceId:string){const response=await fetch(path,{headers:{'x-tools-workspace':workspaceId},cache:'no-store'});if(!response.ok){const body=await response.json();throw new Error(body.error??'Unduhan gagal.')}const blob=await response.blob();const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download='office.docx';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}

export function Activities({api,workspaceId,task,rows,editable,refresh}:{api:Api;workspaceId:string;task:OfficeRecord;rows:OfficeRecord[];editable:boolean;refresh:()=>Promise<void>}) {
 const [draft,setDraft]=useState<Draft>(()=>initial('activities',task.owner_id,task.id)),[editing,setEditing]=useState<OfficeRecord|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
 async function submit(event:FormEvent){event.preventDefault();setBusy(true);setError('');try{await api(`/api/office/activities${editing?`/${editing.id}`:''}`,{method:editing?'PATCH':'POST',body:JSON.stringify({revision:editing?.revision,data:draft})});setDraft(initial('activities',task.owner_id,task.id));setEditing(null);await refresh();setNotice('Aktivitas tersimpan; koreksi dicatat dalam riwayat.')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <section className={ed.block}><h2>Aktivitas dan hasil</h2><div className={ed.related}>{rows.map(row=><article key={row.id}><strong>{String(row.data.occurred_on)}</strong><p className={ed.plain}>{String(row.data.progress)}</p><p>Hasil: {String(row.data.result||'-')}</p><p>Kendala: {String(row.data.obstacle||'-')}</p>{!!row.data.evidence_url&&<a href={String(row.data.evidence_url)} target="_blank" rel="noopener noreferrer">Buka bukti URL</a>}{editable&&<button className={ui.secondary} onClick={()=>{setEditing(row);setDraft({...row.data});setNotice('')}}>Koreksi aktivitas</button>}<ActivityFiles api={api} workspaceId={workspaceId} id={row.id} editable={editable}/></article>)}</div>{rows.length>=50&&<p className={ed.caption}>Menampilkan 50 aktivitas terbaru. Laporan mencakup periode yang dipilih.</p>}{editable&&<form onSubmit={submit}><h3>{editing?'Koreksi aktivitas':'Catat aktivitas'}</h3><Message error={error} notice={notice}/><fieldset disabled={busy} className={ed.group}><Editor kind="activities" data={draft} setData={setDraft} members={[]}/><button className={ui.button}>{busy?'Menyimpan…':'Simpan aktivitas'}</button>{editing&&<button className={ui.secondary} type="button" onClick={()=>{setEditing(null);setDraft(initial('activities',task.owner_id,task.id))}}>Batalkan koreksi</button>}</fieldset></form>}</section>
}
function ActivityFiles({api,workspaceId,id,editable}:{api:Api;workspaceId:string;id:string;editable:boolean}) {
 const [detail,setDetail]=useState<Detail|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 async function load(){setDetail(await api<Detail>(`/api/office/activities/${id}`))}
 return <div><button type="button" className={ui.secondary} disabled={busy} onClick={async()=>{if(detail){setDetail(null);return}setBusy(true);setError('');try{await load()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}>{busy?'Memuat…':detail?'Tutup bukti dan riwayat':'Bukti dan riwayat aktivitas'}</button><Message error={error}/>{detail&&<><Attachments api={api} workspaceId={workspaceId} kind="activities" id={id} rows={detail.attachments} editable={editable} refresh={load}/><details><summary>Riwayat koreksi aktivitas</summary>{detail.history.map(event=><article key={event.id}><p>Revisi {event.revision} · {displayTime(event.created_at)}</p><p className={ed.plain}>{String(event.snapshot.data.progress)}</p><p className={ed.plain}>Hasil: {String(event.snapshot.data.result||'-')}</p><p className={ed.plain}>Kendala: {String(event.snapshot.data.obstacle||'-')}</p></article>)}</details></>}</div>
}
export function Followups({api,task,rows,editable,refresh}:{api:Api;task:OfficeRecord;rows:OfficeRecord[];editable:boolean;refresh:()=>Promise<void>}) {
 const [expanded,setExpanded]=useState<string[]>([]),[draft,setDraft]=useState<Draft>(()=>initial('followups',task.owner_id,task.id)),[editing,setEditing]=useState<OfficeRecord|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
 async function submit(event:FormEvent){event.preventDefault();setBusy(true);setError('');try{await api(`/api/office/followups${editing?`/${editing.id}`:''}`,{method:editing?'PATCH':'POST',body:JSON.stringify({revision:editing?.revision,data:draft})});setDraft(initial('followups',task.owner_id,task.id));setEditing(null);await refresh();setNotice('Tindak lanjut tersimpan.')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 const recipientIsOwner=reminderRecipient({owner_id:task.owner_id,data:task.data as {assignee_id?:string|null}})===task.owner_id
 return <section className={ed.block}><h2>Tindak lanjut</h2><p className={ed.caption}>Satu task dapat memiliki beberapa pihak dan target respons. Tutup seluruh tindak lanjut sebelum menyelesaikan task.</p><p className={ed.caption}>{recipientIsOwner?'Pengingat saat ini diarahkan ke pemilik task.':'Pengingat saat ini diarahkan ke PIC task.'} Penerima mengikuti PIC dan izin yang berlaku saat pengiriman.</p>{rows.map(row=><details key={row.id} className={ed.section} onToggle={e=>{const open=e.currentTarget.open;setExpanded(previous=>open?[...previous,row.id]:previous)}}><summary>{row.title} · {statusLabels[row.status]} · {String(row.data.contact)}</summary><p>Target respons: {String(row.data.due_date)}</p><p className={ed.plain}>{String(row.data.result??'')}</p>{editable&&<button className={ui.secondary} onClick={()=>{setEditing(row);setDraft({...row.data});setNotice('')}}>Sunting tindak lanjut</button>}{expanded.includes(row.id)&&<Communications api={api} id={row.id} editable={editable}/>}</details>)}{rows.length>=50&&<p className={ed.caption}>Menampilkan 50 tindak lanjut terbaru. Gunakan Radar untuk menelusuri halaman berikutnya.</p>}{editable&&<form onSubmit={submit}><h3>{editing?'Sunting tindak lanjut':'Tambah tindak lanjut'}</h3><Message error={error} notice={notice}/><fieldset disabled={busy} className={ed.group}><Editor kind="followups" data={draft} setData={setDraft} members={[]} tasks={[task]}/><button className={ui.button}>{busy?'Menyimpan…':'Simpan tindak lanjut'}</button>{editing&&<button className={ui.secondary} type="button" onClick={()=>{setEditing(null);setDraft(initial('followups',task.owner_id,task.id))}}>Batalkan suntingan</button>}</fieldset></form>}</section>
}
export function Communications({api,id,editable}:{api:Api;id:string;editable:boolean}) {
 const [notes,setNotes]=useState<Detail['notes']>([]),[content,setContent]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const load=useCallback(async()=>{const result=await api<Detail>(`/api/office/followups/${id}`);setNotes(result.notes)},[api,id])
 useEffect(()=>{let current=true;api<Detail>(`/api/office/followups/${id}`).then(result=>{if(current)setNotes(result.notes)}).catch(e=>{if(current)setError(e.message)});return()=>{current=false}},[api,id])
 return <div className={ed.section}><h3>Riwayat komunikasi</h3>{notes.map(note=><article key={note.id}><p className={ed.plain}>{note.content}</p><p className={ed.metadata}>{displayTime(note.created_at)}</p></article>)}<Message error={error}/>{editable&&<form onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await api(`/api/office/followups/${id}`,{method:'PATCH',body:JSON.stringify({action:'note',data:{content}})});setContent('');await load()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}><Field label="Catatan komunikasi / respons"><textarea className={ui.input} required maxLength={10000} value={content} onChange={e=>setContent(e.target.value)}/></Field><button className={ui.secondary} disabled={busy}>{busy?'Menyimpan…':'Catat komunikasi'}</button></form>}</div>
}
export function Attachments({api,workspaceId,kind,id,rows,editable,refresh}:{api:Api;workspaceId:string;kind:OfficeKind;id:string;rows:Attachment[];editable:boolean;refresh:()=>Promise<void>}) {
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const form=e.currentTarget;setBusy(true);setError('');try{await api(`/api/office/attachments?kind=${kind}&id=${id}`,{method:'POST',body:new FormData(form)});form.reset();await refresh();setNotice('Bukti tersimpan pada penyimpanan privat.')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function download(row:Attachment){setBusy(true);setError('');try{if(row.url){const response=await api<{url:string}>(`/api/office/attachments?id=${row.id}`);window.open(response.url,'_blank','noopener,noreferrer')}else{const response=await fetch(`/api/office/attachments?id=${row.id}`,{headers:{'x-tools-workspace':workspaceId},cache:'no-store'});if(!response.ok){const result=await response.json();throw new Error(result.error??'Unduhan gagal.')}const url=URL.createObjectURL(await response.blob());const a=document.createElement('a');a.href=url;a.download=row.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <section className={ed.block}><h2>Lampiran dan bukti</h2><Message error={error} notice={notice}/>{rows.map(row=><div key={row.id} className={ed.attachment}><span>{row.name}{row.size_bytes?` · ${Math.ceil(row.size_bytes/1024)} KiB`:''}</span><button className={ui.secondary} disabled={busy} onClick={()=>void download(row)}>{row.url?'Buka URL':'Unduh'}</button></div>)}{editable&&<><form onSubmit={submit} className={ed.section}><Field label="Lampiran file (maksimal 10 MiB)"><input type="file" name="file" required accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.docx,.xlsx,.zip" className={ui.input}/></Field><button className={ui.secondary} disabled={busy}>{busy?'Mengunggah…':'Unggah lampiran'}</button></form><form onSubmit={submit} className={ed.section}><Field label="Nama bukti"><input name="name" required maxLength={200} className={ui.input}/></Field><Field label="URL bukti HTTP/HTTPS"><input name="url" type="url" required maxLength={2048} className={ui.input}/></Field><button className={ui.secondary} disabled={busy}>Simpan tautan bukti</button></form></>}</section>
}

type EditorKind = 'followups' | 'knowledge'
type BoardLite = { cards: { id: string; title: string }[] }

// Create (no id) or edit one follow-up or article; the caller places it in a Modal or SidePanel.
export function OfficeEditor({ kind, id, taskId = '', onClose }: { kind: EditorKind; id?: string; taskId?: string; onClose(saved?: { id: string }): void }) {
  const tools = useOffice()
  const api = useOfficeApi(tools.workspaceId)
  const detail = useQuery({ queryKey: ['editor', tools.workspaceId, kind, id], queryFn: () => api<Detail>(`/api/office/${kind}/${id}`), enabled: Boolean(id) })
  const board = useQuery({ queryKey: ['board', tools.workspaceId], queryFn: () => api<BoardLite>('/api/office/board'), enabled: kind === 'followups' })
  if (id && !detail.data) return detail.isError ? <Message error={(detail.error as Error).message} /> : <p className={ui.muted} role="status">Memuat…</p>
  const tasks = (board.data?.cards ?? []).map(card => ({ id: card.id, title: card.title }) as OfficeRecord)
  return <EditorForm key={detail.data?.record.revision ?? 'new'} kind={kind} api={api} detail={detail.data ?? null} tasks={tasks} start={detail.data ? { ...detail.data.record.data } : initial(kind, tools.context?.userId ?? '', taskId)} onClose={onClose} />
}

function EditorForm({ kind, api, detail, tasks, start, onClose }: { kind: EditorKind; api: Api; detail: Detail | null; tasks: OfficeRecord[]; start: Draft; onClose(saved?: { id: string }): void }) {
  const qc = useQueryClient()
  const [draft, setDraft] = useState<Draft>(start)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const record = detail?.record
  async function send(body: object) {
    setBusy(true); setError('')
    try {
      const saved = await api<{ id: string }>(`/api/office/${kind}${record ? `/${record.id}` : ''}`, { method: record ? 'PATCH' : 'POST', body: JSON.stringify(body) })
      void qc.invalidateQueries({ queryKey: [kind === 'knowledge' ? 'articles' : 'followups'] })
      void qc.invalidateQueries({ queryKey: [kind === 'knowledge' ? 'article' : 'editor'] })
      onClose({ id: saved.id ?? record?.id ?? '' })
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  return <form className={ed.form} onSubmit={event => { event.preventDefault(); void send({ action: 'save', revision: record?.revision, data: draft }) }}>
    <Message error={error} />
    <fieldset className={ed.group} disabled={busy}>
      <Editor kind={kind} data={draft} setData={setDraft} members={[]} tasks={tasks} api={kind === 'knowledge' ? api : undefined} />
    </fieldset>
    <div className={ed.actions}>
      <button type="button" className={ui.ghost} disabled={busy} onClick={() => onClose()}>Batal</button>
      <button type="submit" className={ui.button} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
    </div>
    {kind === 'knowledge' && record && detail.history.length > 1 && <details className={ed.section}><summary className={ui.label}>Riwayat revisi</summary><ul className={ed.list}>{detail.history.filter(event => event.revision !== record.revision).map(event => <li key={event.id}><span>Revisi {event.revision} · {displayTime(event.created_at)}</span><button type="button" className={ui.ghost} disabled={busy} onClick={() => { if (window.confirm(`Pulihkan isi artikel ke revisi ${event.revision}?`)) void send({ action: 'restore', revision: record.revision, data: { version: event.revision } }) }}>Pulihkan</button></li>)}</ul></details>}
  </form>
}

type Report = { from: string; to: string; snapshot: string; activities: OfficeRecord[]; events: { created_at: string; action: string; snapshot: OfficeRecord }[] }

// Period report of task activities with DOCX export, formerly on the list view.
export function ActivityReport() {
  const tools = useOffice()
  const api = useOfficeApi(tools.workspaceId)
  const [from, setFrom] = useState(today().slice(0, 7) + '-01'), [to, setTo] = useState(today())
  const [report, setReport] = useState<Report | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('')
  async function run(work: () => Promise<void>) { setBusy(true); setError(''); try { await work() } catch (err) { setError((err as Error).message) } finally { setBusy(false) } }
  return <div className={ed.form}>
    <form className={ed.inline} onSubmit={event => { event.preventDefault(); void run(async () => setReport(await api<Report>(`/api/office/reports?from=${from}&to=${to}`))) }}>
      <Field label="Dari"><input required className={ui.input} type="date" value={from} onChange={event => setFrom(event.target.value)} /></Field>
      <Field label="Sampai"><input required className={ui.input} type="date" min={from} value={to} onChange={event => setTo(event.target.value)} /></Field>
      <button className={ui.secondary} disabled={busy}>{busy && !report ? 'Memuat…' : 'Tinjau'}</button>
    </form>
    <Message error={error} />
    {report && <>
      <p className={ui.muted}>{report.activities.length} aktivitas dan {report.events.length} perubahan task, {report.from} sampai {report.to}. Zona Asia/Jakarta.</p>
      {report.activities.length === 0 ? <p className={ui.muted}>Belum ada aktivitas pada periode ini.</p> : <ul className={ed.list}>{report.activities.slice(0, 100).map(row => <li key={row.id}><strong>{String(row.data.occurred_on)}</strong><span>{row.title}: {String(row.data.progress)}</span></li>)}</ul>}
      {report.activities.length > 100 && <p className={ui.muted}>Pratinjau menampilkan 100 aktivitas pertama. File DOCX memuat semuanya.</p>}
      <button className={ui.button} disabled={busy} onClick={() => void run(() => downloadFile(`/api/office/export?from=${report.from}&to=${report.to}&snapshot=${encodeURIComponent(report.snapshot)}`, tools.workspaceId))}>Unduh laporan DOCX</button>
    </>}
  </div>
}
