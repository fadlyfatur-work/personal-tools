'use client'
import {useState,type FormEvent} from 'react'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {toolsRequest} from '@/lib/tools/client'
import {useOffice} from '@/app/office/ui/shell'
import {EmptyState,PasswordInput,SidePanel,Skeleton,Spinner,Toolbar,ui} from '@/app/office/ui'
import {AI_PROVIDERS,type AiProvider,type PromptItem} from '@/lib/office/ai-core'
import s from './ai-settings.module.css'

type Settings={provider:AiProvider;name?:string|null;endpoint:string;model:string;key_set:boolean;updated_at:string}
type Feature={feature:string;label:string;items:PromptItem[]}
type View={settings:Settings|null;prompts:Feature[];saved_id?:string}
const put=(body:unknown)=>toolsRequest<View>('/api/office/admin/ai',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})

export function AiSettings(){
  const {context}=useOffice()
  const qc=useQueryClient()
  const view=useQuery({queryKey:['ai-admin'],queryFn:()=>toolsRequest<View>('/api/office/admin/ai'),enabled:Boolean(context?.isSuiteAdmin),retry:false})
  const [open,setOpen]=useState<string|null>(null)
  if(!context?.isSuiteAdmin)return <><Toolbar title="Pengaturan AI"/><EmptyState title="Hanya admin aplikasi yang dapat membuka Pengaturan AI."/></>
  const update=(next:View)=>{qc.setQueryData(['ai-admin'],next);void qc.invalidateQueries({queryKey:['ai-tidy']})}
  const feature=view.data?.prompts.find(item=>item.feature===open)??null
  return <>
    <Toolbar title="Pengaturan AI"/>
    <div className={s.split}>
      <div className={s.main}>
        {view.error&&<div className={ui.page}><p className={ui.error} role="alert">{view.error.message}</p></div>}
        {view.isPending?<Skeleton rows={6}/>:view.data&&<>
          <section className={s.section} aria-labelledby="ai-connection"><h2 id="ai-connection">Koneksi</h2><Connection key={view.data.settings?.updated_at??'new'} settings={view.data.settings} onSaved={update}/></section>
          <section className={s.section} aria-labelledby="ai-prompts">
            <h2 id="ai-prompts">Prompt per fitur</h2>
            <p className={ui.muted}>Setiap menu yang memakai AI punya prompt bawaan. Tambahkan prompt sendiri lalu pilih yang dipakai.</p>
          </section>
          <div role="list" aria-label="Prompt per fitur">{view.data.prompts.map(item=><button key={item.feature} type="button" role="listitem" className={`${ui.row} ${s.promptRow}`} aria-current={open===item.feature||undefined} onClick={()=>setOpen(item.feature)}>
            <span className={s.name}>{item.label}</span>{(()=>{const active=item.items.find(row=>row.active);return <span className={s.badge} data-custom={active&&!active.builtin||undefined}>{active?.name??'Bawaan'}</span>})()}
          </button>)}</div>
        </>}
      </div>
      <SidePanel wide title={feature?.label??'Prompt'} open={Boolean(feature)} onClose={()=>setOpen(null)}>
        {feature&&<PromptManager key={feature.feature} feature={feature} onSaved={update}/>}
      </SidePanel>
    </div>
  </>
}

function Connection({settings,onSaved}:{settings:Settings|null;onSaved(view:View):void}){
  const [form,setForm]=useState({provider:settings?.provider??'openai' as AiProvider,name:settings?.name??'',endpoint:settings?.endpoint??AI_PROVIDERS[0].endpoint,model:settings?.model??'',api_key:''})
  const [state,setState]=useState<'idle'|'saving'|'testing'>('idle'),[error,setError]=useState(''),[notice,setNotice]=useState('')
  function run(next:'saving'|'testing',work:()=>Promise<string>){setState(next);setError('');setNotice('');work().then(setNotice).catch((e:Error)=>setError(e.message)).finally(()=>setState('idle'))}
  function provider(next:AiProvider){
    const known=AI_PROVIDERS.some(item=>item.endpoint===form.endpoint)
    setForm({...form,provider:next,endpoint:known||!form.endpoint?AI_PROVIDERS.find(item=>item.id===next)!.endpoint:form.endpoint})
  }
  function save(event:FormEvent){event.preventDefault();run('saving',async()=>{onSaved(await put({type:'settings',...form}));setForm(value=>({...value,api_key:''}));return 'Koneksi disimpan.'})}
  const test=()=>run('testing',async()=>{const result=await toolsRequest<{reply:string}>('/api/office/admin/ai',{method:'POST'});return `Koneksi berhasil. Balasan AI: "${result.reply}"`})
  return <form className={s.form} onSubmit={save}>
    <label className={ui.label}>Format API<select className={ui.input} value={form.provider} onChange={event=>provider(event.target.value as AiProvider)}>{AI_PROVIDERS.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
    {form.provider==='custom'&&<label className={ui.label}>Nama API<input className={ui.input} required maxLength={100} value={form.name} onChange={event=>setForm({...form,name:event.target.value})}/><span className={ui.muted}>Dipanggil dengan format kompatibel OpenAI (Bearer key).</span></label>}
    <label className={`${ui.label} ${s.wide}`}>Endpoint<input className={ui.input} type="url" required maxLength={500} value={form.endpoint} onChange={event=>setForm({...form,endpoint:event.target.value})}/><span className={ui.muted}>Alamat https lengkap. Tulis {'{model}'} bila nama model ada di alamat.</span></label>
    <label className={ui.label}>Model<input className={ui.input} required maxLength={200} value={form.model} onChange={event=>setForm({...form,model:event.target.value})}/></label>
    <label className={ui.label}>API key<PasswordInput what="API key" autoComplete="off" maxLength={1000} required={!settings} placeholder={settings?'Tersimpan — kosongkan jika tetap':''} value={form.api_key} onChange={event=>setForm({...form,api_key:event.target.value})}/></label>
    {error&&<p className={`${ui.error} ${s.wide}`} role="alert">{error}</p>}
    {notice&&<p className={`${ui.success} ${s.wide}`} role="status">{notice}</p>}
    <div className={s.actions}>
      {settings&&<button type="button" className={ui.secondary} disabled={state!=='idle'} onClick={test}>{state==='testing'?<><Spinner label="Menguji"/>Menguji…</>:'Uji koneksi'}</button>}
      <button className={ui.button} disabled={state!=='idle'}>{state==='saving'?'Menyimpan…':'Simpan koneksi'}</button>
    </div>
  </form>
}

// 'new' is an unsaved prompt; null is the built-in prompt.
type Pick=string|null|'new'

export function PromptManager({feature,onSaved}:{feature:Feature;onSaved(view:View):void}){
  const active=feature.items.find(item=>item.active)??feature.items[0]
  const [picked,setPicked]=useState<Pick>(active.id)
  const item=picked==='new'?null:feature.items.find(row=>row.id===picked)??feature.items[0]
  const [draft,setDraft]=useState({name:item?.name??'',prompt:item?.prompt??''})
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const builtin=picked!=='new'&&Boolean(item?.builtin)
  const dirty=picked==='new'||(!builtin&&(draft.name!==item?.name||draft.prompt!==item?.prompt))
  function open(next:Pick,value:{name:string;prompt:string}){
    if(dirty&&!window.confirm('Perubahan prompt belum disimpan. Buang perubahan?'))return
    setPicked(next);setDraft(value);setError('');setNotice('')
  }
  function send(body:object,done:string,after?:(view:View)=>void){
    setBusy(true);setError('');setNotice('')
    put({feature:feature.feature,...body}).then(view=>{onSaved(view);after?.(view);setNotice(done)}).catch((e:Error)=>setError(e.message)).finally(()=>setBusy(false))
  }
  function save(event:FormEvent){
    event.preventDefault()
    send({type:'prompt_save',id:picked==='new'?undefined:picked,name:draft.name,prompt:draft.prompt},'Prompt disimpan.',view=>{if(view.saved_id)setPicked(view.saved_id)})
  }
  function remove(){
    if(!item||!window.confirm(`Hapus prompt "${item.name}"?${item.active?' Fitur akan kembali memakai prompt bawaan.':''}`))return
    send({type:'prompt_delete',id:item.id},'Prompt dihapus.',()=>{const base=feature.items[0];setPicked(base.id);setDraft({name:base.name,prompt:base.prompt})})
  }
  return <div className={s.promptForm}>
    <fieldset className={s.choices} disabled={busy}>
      <legend className={ui.label}>Prompt yang dipakai</legend>
      {feature.items.map(row=><div key={row.id??'builtin'} className={s.choice} data-open={row.id===picked||undefined}>
        <label className={s.radio}><input type="radio" name={`active-${feature.feature}`} checked={row.active} onChange={()=>send({type:'prompt_activate',id:row.id},`"${row.name}" sekarang dipakai.`)}/><span>{row.name}</span></label>
        <button type="button" className={ui.ghost} aria-pressed={row.id===picked} onClick={()=>open(row.id,{name:row.name,prompt:row.prompt})}>{row.id===picked?'Sedang dibuka':row.builtin?'Lihat':'Edit'}</button>
      </div>)}
      {picked==='new'&&<div className={s.choice} data-open><span className={s.radio}><span>{draft.name||'Prompt baru'} (belum disimpan)</span></span></div>}
      <button type="button" className={ui.secondary} disabled={feature.items.length>20} onClick={()=>open('new',{name:'Prompt baru',prompt:draft.prompt})}>Tambah prompt</button>
    </fieldset>
    <form className={s.promptForm} onSubmit={save}>
      <label className={ui.label}>Nama prompt<input className={ui.input} required maxLength={80} readOnly={builtin} value={draft.name} onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
      <label className={ui.label}>Isi prompt<textarea className={`${ui.input} ${s.prompt}`} required maxLength={8000} readOnly={builtin} spellCheck={false} value={draft.prompt} onChange={event=>setDraft({...draft,prompt:event.target.value})}/></label>
      <p className={ui.muted}>{builtin?'Prompt bawaan tidak bisa diubah. Duplikat untuk membuat versi sendiri.':'Teks yang diproses pengguna ditempelkan otomatis di bawah prompt ini.'} {draft.prompt.length.toLocaleString('id-ID')}/8.000 karakter.</p>
      {error&&<p className={ui.error} role="alert">{error}</p>}{notice&&<p className={ui.success} role="status">{notice}</p>}
      <div className={s.actions}>
        {builtin
          ?<button type="button" className={ui.secondary} disabled={busy} onClick={()=>open('new',{name:'Salinan bawaan',prompt:draft.prompt})}>Duplikat untuk diedit</button>
          :<>
            {picked==='new'?<button type="button" className={ui.ghost} disabled={busy} onClick={()=>{setPicked(active.id);setDraft({name:active.name,prompt:active.prompt})}}>Batal</button>
              :<button type="button" className={ui.danger} disabled={busy} onClick={remove}>Hapus</button>}
            <button className={ui.button} disabled={busy||!dirty}>{busy?'Menyimpan…':'Simpan prompt'}</button>
          </>}
      </div>
    </form>
  </div>
}
