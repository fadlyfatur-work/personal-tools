import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'

// The list view and the old workspace module are gone everywhere under app/.
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):/\.(tsx?|css)$/.test(e.name)?[path.join(dir,e.name)]:[])
for(const file of walk('app')){
  const src=fs.readFileSync(file,'utf8')
  assert.ok(!src.includes('view=list'),`${file} still links view=list`)
  assert.ok(!/from ['"](\.\.?\/)+workspace['"]|app\/office\/workspace['"]/.test(src),`${file} imports workspace`)
}
assert.ok(!fs.existsSync('app/office/workspace.tsx'))
assert.ok(!fs.existsSync('app/office/office.module.css'))

const icons=new Proxy({},{get:()=>()=>null})
const query={useQuery:()=>({data:undefined,isPending:false,isError:false}),useQueryClient:()=>({invalidateQueries(){},setQueryData(){}}),useMutation:()=>({mutate(){},isPending:false})}
const stubs={'@phosphor-icons/react':icons,'@tanstack/react-query':query,'@/app/office/ui/shell':{useOffice:()=>({workspaceId:'w',context:{userId:'u1',role:'member'}})}}
const ed=loadSuiteModule('app/office/editors.tsx',stubs)

const f=renderToStaticMarkup(React.createElement(ed.OfficeEditor,{kind:'followups',onClose(){}}))
for(const label of ['Perihal tindak lanjut','Task terkait','PIC / pihak yang dihubungi','Target respons'])assert.ok(f.includes(label),`followup field ${label}`)
assert.ok(/<button[^>]*type="submit"[^>]*>Simpan</.test(f),'Simpan submit')
assert.ok(f.includes('>Batal<'))
assert.ok(!f.includes('Lingkup'),'followups have no visibility field')

const k=renderToStaticMarkup(React.createElement(ed.OfficeEditor,{kind:'knowledge',onClose(){}}))
for(const label of ['Judul','Lingkup','Artikel / snippet','Tag (pisahkan dengan koma)'])assert.ok(k.includes(label),`article field ${label}`)
assert.ok(!k.includes('Pulihkan'),'no history for a new article')

const init=JSON.parse(JSON.stringify(ed.initial('followups','u1','t1')))
assert.equal(init.task_id,'t1');assert.equal(init.status,'waiting')
