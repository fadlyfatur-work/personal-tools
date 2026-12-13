import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

function load(file, imports = {}) {
  const exports = {}
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports, require: name => imports[name] })
  return exports
}
const helpers = load('lib/fintrackCategories.ts')
const unordered = [
  { id: 'house', parent_id: 'shopping', name: 'Kebutuhan rumah', usage_count: 99 },
  { id: 'transport', name: 'Transportasi' },
  { id: 'food', parent_id: 'shopping', name: 'Bahan makanan' },
  { id: 'shopping', name: 'Belanja' },
  { id: 'fuel', parent_id: 'transport', name: 'Bensin' },
]
assert.deepEqual(Array.from(helpers.sortCategoryTree(unordered), item => item.id), ['shopping', 'food', 'house', 'transport', 'fuel'])
assert.equal(helpers.categoryLabel(unordered[0], unordered), 'Belanja > Kebutuhan rumah')
assert.equal(helpers.categoryLabel(unordered[3], unordered), 'Belanja')
assert.equal(unordered[0].id, 'house', 'Sorting does not mutate source order')
const categories = [
  { id: 'food', name: 'Makanan', type: 'expense', budget_mode: 'children' },
  { id: 'coffee', parent_id: 'food', name: 'Kopi', budget_amount: 100 },
  { id: 'lunch', parent_id: 'food', name: 'Makan siang', budget_amount: 200 },
  { id: 'old', parent_id: 'food', name: 'Lama', budget_amount: 900, archived_at: '2026-01-01' },
  { id: 'other', name: 'Makanan', type: 'expense', budget_amount: 500 },
]
const transactions = [
  { id: '1', category_id: 'coffee', type: 'expense', amount: 50, transaction_date: '2026-10-01' },
  { id: '2', category_id: 'lunch', type: 'expense', amount: 150, transaction_date: '2026-10-02' },
  { id: '3', category_id: 'food', type: 'expense', amount: 20, transaction_date: '2026-10-03' },
  { id: '4', category_id: 'other', type: 'expense', amount: 30, transaction_date: '2026-10-04' },
  { id: '5', type: 'transfer', amount: 900, transaction_date: '2026-10-04' },
]
assert.equal(helpers.categoryBudget(categories[0], categories), 300)
assert.equal(helpers.categoryBudget({ ...categories[0], budget_mode: 'fixed', budget_amount: 400 }, categories), 400)
const macro = helpers.categorySlices(transactions, categories, 'expense')
assert.equal(macro.length, 2, 'Same-name parents remain separate')
assert.equal(macro[0].amount, 220, 'Parent includes child spending and direct transactions')
const detail = helpers.categorySlices(transactions, categories, 'expense', 'food')
assert.equal(detail.length, 3)
assert.equal(detail.reduce((sum, item) => sum + item.amount, 0), 220)
assert.equal(helpers.categorySlices(transactions, categories, 'expense', null, false).find(item => item.category_id === 'coffee').amount, 50)
const reports = load('lib/fintrackReport.ts', { '@/lib/fintrackCategories': helpers })
const report = reports.buildFintrackReport('2026-10', 1, [...transactions, transactions[0]], categories)
assert.equal(report.expense[0].amount, 220, 'Duplicate transaction IDs do not inflate totals')
assert.equal(report.category_expense.find(item => item.category_id === 'lunch').amount, 150)
console.log('PASS: parent budgets, archived allocations, macro grouping, parent detail, direct spending, transfer exclusion, deduplication and full-period child totals.')

// Seven-day summary on the home cover.
{
  const exports = {}
  const code = ts.transpileModule(fs.readFileSync('lib/fintrackCategories.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  vm.runInNewContext(code, { exports, require: () => ({}) })
  const row = (day, type, amount, extra = {}) => ({ transaction_date: day, type, amount, ...extra })
  const week = exports.weekExpense([
    row('2026-03-03', 'expense', '1000'),
    row('2026-03-03', 'income', 5000),
    row('2026-02-25', 'expense', 200),
    row('2026-02-24', 'expense', 999),
    row('2026-03-04', 'expense', 999),
    row('2026-03-02', 'transfer', 999),
    row('2026-03-02', 'expense', 999, { is_adjustment: true }),
    row('2026-03-01', 'transfer', 300, { debt_payment_expense: true }),
  ], '2026-03-03')
  assert.equal(week.start, '2026-02-25', 'window is today and six days before, across months')
  assert.equal(week.expense, 1500, 'income, older, future, transfer and adjustment rows are left out')
  assert.equal(week.count, 3, 'only spending is counted')
  console.log('FinTrack week summary passed')
}
