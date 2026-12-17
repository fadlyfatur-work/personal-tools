import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'

const ui=loadSuiteModule('app/office/ui/index.tsx')
const h=React.createElement
const r=(C,p,...c)=>renderToStaticMarkup(h(C,p,...c))

const w0=r(ui.Wizard,{steps:['Layanan','Environment','Alamat'],step:0,canNext:false,onBack(){},onNext(){}},'isi')
assert.match(w0,/<button[^>]*disabled[^>]*>Lanjut<\/button>/,'Lanjut disabled until step valid')
assert.ok(!w0.includes('>Kembali<'),'no Kembali on first step')
assert.ok(w0.includes('Langkah 1 dari 3'))
const w2=r(ui.Wizard,{steps:['Layanan','Environment','Alamat'],step:2,canNext:true,nextLabel:'Simpan & cek sekarang',onBack(){},onNext(){}},'isi')
assert.ok(w2.includes('>Simpan &amp; cek sekarang<'))
assert.ok(w2.includes('>Kembali<'))

assert.equal(r(ui.SidePanel,{title:'Detail',open:false,onClose(){}},'x'),'')
const p=r(ui.SidePanel,{title:'Detail',open:true,onClose(){}},'x')
assert.match(p,/role="dialog"/)
const labelled=p.match(/aria-labelledby="([^"]+)"/)
assert.ok(labelled&&p.includes(`id="${labelled[1]}"`),'panel labelled by its title id')

assert.match(r(ui.SearchBox,{value:'',onChange(){},label:'Cari dokumen'}),/<input[^>]*type="search"[^>]*aria-label="Cari dokumen"|<input[^>]*aria-label="Cari dokumen"[^>]*type="search"/)
assert.ok(!r(ui.EmptyState,{title:'Belum ada ruang.'}).includes('<button'))
const sp=r(ui.Spinner,{label:'Memuat'})
assert.match(sp,/role="status"/);assert.match(sp,/aria-label="Memuat"/)
const tabs=r(ui.Tabs,{tabs:[{id:'a',label:'Detail'},{id:'b',label:'Riwayat'}],value:'b',onChange(){}})
assert.match(tabs,/role="tablist"/);assert.match(tabs,/aria-selected="true"[^>]*>Riwayat/)
assert.ok(r(ui.Toolbar,{title:'Ruang berkas'}).includes('Ruang berkas'))
assert.equal(r(ui.Modal,{title:'Tambah',open:false,onClose(){}},'x'),'')
assert.match(r(ui.Modal,{title:'Tambah',open:true,onClose(){}},'x'),/<dialog/)
// password and PIN fields start hidden with an eye toggle that names what it reveals
const pw=r(ui.PasswordInput,{what:'PIN',id:'pin-x',value:'',onChange(){}})
assert.match(pw,/<input[^>]*id="pin-x"[^>]*type="password"|<input[^>]*type="password"[^>]*id="pin-x"/)
assert.match(pw,/<button[^>]*type="button"[^>]*aria-controls="pin-x"[^>]*aria-pressed="false"[^>]*aria-label="Tampilkan PIN"/)
assert.match(r(ui.PasswordInput,{value:'',onChange(){}}),/aria-label="Tampilkan kata sandi"/)
// a wide side panel for long text such as AI prompts
assert.match((await import("node:fs")).readFileSync("app/office/ui/index.tsx","utf8"),/className=\{wide\?`\$\{s\.panel\} \$\{s\.panelWide\}`:s\.panel\}/)
{ const css=(await import('node:fs')).readFileSync('app/office/ui/ui.module.css','utf8');assert.match(css,/\.panelWide\{width:min\(640px,100%\)\}/)
  const ai=(await import('node:fs')).readFileSync('app/office/settings/ai/ai-settings.module.css','utf8');assert.match(ai,/textarea\.prompt\{min-height:max\(320px,calc\(100dvh - \d+px\)\)/)
  assert.match((await import('node:fs')).readFileSync('app/office/settings/ai/ai-settings.tsx','utf8'),/<SidePanel [^>]*wide/) }
// SidePanel focuses itself once when opened; a new onClose each render must not pull focus out of a field
{ const src=(await import('node:fs')).readFileSync('app/office/ui/index.tsx','utf8')
  const body=src.slice(src.indexOf('export function SidePanel'),src.indexOf('export function',src.indexOf('export function SidePanel')+10))
  assert.ok(!/\},\[open,onClose\]\)/.test(body),'focus effect does not depend on onClose')
  assert.match(body,/ref\.current\?\.focus\(\)[\s\S]*?\},\[open\]\)/,'focus runs when open changes only') }
