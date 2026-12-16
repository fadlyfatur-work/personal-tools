'use client'
import {useState,type FormEvent} from 'react'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {toolsRequest} from '@/lib/tools/client'
import {useOffice} from '@/app/office/ui/shell'
import {EmptyState,PasswordInput,SidePanel,Skeleton,Spinner,Toolbar,ui} from '@/app/office/ui'
import {AI_PROVIDERS,type AiProvider} from '@/lib/office/ai-core'
import s from './ai-settings.module.css'

type Settings={provider:AiProvider;name?:string|null;endpoint:string;model:string;key_set:boolean;updated_at:string}
type Prompt={feature:string;label:string;prompt:string;default_prompt:string;custom:boolean;updated_at:string|null}
type View={settings:Settings|null;prompts:Prompt[]}
const put=(body:unknown)=>toolsRequest<View>('/api/office/admin/ai',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})

export function AiSettings(){
  const {context}=useOffice()
  const qc=useQueryClient()
  const view=useQuery({queryKey:['ai-admin'],queryFn:()=>toolsRequest<View>('/api/office/admin/ai'),enabled:Boolean(context?.isSuiteAdmin),retry:false})
  const [open,setOpen]=useState<string|null>(null)
  if(!context?.isSuiteAdmin)return <><Toolbar title="Pengaturan AI"/><EmptyState title="Hanya admin aplikasi yang dapat membuka Pengaturan AI."/></>
  const update=(next:View)=>{qc.setQueryData(['ai-admin'],next);void qc.invalidateQueries({queryKey:['ai-tidy']})}
  const prompt=view.data?.prompts.find(item=>item.feature===open)??null
  return <>
    <Toolbar title="Pengaturan AI"/>
    <div className={s.split}>
      <div className={s.main}>
        {view.error&&<div className={ui.page}><p className={ui.error} role="alert">{view.error.message}</p></div>}
        {view.isPending?<Skeleton rows={6}/>:view.data&&<>
          <section className={s.section} aria-labelledby="ai-connection"><h2 id="ai-connection">Koneksi</h2><Connection key={view.data.settings?.updated_at??'new'} settings={view.data.settings} onSaved={update}/></section>
          <section className={s.section} aria-labelledby="ai-prompts">
            <h2 id="ai-prompts">Prompt per fitur</h2>
            <p className={ui.muted}>Setiap menu yang memakai AI punya prompt bawaan. Ubah isinya bila hasil AI perlu disesuaikan.</p>
          </section>
          <div role="list" aria-label="Prompt per fitur">{view.data.prompts.map(item=><button key={item.feature} type="button" role="listitem" className={`${ui.row} ${s.promptRow}`} aria-current={open===item.feature||undefined} onClick={()=>setOpen(item.feature)}>
            <span className={s.name}>{item.label}</span><span className={s.badge} data-custom={item.custom||undefined}>{item.custom?'Diubah':'Bawaan'}</span>
          </button>)}</div>
        </>}
      </div>
      <SidePanel wide title={prompt?.label??'Prompt'} open={Boolean(prompt)} onClose={()=>setOpen(null)}>
        {prompt&&<PromptEditor key={`${prompt.feature}:${prompt.updated_at}`} prompt={prompt} onSaved={update}/>}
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

function PromptEditor({prompt,onSaved}:{prompt:Prompt;onSaved(view:View):void}){
  const [text,setText]=useState(prompt.prompt),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  function save(value:string|null,done:string){setBusy(true);setError('');setNotice('');put({type:'prompt',feature:prompt.feature,prompt:value}).then(view=>{onSaved(view);setNotice(done)}).catch((e:Error)=>setError(e.message)).finally(()=>setBusy(false))}
  return <form className={s.promptForm} onSubmit={event=>{event.preventDefault();save(text,'Prompt disimpan.')}}>
    <p className={ui.muted}>Teks yang diproses pengguna ditempelkan otomatis di bawah prompt ini.</p>
    <textarea className={`${ui.input} ${s.prompt}`} aria-label={`Prompt ${prompt.label}`} required maxLength={8000} value={text} onChange={event=>setText(event.target.value)}/>
    {error&&<p className={ui.error} role="alert">{error}</p>}{notice&&<p className={ui.success} role="status">{notice}</p>}
    <div className={s.actions}>
      {prompt.custom&&<button type="button" className={ui.ghost} disabled={busy} onClick={()=>{if(window.confirm('Kembalikan prompt ke isi bawaan?'))save(null,'Prompt dikembalikan ke bawaan.')}}>Kembalikan bawaan</button>}
      <button className={ui.button} disabled={busy||text===prompt.prompt}>Simpan prompt</button>
    </div>
  </form>
}
