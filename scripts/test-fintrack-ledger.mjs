// Wallet balance direction (incl. debt wallets) and PIN lockout order.
// Run: node scripts/test-fintrack-ledger.mjs
import assert from 'node:assert/strict'
import { loadSuiteModule } from './helpers/load-suite-module.mjs'

const { accountDelta, runningBalances } = loadSuiteModule('lib/fintrackLedger.ts')
const bank = { id: 'bank', classification: 'asset', current_balance: 900 }
const debt = { id: 'debt', classification: 'liability', current_balance: 400 }
const tx = (id, type, from, to, amount = 100) => ({ id, type, from_account_id: from, to_account_id: to, amount })

// Paying a debt: money leaves the bank and the amount owed shrinks.
const repay = tx('repay', 'transfer', 'bank', 'debt')
assert.equal(accountDelta(repay, bank), -100)
assert.equal(accountDelta(repay, debt), -100, 'Repaying must lower the debt, not raise it')
// Borrowing: money arrives in the bank and the amount owed grows.
const borrow = tx('borrow', 'transfer', 'debt', 'bank')
assert.equal(accountDelta(borrow, bank), 100)
assert.equal(accountDelta(borrow, debt), 100)
// Buying on credit raises the debt; ordinary spending and income move an asset normally.
assert.equal(accountDelta(tx('card', 'expense', 'debt', null), debt), 100)
assert.equal(accountDelta(tx('food', 'expense', 'bank', null), bank), -100)
assert.equal(accountDelta(tx('salary', 'income', null, 'bank'), bank), 100)
assert.equal(accountDelta(tx('other', 'expense', 'cash', null), bank), 0, 'Other wallets must not move')
// String amounts from Postgres numeric columns.
assert.equal(accountDelta({ ...repay, amount: '250.5' }, bank), -250.5)

// Running balance walks back from the current balance, newest first.
const { after, opening } = runningBalances(bank, [tx('t2', 'expense', 'bank', null, 100), tx('t1', 'income', null, 'bank', 1000)])
assert.equal(after.get('t2'), 900)
assert.equal(after.get('t1'), 1000)
assert.equal(opening, 0)
console.log('PASS: ledger direction for asset and debt wallets, running balances')

// PIN login: the attempt is counted before bcrypt runs, and a locked user never reaches bcrypt.
let lockedUntil = null, compared = 0, cleared = 0, sessions = 0
const user = { id: 'u1', email: 'user@example.invalid', name: 'User', pin_hash: 'hash', pin_version: 3 }
const supabaseAdmin = {
  rpc: async (name) => { assert.equal(name, 'fintrack_take_pin_attempt'); return { data: lockedUntil, error: null } },
  from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: user }) }) }),
    update: () => ({ eq: async () => { cleared++; return { error: null } } }),
  }),
}
const stubs = {
  bcryptjs: { __esModule: true, default: { compare: async pin => { compared++; return pin === '123456' } } },
  '@/lib/supabaseAdmin': { supabaseAdmin },
  './supabaseAdmin': { supabaseAdmin },
  '@/lib/fintrackSession': { createPinSession: async () => { sessions++ } },
  '@/lib/supabaseServer': { getSupabaseServer: async () => ({ auth: { signOut: async () => ({}) } }) },
  '@/lib/rateLimit': { clientKey: () => 'test', rateLimit: async () => ({ ok: true, retryAfter: 0 }) },
}
process.env.FINTRACK_SESSION_SECRET = 'x'.repeat(32)
const { POST } = loadSuiteModule('app/api/fintrack/auth/login/route.ts', stubs)
const login = pin => POST(new Request('https://app.test/api/fintrack/auth/login', { method: 'POST', body: JSON.stringify({ email: user.email, pin }) }))

assert.equal((await login('000000')).status, 401)
assert.equal(compared, 1)
assert.equal(cleared, 0, 'A wrong PIN must not reset the attempt counter')

lockedUntil = new Date(Date.now() + 60_000).toISOString()
const locked = await login('123456')
assert.equal(locked.status, 429)
assert.ok(Number(locked.headers.get('Retry-After')) > 0)
assert.equal(compared, 1, 'A locked account must be refused before bcrypt runs, even with the right PIN')
assert.equal(sessions, 0)

lockedUntil = null
assert.equal((await login('123456')).status, 200)
assert.equal(cleared, 1, 'A correct PIN resets the counter')
assert.equal(sessions, 1)
console.log('PASS: PIN attempt counted before bcrypt, lock refuses even the right PIN, success resets counter')
