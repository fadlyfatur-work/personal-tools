import assert from 'node:assert/strict'
import fs from 'node:fs'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'

const names=loadSuiteModule('lib/files/names.ts')
assert.equal(names.downloadName('Laporan Q3','r/x.pdf'),'Laporan Q3.pdf')
assert.equal(names.downloadName('a.pdf','r/x.pdf'),'a.pdf')
assert.equal(names.downloadName('Tautan','r/x'),'Tautan')
assert.equal(names.renameSchema.safeParse({name:'  '}).success,false)
assert.equal(names.renameSchema.safeParse({name:'x'.repeat(201)}).success,false)
assert.equal(names.renameSchema.parse({name:' Surat '}).name,'Surat')

const files=loadSuiteModule('app/office/files/files.ts')
assert.equal(files.roomWizardCanNext(0,{name:' ',pin:''}),false)
assert.equal(files.roomWizardCanNext(0,{name:'PU',pin:''}),true)
assert.equal(files.roomWizardCanNext(1,{name:'PU',pin:'1234'}),false)
assert.equal(files.roomWizardCanNext(1,{name:'PU',pin:'12345'}),true)
assert.equal(files.roomWizardCanNext(1,{name:'PU',pin:'12345a'}),false)
assert.equal(files.roomWizardCanNext(2,{name:'PU',pin:'12345'}),true)
const items=[{id:'a',name:'Satu'},{id:'b',name:'Dua'}]
assert.equal(files.pickItem(items,'b')?.name,'Dua')
assert.equal(files.pickItem(items,'zzz'),null,'unknown ?item= opens nothing')
assert.equal(files.pickItem(null,'a'),null)

// rename route exists and is admin-only (inside the templateAdmin branch, PATCH on an item)
const api=fs.readFileSync('lib/files/api.ts','utf8')
assert.match(api,/method==='PATCH'&&parts\[4\]&&!parts\[5\]/)
assert.ok(api.indexOf("method==='PATCH'&&parts[4]")>api.indexOf("getToolsContext(request,{templateAdmin:true})"),'rename sits behind the admin check')

const h=React.createElement
const rooms=loadSuiteModule('app/office/files/rooms.tsx',{'@/app/office/ui/shell':{useOffice:()=>({})},'@phosphor-icons/react':new Proxy({},{get:()=>()=>null})})
const room={id:'r',name:'Kementerian PU',description:'',active:true,revision:1,pin_configured:true,unlocked:true}
const guest=renderToStaticMarkup(h(rooms.RoomView,{room,admin:false,onBack(){},onChanged(){}}))
for(const label of ['Tambah','Ganti nama','Hapus'])assert.ok(!guest.includes(`>${label}<`),`guest has no ${label}`)
assert.ok(guest.includes('>Kunci<'))
const admin=renderToStaticMarkup(h(rooms.RoomView,{room,admin:true,onBack(){},onChanged(){}}))
assert.ok(admin.includes('>Tambah<'))
assert.ok(!admin.includes('role="dialog"'),'no panel open without a selected item')
