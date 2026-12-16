import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'

const model=loadSuiteModule('app/office/monitoring/model.ts')
const can=model.monitorWizardCanNext
const base={serviceId:'',environmentId:'',url:'',name:''}
assert.equal(can(0,base),false);assert.equal(can(0,{...base,serviceId:'s1'}),true)
assert.equal(can(1,{...base,serviceId:'s1'}),false);assert.equal(can(1,{...base,serviceId:'s1',environmentId:'e1'}),true)
assert.equal(can(2,{...base,url:'ftp://x',name:'A'}),false)
assert.equal(can(2,{...base,url:'https://sipd.go.id/health',name:' '}),false)
assert.equal(can(2,{...base,url:'https://sipd.go.id/health',name:'SIPD'}),true)
assert.equal(can(2,{...base,url:'bukan url',name:'X'}),false)
assert.equal(model.nameFromUrl('https://sipd.kemendagri.go.id/health'),'sipd.kemendagri.go.id')
assert.equal(model.nameFromUrl('nope'),'')
assert.deepEqual(JSON.parse(JSON.stringify(model.MONITOR_DEFAULTS)),{expected_statuses:[200],interval_seconds:300,timeout_ms:10000,failure_threshold:3,recovery_threshold:2})

const services=[{id:'s2',name:'Zeta'},{id:'s1',name:'Alfa'},{id:'s3',name:'Kosong'}]
const mon=(id,service_id)=>({id,service_id,name:id})
const groups=JSON.parse(JSON.stringify(model.groupByService([mon('a','s2'),mon('b','s1'),mon('c','s2')],services)))
assert.deepEqual(groups.map(g=>g.service.name),['Alfa','Zeta'])
assert.deepEqual(groups[1].monitors.map(m=>m.id),['a','c'])

const icons=new Proxy({},{get:()=>()=>null})
const stubs={'@phosphor-icons/react':icons,'@/app/office/ui/shell':{useOffice:()=>({workspaceId:'w'})}}
const view=loadSuiteModule('app/office/monitoring/monitor-view.tsx',stubs)
const empty={services:[],environments:[],deployments:[],rollbacks:[],monitors:[],incidents:[],notifications:[],range:{from:'2026-12-01T00:00:00Z',to:'2026-12-16T00:00:00Z'}}
const html=renderToStaticMarkup(React.createElement(view.MonitoringBoard,{data:empty,writable:true,selectedId:null,onAdd(){},onOpen(){}}))
assert.ok(html.includes('Belum ada layanan yang dipantau'))
assert.equal((html.match(/Tambah monitor pertama/g)||[]).length,1)
assert.ok(!html.includes('<select'),'no filters before data exists')
assert.ok(!html.includes('Kelola layanan'))

const wiz=loadSuiteModule('app/office/monitoring/monitor-wizard.tsx',stubs)
const inv={...empty,services:[{id:'s1',name:'SIPD'}]}
const w=renderToStaticMarkup(React.createElement(wiz.MonitorWizard,{data:inv,onClose(){},onSaved(){},onInventory(){}}))
assert.equal((w.match(/>SIPD</g)||[]).length,1,'existing service listed once')
assert.ok(w.includes('Layanan baru'))
assert.ok(w.includes('Langkah 1 dari 3'))
