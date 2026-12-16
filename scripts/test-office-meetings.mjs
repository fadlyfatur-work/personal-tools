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
assert.match(full,/<textarea[^>]*>PEMBAHASAN/)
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
  assert.match(css,/textarea\.notepad\{[^}]*min-height:max\(420px,calc\(100dvh - \d+px\)\)/)
}
