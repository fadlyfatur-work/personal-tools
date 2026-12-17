import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import PizZip from 'pizzip'

function load(file, imports) {
  const exports = {}
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText
  vm.runInNewContext(code, { exports, require: name => { if (!(name in imports)) throw new Error(name); return imports[name] }, Date, Set, Map, Number, JSON, Uint8Array, TextEncoder, TextDecoder, Math, Array, Object, String, RegExp, Error })
  return exports
}
const ahsp = load('lib/ahsp.ts', {})
const rab = load('lib/ahspRab.ts', { './ahsp': ahsp })
const plain = value => JSON.parse(JSON.stringify(value))
const cell = text => ({ text: String(text), value: typeof text === 'number' ? text : null, formula: false })
const sheetOf = (rows, columns = ['A', 'B', 'C', 'D']) => {
  const cells = {}
  rows.forEach((values, r) => values.forEach((v, c) => { if (v !== '' && v !== undefined) cells[`${columns[c]}${r + 1}`] = cell(v) }))
  return { name: 'Data', hidden: false, lastRow: rows.length, cells, merges: [], columns, mapping: { name: '', code: '', unit: '', volume: '', price: '', total: '', start: 1 } }
}
const mapping = { code: 'A', name: 'B', unit: 'C', volume: '', price: 'D', total: '', start: 2 }

const cat = [
  { id: 'p', code: '2.2.1.4.2', name: 'Beton mutu rendah fc 10 MPa manual', unit: 'm3', regulation: 'SE 47/2026', regulation_status: '' },
  { id: 'a', code: '2.2.1.4.2', name: 'Beton mutu rendah fc 10 MPa manual', unit: 'm3', regulation: 'SE 182/2025', regulation_status: 'Digantikan oleh SE 47/2026' },
  { id: 'x', code: '9.9.9', name: 'Galian tanah biasa', unit: 'm3', regulation: 'SE 47/2026', regulation_status: '' },
  { id: 'y', code: '9.9.9', name: 'Galian tanah biasa', unit: 'm3', regulation: 'PERMEN 08/2023', regulation_status: '' },
]

// Task 1: extraction and matching per mode
const sheet = sheetOf([['Kode', 'Uraian', 'Satuan', 'Harga'], ['2.2.1.4.2', 'Beton mutu rendah fc 10 MPa manual', 'm3', 125000], ['2.2.1.4.2', 'Beton mutu rendah', '', '']])
const umumRows = rab.extractRabRows(sheet, mapping, 'umum')
const rabRows = rab.extractRabRows(sheet, mapping)
assert.equal(umumRows[0].price, null, 'umum ignores price')
assert.equal(rabRows[0].price, 125000, 'umum ignores price (rab keeps it)')
assert.equal(umumRows.find(r => r.row === 3)?.excluded, false, 'umum keeps coded row without unit')

const base = { ...plain(umumRows[0]), reviewed: true, issues: [] }
let out = rab.matchAhspRow({ ...base, code: ' 2.2.1.4.2 ', name: 'Beton mutu rendah fc 10 MPa manual', unit: 'm3' }, cat, 'umum')
assert.equal(out.status, 'matched', 'code match case and space')
assert.equal(out.candidate.id, 'p', 'code match case and space: primary first')
out = rab.matchAhspRow({ ...base, code: '2.2.1.4.2', name: 'Beton mutu rendah 10 MPa', unit: 'M3' }, cat, 'umum')
assert.equal(out.status, 'matched', 'code match lowercase')
out = rab.matchAhspRow({ ...base, code: '2.2.1.4.2', name: 'Pagar kawat duri', unit: 'bh' }, cat, 'umum')
assert.equal(out.status, 'review', 'code match but unrelated')
assert.equal(out.candidate, null, 'code match but unrelated: no pair')
assert.equal(out.candidates[0].id, 'p', 'code match but unrelated: first candidate')
const noCode = { ...base, code: '', name: 'Beton mutu rendah fc 10 MPa manual', unit: 'm3' }
const fallback = rab.matchRabRow(noCode, cat)
out = rab.matchAhspRow(noCode, cat, 'umum')
assert.deepEqual([out.status, out.candidate?.id], [fallback.status, fallback.candidate?.id], 'no code falls back')
const coded = { ...base, code: '9.9.9', name: 'Beton mutu rendah fc 10 MPa manual', unit: 'm3' }
const rabMatch = rab.matchRabRow(coded, cat)
out = rab.matchAhspRow(coded, cat, 'rab')
assert.deepEqual([out.status, out.candidate?.id], [rabMatch.status, rabMatch.candidate?.id], 'rab ignores code')
assert.equal(rab.detectRabMapping(sheetOf([['No', 'Nama Pekerjaan', 'Satuan'], ['1', 'Galian tanah', 'm3']], ['A', 'B', 'C'])).name, 'B', 'detect item header')

// Task 2: Umum Excel export
const xlsx = load('lib/ahspRabExcel.ts', { pizzip: PizZip, './ahspRab': rab })
const matchedRow = { ...base, code: '2.2.1.4.2', name: 'Beton mutu rendah fc 10 MPa manual', unit: 'm3', price: 125000, volume: 2, total: 250000, status: 'matched', candidate: cat[0] }
const openRow = { ...base, id: 'Data:B3:3', row: 3, code: '', name: 'Pagar kawat duri', unit: 'bh', status: 'review', candidate: null }
const context = { filename: 'daftar.xlsx', sheets: [{ name: 'Data', lastRow: 3, start: 2 }], catalogAt: '2026-12-16', completed: true }
const workbook = bytes => {
  const zip = new PizZip(bytes)
  const names = [...zip.file('xl/workbook.xml').asText().matchAll(/<sheet name="([^"]+)"/g)].map(m => m[1])
  const sheets = Object.fromEntries(names.map((name, i) => [name, zip.file(`xl/worksheets/sheet${i + 1}.xml`).asText()]))
  const firstRow = name => [...sheets[name].split('</row>')[0].matchAll(/<t xml:space="preserve">([^<]*)<\/t>/g)].map(m => m[1])
  return { names, text: Object.values(sheets).join(''), firstRow }
}
const umumBook = workbook(xlsx.exportRabWorkbook([matchedRow, openRow], { ...context, mode: 'umum' }))
assert.ok(umumBook.names.includes('Hasil'), 'umum sheets: Hasil')
assert.ok(!umumBook.names.includes('Final RAB'), 'umum sheets: no Final RAB')
for (const money of ['Harga Satuan (Rupiah)', 'Total Harga (Rupiah)', 'Total harga']) assert.ok(!umumBook.text.includes(money), `umum no money: ${money}`)
assert.deepEqual(umumBook.firstRow('Hasil'), ['Kode sumber', 'Uraian sumber', 'Satuan sumber', 'Kode AHSP', 'Item AHSP', 'Satuan AHSP', 'Regulasi', 'Bidang', 'Status', 'Catatan'], 'umum hasil header')
assert.ok(umumBook.text.includes('Cocok regulasi utama') && umumBook.text.includes('Pagar kawat duri'), 'umum hasil rows')
const fieldRow = { ...matchedRow, candidate: { ...cat[0], field: 'Bina Marga' } }
assert.ok(workbook(xlsx.exportRabWorkbook([fieldRow], { ...context, mode: 'umum' })).text.includes('Bina Marga'), 'umum hasil shows field')
assert.ok(workbook(xlsx.exportRabWorkbook([fieldRow], context)).text.includes('Bina Marga'), 'rab export shows field')
const rabBook = workbook(xlsx.exportRabWorkbook([matchedRow, openRow], context))
assert.ok(rabBook.names.includes('Final RAB') && rabBook.text.includes('Harga Satuan (Rupiah)'), 'rab unchanged')

// Task 4: 5,000-row limit per sheet
assert.equal(rab.RAB_MAX_ROWS, 5000, 'row limit 5000')
assert.equal(rab.rabRowLimitError({ name: 'Data', lastRow: 6200 }), 'Sheet Data berisi 6.200 baris. Maks. 5.000 baris per sheet; pisahkan ke sheet lain lalu unggah ulang.', 'row limit message')
assert.equal(rab.rabRowLimitError({ name: 'Data', lastRow: 5000 }), '', 'row limit message: within limit')
const big = sheetOf([['Kode', 'Uraian', 'Satuan', 'Harga'], ...Array.from({ length: 4999 }, (_, i) => [`1.${i}`, `Pekerjaan nomor ${i}`, 'm3', ''])])
assert.equal(rab.extractRabRows(big, mapping, 'umum').filter(r => !r.excluded).length, 4999, 'reads 5000 rows')

// Final review fixes
out = rab.matchAhspRow({ ...base, code: '2.2.1.4. 2', name: 'Beton K-100 manual', unit: 'm3' }, cat, 'umum')
assert.equal(out.candidate?.id, 'p', 'inner space in code still matches by code')
out = rab.matchAhspRow({ ...base, code: '9.9.9', name: 'Galian tanah biasa', unit: 'm3' }, [...cat, { ...cat[2], id: 'z', code: '9.9.9', name: 'Galian tanah keras', regulation: 'PERMEN 08/2023' }], 'umum')
assert.equal(out.status, 'review', 'distinct items under one code still need review')
out = rab.matchAhspRow({ ...base, code: '9.9.9', name: 'Galian tanah biasa', unit: 'm3' }, [cat[3], cat[2]], 'umum')
assert.deepEqual([out.status, out.candidate?.id], ['matched', 'x'], 'same item in both main regulations matches, SE 47/2026 first')
const headed = sheetOf([['Kode', 'Uraian', 'Satuan', 'Harga'], ['A', 'PEKERJAAN TANAH', '', ''], ['1', 'UMUM', '', ''], ['2.2.1.4.2', 'Beton mutu rendah', '', '']])
assert.deepEqual(plain(rab.extractRabRows(headed, mapping, 'umum').map(r => r.excluded)), [true, true, false], 'coded group headings stay excluded in Umum')
assert.equal(rab.rabMappingConflict({ ...mapping, price: 'A' }, 'umum'), '', 'hidden price column does not block Umum')
assert.ok(rab.rabMappingConflict({ ...mapping, unit: 'A' }, 'umum'), 'visible duplicate still blocks Umum')
assert.ok(rab.rabMappingConflict({ ...mapping, price: 'A' }, 'rab'), 'RAB keeps full duplicate check')
const legacy = workbook(xlsx.exportRabWorkbook([matchedRow], { ...context, sheets: [{ name: 'Data', lastRow: 3000, start: 2, limit: 1000 }] }))
assert.ok(legacy.text.includes('TERBATAS: hanya baris Excel 1–1.000 per sheet terpilih'), 'legacy 1.000-row session export says limited')
assert.ok(/<v>1000<\/v>/.test(legacy.text), 'legacy export processed end row is 1.000')
console.log('PASS: Task 1 mode extraction and matching; Task 2 Umum export; Task 4 row limit; review fixes.')
