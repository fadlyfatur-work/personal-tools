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
