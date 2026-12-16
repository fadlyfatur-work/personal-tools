import assert from 'node:assert/strict'
import fs from 'node:fs'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {suiteIcons as icons} from './helpers/suite-icons.mjs'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'

const h=React.createElement
const anyIcon=new Proxy({},{get:(t,k)=>k==='__esModule'?false:()=>null})
const link={default:({children,...props})=>{delete props.prefetch;return h('a',props,children)},__esModule:true}
const client={toolsRequest:async()=>[],ToolsRequestError:class extends Error{},useTools:()=>tools}
let tools={context:null,loading:false,error:'',workspaceId:'',setWorkspaceId(){},reload(){}}

const letters=loadSuiteModule('app/office/letters/page.tsx',{'@phosphor-icons/react':anyIcon,'next/link':link,'@/lib/tools/client':client})
const guest=renderToStaticMarkup(h(letters.Generators,{access:{tag:{id:'t',name:'PIN',kind:'x'},admin:false},reset(){},lock:async()=>{}}))
assert.ok(guest.includes('Generator surat'),'toolbar title')
assert.ok(!guest.includes('Pengaturan'),'no settings for PIN users')
assert.ok(guest.includes('Kunci'))
const admin=renderToStaticMarkup(h(letters.Generators,{access:{tag:null,admin:true},reset(){},lock:async()=>{}}))
assert.ok(/<button[^>]*aria-expanded="false"[^>]*>.*?Pengaturan/.test(admin),'settings toggle for admin')
const src=fs.readFileSync('app/office/letters/page.tsx','utf8')
assert.ok(/<SidePanel[^>]*>[\s\S]{0,80}<Settings/.test(src),'settings live in a SidePanel')
const picker=renderToStaticMarkup(h(letters.LetterPicker,{templates:[{id:'1',code:'surat_tugas',name:'Surat tugas'},{id:'2',code:'perjadin',name:'Perjadin'}],selected:'perjadin',onSelect(){}}))
assert.equal((picker.match(/aria-pressed="true"/g)||[]).length,1)
assert.ok(picker.includes('aria-pressed="false"'))

const shell=loadSuiteModule('app/office/ui/shell.tsx',{'next/link':link,'next/navigation':{usePathname:()=>'/office/deployments',useRouter:()=>({replace(){},refresh(){}})},'@phosphor-icons/react':icons,'@/lib/tools/client':client})
const deployments=loadSuiteModule('app/office/deployments/page.tsx',{'@/app/office/ui/shell':shell,'next/link':link,'@/lib/tools/client':client,'@phosphor-icons/react':anyIcon})
const page=renderToStaticMarkup(h(shell.OfficeShell,null,h(deployments.default)))
assert.ok(page.includes('Masuk untuk membuka Change Tracker'))
