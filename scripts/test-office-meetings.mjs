import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'

const note=loadSuiteModule('lib/office/meeting-note.ts')
const {meetingSchema}=loadSuiteModule('lib/office/domain.ts')
const heads=['PEMBAHASAN','TANYA JAWAB','TINDAK LANJUT','KEPUTUSAN']

const draft=note.meetingDraft('2026-12-15')
assert.equal(draft.title,'');assert.equal(draft.date,'2026-12-15')
let last=-1
for(const head of heads){const at=draft.description.indexOf(head);assert.ok(at>last,`${head} in order`);last=at}

const record=note.toMeetingRecord({title:' Rapat koordinasi ',date:'2026-12-15',description:draft.description})
assert.equal(record.held_at,'2026-12-15T09:00:00+07:00')
assert.equal(record.discussion,draft.description)
assert.ok(meetingSchema.safeParse(record).success,'record passes meetingSchema')
const kept=note.toMeetingRecord({title:'A',date:'2026-12-16',description:'x'},{title:'Lama',held_at:'2026-01-01T09:00:00+07:00',location:'Aula',chair:'Budi'})
assert.equal(kept.location,'Aula','older fields kept');assert.equal(kept.title,'A')
assert.ok(meetingSchema.safeParse(kept).success)
assert.equal(note.meetingDate('2026-03-04T02:00:00Z'),'2026-03-04')

const prompt=note.tidyPrompt('rapat bahas angaran')
assert.ok(prompt.includes('rapat bahas angaran'))
assert.match(prompt,/jangan menambah fakta/i)
const input=draft.description
assert.equal(note.parseTidy('```text\nPEMBAHASAN\nAnggaran dibahas.\n```',input.replace(/TANYA JAWAB|TINDAK LANJUT|KEPUTUSAN/g,'')),'PEMBAHASAN\nAnggaran dibahas.')
assert.throws(()=>note.parseTidy('PEMBAHASAN\nTANYA JAWAB\nTINDAK LANJUT',input),/KEPUTUSAN/)
assert.throws(()=>note.parseTidy('   ',input))

import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
const notes=loadSuiteModule('app/office/meetings/notes.tsx',{'@/app/office/ui/shell':{useOffice:()=>({workspaceId:'w'})}})
const form=props=>renderToStaticMarkup(React.createElement(notes.MeetingForm,{initial:note.meetingDraft('2026-12-15'),editable:true,aiEnabled:true,onBusy(){},onTidy:async t=>t,onSave:async()=>{},...props}))
const full=form({})
assert.ok(full.includes('Rapihkan dengan AI')&&full.includes('>Simpan<'))
assert.match(full,/type="date"[^>]*value="2026-12-15"|value="2026-12-15"[^>]*type="date"/)
assert.match(full,/<span id="[^"]+">Deskripsi<\/span>/,"description has a visible label the editor points at")
assert.ok(!form({aiEnabled:false}).includes('Rapihkan dengan AI'),'AI button hidden without key')
assert.ok(!form({editable:false}).includes('>Simpan<'),'read-only note has no Simpan')
// new notes are shared with the workspace so the catalog is a team catalog; an existing private note stays private
assert.equal(record.visibility,'workspace')
assert.equal(note.toMeetingRecord({title:'A',date:'2026-12-16',description:'x'},{title:'Lama',visibility:'private'}).visibility,'private')
// closing asks first only when the note differs from what was opened
const start={title:'',date:'2026-12-16',description:'PEMBAHASAN'}
assert.equal(note.meetingDirty(start,{...start}),false)
assert.equal(note.meetingDirty(start,{...start,description:'PEMBAHASAN\nisi'}),true)
// the note editor is an inline section under the toolbar, not a modal, with a tall notepad
{
  const src=fs.readFileSync('app/office/meetings/notes.tsx','utf8')
  assert.ok(!/<Modal\b/.test(src),'no modal for meeting notes')
  assert.ok(/<section className=\{m\.editor\}[^>]*aria-labelledby/.test(src),'inline labelled section')
  const css=fs.readFileSync('app/office/meetings/meetings.module.css','utf8')
  assert.match(css,/\.notepad :global\(\.ql-editor\)\{[^}]*min-height:max\(420px,calc\(100dvh - \d+px\)\)/)
}
// rich text: the template is HTML headings, older plain notes open as HTML, AI and export read plain lines
{
  const t=note.meetingDraft('2026-12-16').description
  for(const head of heads)assert.ok(t.includes(`<h2>${head}</h2>`),`${head} is a heading`)
  assert.equal(note.toEditorHtml('PEMBAHASAN\nAnggaran <naik> & disetujui\n\nKEPUTUSAN'),'<h2>PEMBAHASAN</h2><p>Anggaran &lt;naik&gt; &amp; disetujui</p><p><br></p><h2>KEPUTUSAN</h2>')
  assert.equal(note.toEditorHtml('<h2>PEMBAHASAN</h2><p>x</p>'),'<h2>PEMBAHASAN</h2><p>x</p>','HTML stays as is')
  assert.equal(note.htmlToPlain('<h2>PEMBAHASAN</h2><p>A &amp; <strong>B</strong></p><ul><li>satu</li><li>dua</li></ul><p><br></p><h2>KEPUTUSAN</h2>'),'PEMBAHASAN\nA & B\n- satu\n- dua\n\nKEPUTUSAN')
  const html='<h2>PEMBAHASAN</h2><p>angaran</p><h2>KEPUTUSAN</h2><p>ok</p>'
  assert.match(note.tidyPrompt(html),/HTML/,'format rule is always appended, even to an edited prompt')
  assert.match(note.tidyPrompt(html,'Prompt admin.'),/Pertahankan tag HTML/)
  assert.equal(note.parseTidy('```html\n<h2>PEMBAHASAN</h2><p>Anggaran.</p><h2>KEPUTUSAN</h2><p>Setuju.</p>\n```',html),'<h2>PEMBAHASAN</h2><p>Anggaran.</p><h2>KEPUTUSAN</h2><p>Setuju.</p>')
  assert.throws(()=>note.parseTidy('<h2>PEMBAHASAN</h2><p>Anggaran.</p>',html),/KEPUTUSAN/)
  const long=meetingSchema.safeParse(note.toMeetingRecord({title:'A',date:'2026-12-16',description:'<p>'+'x'.repeat(30000)+'</p>'}))
  assert.ok(long.success,'formatted notes may exceed 20,000 characters of markup')
  const src=fs.readFileSync('app/office/meetings/notes.tsx','utf8')
  assert.ok(!src.includes('<textarea'),'description uses the rich editor');assert.match(src,/dynamic\(\(\) => import\('\.\/rich-note'\), \{ ssr: false \}\)/)
  const editor=fs.readFileSync('app/office/meetings/rich-note.tsx','utf8')
  assert.ok(!/innerHTML\s*=/.test(editor),'stored HTML never goes straight into innerHTML')
  assert.match(editor,/clipboard\.convert\(\{ html/)
  const exp=fs.readFileSync('app/api/office/export/route.ts','utf8');assert.match(exp,/htmlToPlain\(String\(d\.discussion/)
}
