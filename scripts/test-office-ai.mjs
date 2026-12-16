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
