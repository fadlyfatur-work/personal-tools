import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {suiteIcons as icons} from './helpers/suite-icons.mjs'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'

const {officeNav,GUEST_ROUTES}=loadSuiteModule('app/office/nav.ts')
const hrefs=role=>JSON.parse(JSON.stringify(officeNav(role).flatMap(group=>group.items.map(item=>item.href))))
assert.deepEqual(hrefs({account:false,suiteAdmin:false}),['/office/letters','/office/files'])
assert.deepEqual([...GUEST_ROUTES],['/office/letters','/office/files'])
const member=hrefs({account:true,suiteAdmin:false})
assert.ok(member.includes('/office/settings/workspaces')&&!member.includes('/office/settings/users'))
for(const href of ['/office/tasks','/office/followups','/office/meetings','/office/knowledge','/office/letters','/office/files','/office/monitoring','/office/deployments'])assert.ok(member.includes(href),href)
assert.ok(hrefs({account:true,suiteAdmin:true}).includes('/office/settings/users'))

let pathname='/office/files',tools={context:null,loading:false,error:'',workspaceId:'',setWorkspaceId(){},reload(){}}
const shell=loadSuiteModule('app/office/ui/shell.tsx',{
  'next/link':{default:({children,...props})=>{delete props.prefetch;return React.createElement('a',props,children)},__esModule:true},
  'next/navigation':{usePathname:()=>pathname,useRouter:()=>({replace(){},refresh(){}})},
  '@phosphor-icons/react':icons,
  '@/lib/tools/client':{useTools:()=>tools,toolsRequest:async()=>({})},
})
const h=React.createElement
const guest=renderToStaticMarkup(h(shell.OfficeShell,null,h(shell.RequireAccount,{feature:'Papan tugas'},'RAHASIA')))
assert.equal((guest.match(/<main\b/g)||[]).length,1,'one main landmark')
assert.match(guest,/<a[^>]*href="\/office\/files"[^>]*aria-current="page"/)
assert.match(guest,/href="\/tools\/login[^"]*"/,'guest sees Masuk')
assert.ok(!guest.includes('href="/office/tasks"'),'guest has no member routes')
assert.ok(guest.includes('Masuk untuk membuka Papan tugas'))
assert.ok(!guest.includes('RAHASIA'),'guarded children hidden from guest')
assert.match(guest,/aria-controls="office-navigation"/)
assert.match(guest,/<button[^>]*aria-expanded="(true|false)"[^>]*>|<button[^>]*>[^<]*<\/button>/)
assert.ok(/aria-label="Ciutkan menu"[^>]*aria-expanded|aria-expanded="[a-z]+"[^>]*aria-label="Ciutkan menu"/.test(guest),'collapse button has aria-expanded')

tools={...tools,context:{userId:'u',email:'e',name:'Rina',workspaceId:'w',role:'owner',isTemplateAdmin:false,isSuiteAdmin:false,workspaces:[{id:'w',name:'Pribadi'}]},workspaceId:'w'}
pathname='/office/tasks'
const member2=renderToStaticMarkup(h(shell.OfficeShell,null,h(shell.RequireAccount,{feature:'Papan tugas'},'ISI PAPAN')))
assert.ok(member2.includes('ISI PAPAN'))
assert.match(member2,/<a[^>]*href="\/office\/tasks"[^>]*aria-current="page"/)
assert.ok(member2.includes('Keluar'))
