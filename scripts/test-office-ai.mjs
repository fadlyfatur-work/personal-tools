import assert from 'node:assert/strict'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'
const ai=loadSuiteModule('lib/office/ai-core.ts')
const plain=v=>JSON.parse(JSON.stringify(v))

// key encryption round-trips and never stores the key in clear
const secret='x'.repeat(40)
const sealed=ai.sealKey('sk-live-123456',secret)
assert.ok(!sealed.includes('sk-live'));assert.equal(ai.openKey(sealed,secret),'sk-live-123456')
assert.throws(()=>ai.openKey(sealed,'y'.repeat(40)))

// endpoint must be public https
for(const bad of ['http://api.example.com/v1','https://localhost/v1','https://127.0.0.1/x','https://10.0.0.5/x','https://192.168.1.2/x','https://[::1]/x','https://foo.local/x','ftp://x'])assert.equal(ai.validEndpoint(bad),false,bad)
assert.equal(ai.validEndpoint('https://api.openai.com/v1/chat/completions'),true)

// request shapes per provider
const o=ai.buildRequest({provider:'openai',endpoint:'https://api.openai.com/v1/chat/completions',model:'gpt-x'},'KEY','halo')
assert.equal(o.url,'https://api.openai.com/v1/chat/completions');assert.equal(o.headers.Authorization,'Bearer KEY')
assert.deepEqual(plain(o.body.messages),[{role:'user',content:'halo'}]);assert.equal(o.body.model,'gpt-x')
const g=ai.buildRequest({provider:'gemini',endpoint:'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',model:'gemini-x'},'KEY','halo')
assert.equal(g.url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-x:generateContent');assert.equal(g.headers['x-goog-api-key'],'KEY')
assert.equal(g.body.contents[0].parts[0].text,'halo')
const a=ai.buildRequest({provider:'anthropic',endpoint:'https://api.anthropic.com/v1/messages',model:'claude-x'},'KEY','halo')
assert.equal(a.headers['x-api-key'],'KEY');assert.equal(a.headers['anthropic-version'],'2023-06-01');assert.equal(a.body.messages[0].content,'halo');assert.ok(a.body.max_tokens>0)

assert.equal(ai.extractText('openai',{choices:[{message:{content:'A'}}]}),'A')
assert.equal(ai.extractText('gemini',{candidates:[{content:{parts:[{text:'A'},{text:'B'}]}}]}),'AB')
assert.equal(ai.extractText('anthropic',{content:[{type:'text',text:'A'}]}),'A')
assert.equal(ai.extractText('openai',{}),'')

// pre-built prompts: meeting tidy exists, custom overrides default, null resets
const f=ai.AI_FEATURES.meeting_tidy
assert.ok(f.label.includes('Rapat'));assert.match(f.defaultPrompt,/jangan menambah fakta/i)
assert.equal(ai.promptFor('meeting_tidy',null),f.defaultPrompt)
assert.equal(ai.promptFor('meeting_tidy','Kustom'),'Kustom')
assert.ok(ai.composePrompt('Instruksi','teks rapat').includes('teks rapat'))

// admin menu entry only for suite admin
const {officeNav}=loadSuiteModule('app/office/nav.ts')
const hrefs=role=>JSON.parse(JSON.stringify(officeNav(role).flatMap(g=>g.items.map(i=>i.href))))
assert.ok(hrefs({account:true,suiteAdmin:true}).includes('/office/settings/ai'))
assert.ok(!hrefs({account:true,suiteAdmin:false}).includes('/office/settings/ai'))
// v6 forms that reach local or private v4 hosts are refused; only global unicast v6 passes
for(const bad of ['https://[::ffff:127.0.0.1]/x','https://[::ffff:7f00:1]/x','https://[2002:7f00:1::]/x','https://[::]/x','https://0.0.0.0/x','https://2130706433/x'])assert.equal(ai.validEndpoint(bad),false,bad)
assert.equal(ai.validEndpoint('https://[2606:4700::1111]/v1'),true)
// a stored key only follows the endpoint while the host stays the same
assert.equal(ai.keyRequiredFor(null,'https://api.openai.com/v1'),true)
assert.equal(ai.keyRequiredFor('https://api.openai.com/v1/chat','https://api.openai.com/v2/x'),false)
assert.equal(ai.keyRequiredFor('https://api.openai.com/v1','https://evil.example.com/v1'),true)
// custom API: own name, no preset endpoint, sent in the OpenAI-compatible shape
{
  const custom=plain(ai.AI_PROVIDERS).find(item=>item.id==='custom')
  assert.ok(custom,'Custom is offered');assert.equal(custom.endpoint,'')
  const req=plain(ai.buildRequest({provider:'custom',name:'Server AI kantor',endpoint:'https://ai.example.go.id/v1/chat/completions',model:'m1'},'k','halo'))
  assert.equal(req.headers.Authorization,'Bearer k');assert.deepEqual(req.body.messages,[{role:'user',content:'halo'}])
  assert.equal(ai.extractText('custom',{choices:[{message:{content:'OK'}}]}),'OK')
  assert.equal(ai.aiSettingsError({provider:'custom',name:'  '}),'Nama API wajib diisi untuk format Custom.')
  assert.equal(ai.aiSettingsError({provider:'custom',name:'Server AI kantor'}),null)
  assert.equal(ai.aiSettingsError({provider:'openai',name:''}),null)
  const fs=await import('node:fs')
  const sql=fs.readFileSync('supabase/migrations/202612160001_office_ai_custom.sql','utf8')
  assert.match(sql,/'custom'/);assert.match(sql,/add column if not exists name text/)
  const route=fs.readFileSync('app/api/office/admin/ai/route.ts','utf8');assert.match(route,/'custom'\]\)/);assert.match(route,/name: z\.string\(\)/)
  const form=fs.readFileSync('app/office/settings/ai/ai-settings.tsx','utf8');assert.match(form,/form\.provider==='custom'&&<label[^>]*>Nama API/)
}
// a rejected call names the provider's reason, short and without the key
assert.equal(ai.providerReason({error:{code:400,message:'API key not valid. Please pass a valid API key.',status:'INVALID_ARGUMENT'}},'k-123'),'API key not valid. Please pass a valid API key.')
assert.equal(ai.providerReason({error:{message:'bad key k-123 sent'}},'k-123'),'bad key [key] sent')
assert.equal(ai.providerReason([{error:{message:'models/x is not found'}}],'k'),'models/x is not found','Gemini may wrap the error in an array')
assert.equal(ai.providerReason({error:{message:'x'.repeat(500)}},'k').length,300)
assert.equal(ai.providerReason('nope','k'),'')
// Gemini Interactions API (endpoint ending in /interactions): {model, input} in, outputs[].text back
{
  const conn={provider:'gemini',endpoint:'https://generativelanguage.googleapis.com/v1beta/interactions',model:'gemini-4-hydrogen'}
  const req=plain(ai.buildRequest(conn,'k','halo'))
  assert.equal(req.url,conn.endpoint);assert.equal(req.headers['x-goog-api-key'],'k')
  assert.deepEqual(req.body,{model:'gemini-4-hydrogen',input:'halo'})
  // docs: steps[type=model_output].content[type=text].text; thought steps carry a summary, not text
  assert.equal(ai.extractText('gemini',{object:'interaction',status:'completed',steps:[{type:'thought',summary:[{type:'text',text:'pikir'}]},{type:'model_output',content:[{type:'text',text:'O'},{type:'text',text:'K'}]}]}),'OK')
  assert.equal(ai.extractText('gemini',{candidates:[{content:{parts:[{text:'lama'}]}}]}),'lama','generateContent still works')
}
// several prompts per feature; the admin marks one active, otherwise the built-in prompt is used
{
  const fs=await import('node:fs')
  const def=ai.AI_FEATURES.meeting_tidy.defaultPrompt
  const rows=[{id:'a',name:'Ringan',prompt:'P-ringan',active:false,updated_at:'t1'},{id:'b',name:'Notulen',prompt:'P-notulen',active:true,updated_at:'t2'}]
  assert.equal(ai.activePrompt('meeting_tidy',rows),'P-notulen')
  assert.equal(ai.activePrompt('meeting_tidy',rows.map(r=>({...r,active:false}))),def,'no active row falls back to built-in')
  const list=plain(ai.promptList('meeting_tidy',rows))
  assert.deepEqual(list.map(i=>[i.id,i.name,i.active,i.builtin]),[[null,'Bawaan',false,true],['a','Ringan',false,false],['b','Notulen',true,false]])
  assert.equal(plain(ai.promptList('meeting_tidy',[]))[0].active,true,'built-in is active when nothing else is')
  assert.equal(ai.MAX_PROMPTS_PER_FEATURE,20)
  const sql=fs.readFileSync('supabase/migrations/202612160002_office_ai_prompt_variants.sql','utf8')
  assert.match(sql,/create table if not exists public\.office_ai_prompt_variants/)
  assert.match(sql,/create unique index if not exists [a-z_]+ on public\.office_ai_prompt_variants \(feature\) where active/)
  assert.match(sql,/insert into public\.office_ai_prompt_variants[\s\S]*from public\.office_ai_prompts/,'old custom prompts carried over')
  assert.match(sql,/revoke all on public\.office_ai_prompt_variants from anon, authenticated/)
  const route=fs.readFileSync('app/api/office/admin/ai/route.ts','utf8')
  for(const t of ['prompt_save','prompt_delete','prompt_activate'])assert.ok(route.includes(`z.literal('${t}')`),t)
  const server=fs.readFileSync('lib/office/ai.ts','utf8')
  assert.ok(!server.includes("from('office_ai_prompts')"),'old single-prompt table no longer read')
  assert.match(server,/office_ai_prompt_variants'\)\.select\('prompt'\)\.eq\('feature', feature\)\.eq\('active', true\)/)
}
// side panel: radio picks the active prompt, built-in is read-only (duplicate to edit), custom ones edit name + text
{
  const React=(await import('react')).default,{renderToStaticMarkup}=await import('react-dom/server')
  const page=loadSuiteModule('app/office/settings/ai/ai-settings.tsx',{'@/lib/tools/client':{toolsRequest:async()=>({})},'@/app/office/ui/shell':{useOffice:()=>({context:null})},'@/app/office/ui':loadSuiteModule('app/office/ui/index.tsx')})
  const items=plain(ai.promptList('meeting_tidy',[{id:'11111111-1111-4111-8111-111111111111',name:'Notulen',prompt:'P-notulen',active:true,updated_at:'t'}]))
  const html=renderToStaticMarkup(React.createElement(page.PromptManager,{feature:{feature:'meeting_tidy',label:'Rapat',items},onSaved(){}}))
  assert.match(html,/<fieldset[^>]*>\s*<legend[^>]*>Prompt yang dipakai<\/legend>/)
  assert.match(html,/type="radio"[^>]*checked=""[^>]*>[\s\S]*?Notulen|Notulen[\s\S]*?type="radio"[^>]*checked=""/)
  assert.ok(html.includes('>Tambah prompt<'))
  assert.match(html,/<input[^>]*value="Notulen"/,'active custom prompt opens in the editor')
  assert.match(html,/<textarea[^>]*>P-notulen<\/textarea>/)
  assert.ok(html.includes('>Hapus<')&&html.includes('>Simpan prompt<'))
  const builtin=renderToStaticMarkup(React.createElement(page.PromptManager,{feature:{feature:'meeting_tidy',label:'Rapat',items:plain(ai.promptList('meeting_tidy',[]))},onSaved(){}}))
  assert.match(builtin,/<textarea[^>]*readOnly=""/);assert.ok(builtin.includes('>Duplikat untuk diedit<'));assert.ok(!builtin.includes('>Hapus<'))
}
