import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

// getFintrackReport must survive a long history: ID lists travel in the URL and a response holds at most 1000 rows.
const compile = file => ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const load = (file, modules) => {
  const exports = {}
  vm.runInNewContext(compile(file), { exports, require: name => modules[name] || {}, Intl, Date })
  return exports
}

const transaction = index => ({ id: `t${index}`, plan_id: index < 900 ? 'mine' : 'theirs', type: 'expense', amount: 1, transaction_date: '2026-12-10', status: 'posted', category_id: null, from_account_id: 'a1' })
const transactions = Array.from({ length: 1500 }, (_, index) => transaction(index))
const tables = {
  fintrack_transactions: transactions,
  fintrack_transaction_entries: transactions.map(item => ({ transaction_id: item.id, account_id: 'a1' })),
  fintrack_accounts: [{ id: 'a1', plan_id: 'mine', archived: false }],
  fintrack_account_collaborators: [],
  fintrack_categories: [],
  fintrack_users: [{ id: 'u1', month_cutoff_day: 1 }],
}

function query(table) {
  let rows = tables[table], range = [0, 999], single = false, failure = null
  const builder = {
    select: () => builder,
    order: () => builder,
    is: () => builder,
    gte: () => builder,
    lte: () => builder,
    eq: (column, value) => { if (column === 'plan_id') rows = rows.filter(row => row.plan_id === value); return builder },
    in: (column, values) => {
      if (values.length > 300) failure = new Error('fetch failed: URL too long')
      else { const wanted = new Set(values); rows = rows.filter(row => wanted.has(row[column])) }
      return builder
    },
    range: (from, to) => { range = [from, to]; return builder },
    single: () => { single = true; return builder },
    then: (resolve, reject) => {
      const page = rows.slice(range[0], Math.min(range[1] + 1, range[0] + 1000))
      return Promise.resolve(failure ? { data: null, error: failure } : { data: single ? page[0] : page, error: null }).then(resolve, reject)
    },
  }
  return builder
}

const categories = load('lib/fintrackCategories.ts', {})
const report = load('lib/fintrackReport.ts', {
  '@/lib/fintrackCategories': categories,
  '@/lib/supabaseAdmin': { supabaseAdmin: { from: query } },
  '@/lib/fintrackUser': { getOwnedPlanId: async () => 'mine' },
})

const result = await report.getFintrackReport('u1', '2026-12')
// 900 own rows come from the plan query, the 600 others only through wallet entries beyond the first 1000.
assert.equal(result.transaction_total, 1500)
console.log('FinTrack report loading passed')
