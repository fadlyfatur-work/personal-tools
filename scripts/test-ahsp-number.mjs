// Calculator input parsing and the SMKK unit-price path: node scripts/test-ahsp-number.mjs
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

const exports = {}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/ahsp.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports })
const { parseAhspNumber: parse, calculateAhsp } = exports

// Money follows Indonesian notation: dot groups thousands, comma marks decimals.
for (const [text, value] of [['125000', 125000], ['125.000', 125000], ['1.250.000', 1250000], ['1.250.000,50', 1250000.5], ['125000,50', 125000.5], ['0', 0], [' 7.500 ', 7500]]) {
  assert.equal(parse(text, 'rupiah'), value, `rupiah "${text}"`)
}
// A dot that is not a thousands group is rejected rather than guessed.
for (const text of ['125.00', '125000.50', '0.025', '1.25.000', '12.50.000', '', '-2', '1e5', '1,2,3', 'Rp 5000']) {
  assert.equal(parse(text, 'rupiah'), null, `rupiah "${text}" is rejected`)
}
// Quantities (volume, coefficient, percentage) still accept an unambiguous dot decimal.
for (const [text, value] of [['0.025', 0.025], ['0,025', 0.025], ['2.5', 2.5], ['1.2500', 1.25], ['1234.5', 1234.5], ['1.250.000', 1250000], ['1.000,5', 1000.5], ['12', 12]]) {
  assert.equal(parse(text), value, `quantity "${text}"`)
}
// "1.500" could mean 1,5 or 1500, so a quantity refuses it.
for (const text of ['1.500', '125.000', '-2', 'Infinity', '1e5', '1,2,3', '']) {
  assert.equal(parse(text), null, `quantity "${text}" is rejected`)
}

const smkk = { field: 'SMKK', name: 'Helm', unit: 'Buah', analysis_status: 'unavailable', output_quantity: 1, overhead_min: null, overhead_max: null, components: [] }
const priced = calculateAhsp(smkk, { volume: 5, overhead: 0, prices: { 'smkk-unit': 50000 }, coefficients: {} })
assert.equal(priced.total, 250000, 'SMKK without components is quantity × unit price')
assert.equal(priced.unitPrice, 50000)
const unpriced = calculateAhsp(smkk, { volume: 5, overhead: 0, prices: {}, coefficients: {} })
assert.equal(unpriced.total, null)
assert.equal(unpriced.rows.length, 1, 'The unit price row is offered even before it is filled')
assert.deepEqual(Array.from(unpriced.errors), ['Isi harga per unit.'])
const other = calculateAhsp({ ...smkk, field: 'Umum' }, { volume: 5, overhead: 0, prices: { 'smkk-unit': 50000 }, coefficients: {} })
assert.equal(other.total, null, 'Other fields without components still cannot be calculated')
assert.equal(other.rows.length, 0)
// Reconciliation differences are shown as text, never as raw JSON.
const { formatAhspDifference } = exports
assert.equal(formatAhspDifference({ kind: 'coefficient_difference', name: 'Pekerja', before: [0.5, 1200], after: [0.25] }), 'Koefisien berbeda: Pekerja · Sebelumnya: 0,5; 1.200 · SIPASTI: 0,25')
assert.equal(formatAhspDifference({ kind: 'unit', before: 'm3', after: null }), 'Satuan pekerjaan · Sebelumnya: m3 · SIPASTI: kosong')
assert.equal(formatAhspDifference({ kind: 'old_component_only', name: 'Semen' }), 'Komponen lama tidak ditemukan di data SIPASTI: Semen')
console.log('AHSP: Indonesian number parsing, SMKK unit price, and difference text passed.')
