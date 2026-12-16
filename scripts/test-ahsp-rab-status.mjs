import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

function load(file, imports) {
  const exports = {}
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText
  vm.runInNewContext(code, { exports, require: name => { if (!(name in imports)) throw new Error(name); return imports[name] }, Date, Set, Map, Number, JSON })
  return exports
}
const rab = load('lib/ahspRab.ts', { './ahsp': load('lib/ahsp.ts', {}) })
const plain = value => JSON.parse(JSON.stringify(value))

const base = { total: 43, primary: 0, additional: 0, review: 30, missing: 13, checkedMissing: 0, pending: 0, excluded: 23, excludedReview: 10, issues: 0, percent: 0, additionalPercent: 0, amount: 0, missingAmounts: 0 }
assert.deepEqual(plain(rab.rabStatusLine(base)), { text: '43 item perlu ditinjau · 10 baris dikecualikan perlu dicek', done: false })
assert.deepEqual(plain(rab.rabStatusLine({ ...base, primary: 40, checkedMissing: 3, excludedReview: 0 })), { text: 'Semua item selesai', done: true })
assert.equal(rab.rabStatusLine({ ...base, pending: 5, excludedReview: 0 }).text, '38 item perlu ditinjau · 5 item belum dicocokkan')
assert.deepEqual(plain(rab.rabStatusLine({ ...base, primary: 38, checkedMissing: 3, excludedReview: 0, pending: 2 })), { text: '2 item belum dicocokkan', done: false })
assert.equal(rab.rabStatusLine({ ...base, total: 1500, excludedReview: 0 }).text, '1.500 item perlu ditinjau')
assert.deepEqual(plain(rab.rabStatusLine({ ...base, total: 0, review: 0, missing: 0, excludedReview: 0 })), { text: 'Belum ada item', done: false }, 'No active items is not done')

const candidate = { id: 'c', code: '1.22', name: 'Koordinator Manajemen dan Keselamatan Lalu Lintas (KMKL)', unit: 'Orang-Bulan', regulation: 'SE 47/2026', regulation_status: '' }
const row = { name: 'Koordinator Manajemen dan Keselamatan Lalu Lintas', unit: 'LS' }
const tags = plain(rab.rabDifferenceTags(row, candidate))
assert.deepEqual(tags.map(t => t.label), ['Satuan beda: LS / Orang-Bulan', 'Uraian beda'])
assert.deepEqual(tags.map(t => t.detail), plain(rab.rabDifferences(row, candidate)), 'detail keeps the full export sentence')
assert.deepEqual(plain(rab.rabDifferenceTags({ name: 'Beton fc 20 MPa', unit: '' }, { ...candidate, name: 'Beton fc 15 MPa', unit: 'm3' })).map(t => t.label), ['Satuan kosong', 'Spesifikasi beda', 'Uraian beda'])
console.log('PASS: RAB status line and difference tags.')
