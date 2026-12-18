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
// Lapang design: Figtree, 15px text, 40px controls, 10px radius, floating panels; tokens scoped to Office only
{
  const fs=await import('node:fs'),path=await import('node:path')
  assert.match(fs.readFileSync('app/office/layout.tsx','utf8'),/Figtree\(\{[^}]*variable:\s*'--font-office'/)
  const shell=fs.readFileSync('app/office/ui/shell.module.css','utf8')
  for(const token of ['--office-text:15px','--office-text-sm:13px','--office-ctrl:40px','--office-radius:10px','--office-card-radius:14px','--office-bar:60px','--suite-accent:#24589f'])assert.ok(shell.includes(token),token)
  assert.match(shell,/:global\(\[data-theme=dark\]\)>\.layout\{[^}]*--suite-accent:#3a6cb8/)
  assert.match(shell,/@media\(prefers-color-scheme:dark\)\{:global\(\[data-theme=system\]\)>\.layout\{[^}]*--suite-accent:#3a6cb8/)
  assert.match(shell,/\.sidebar\{[^}]*border-radius:var\(--office-card-radius\)/,'floating sidebar')
  assert.match(shell,/\.main\{[^}]*overflow:clip/,'rounded main keeps sticky toolbars working')
  const files=[];const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);e.isDirectory()?walk(p):p.endsWith('.module.css')&&files.push(p)}};walk('app/office')
  for(const f of files){const css=fs.readFileSync(f,'utf8');for(const old of ['font-size:13px','font-size:12px','min-height:32px','border-radius:6px'])assert.ok(!css.includes(old),`${f} still has ${old}`)}
  assert.match(fs.readFileSync('app/office/ui/ui.module.css','utf8'),/min-height:var\(--office-ctrl\)/)
}
// Lapang spacing: content never touches the main panel edge; sections share the 24px side inset
{
  const fs=await import('node:fs')
  const read=p=>fs.readFileSync(p,'utf8')
  const doc=read('app/office/letters/documents.module.css')
  assert.match(doc,/\.embedded\{padding:24px;[^}]*font-family:inherit;font-size:inherit/,'generator surat keeps the 24px inset and Office type')
  assert.ok(!/\.embedded\{padding:0/.test(doc),'no zero-padding override for the embedded generator')
  assert.match(read('app/office/meetings/meetings.module.css'),/\.editor\{[^}]*margin:20px 24px/,'meeting editor sits inside the panel')
  assert.match(read('app/office/ui/ui.module.css'),/\.toolbar~:is\(\.error,\.success\)\{margin:16px 24px 0\}/,'messages right under a toolbar are inset')
  for(const [f,sel] of [['app/office/files/files.module.css','lead'],['app/office/monitoring/monitoring.module.css','filters'],['app/office/monitoring/monitoring.module.css','group'],['app/office/monitoring/monitoring.module.css','notices'],['app/office/settings/ai/ai-settings.module.css','section']])
    assert.match(read(f),new RegExp(`\\.${sel}\\{[^}]*padding:[0-9]+px 24px`),`${f} .${sel} uses the 24px side inset`)
  for(const f of ['app/office/editors.module.css','app/office/files/files.module.css','app/office/monitoring/monitoring.module.css','app/office/settings/ai/ai-settings.module.css','app/office/tasks/board.module.css'])
    assert.ok(!read(f).includes('100dvh - 45px'),`${f} still sizes against the old 45px toolbar`)
}
// Ruang berkas opens on a grid of whole-card buttons, so the click target is the full card
{
  const fs=await import('node:fs')
  const tsx=fs.readFileSync('app/office/files/rooms.tsx','utf8'),css=fs.readFileSync('app/office/files/files.module.css','utf8')
  assert.match(tsx,/<ul className=\{f\.rooms\} aria-label="Daftar ruang">/,'room list is a real list')
  assert.match(tsx,/<li key=\{room\.id\}><button type="button" className=\{f\.roomCard\}/,'each room is one card-sized button')
  assert.match(css,/\.rooms\{[^}]*grid-template-columns:repeat\(auto-fill,minmax\(260px,1fr\)\)/,'responsive card grid')
  assert.match(css,/\.roomCard\{[^}]*width:100%;[^}]*min-height:132px/,'card fills its cell')
  assert.match(css,/\.roomCard:focus-visible\{outline:2px solid var\(--suite-accent\)/,'visible keyboard focus')
}
