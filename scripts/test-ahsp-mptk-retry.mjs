// MPTK API retries a statement timeout once, with a stubbed database: node scripts/test-ahsp-mptk-retry.mjs
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'
import ts from 'typescript'
import { z } from 'zod'

let calls = []
let failures = []
const timeout = { code: '57014', message: 'canceling statement due to statement timeout' }
const exports = {}
const imports = {
  zod: { z },
  '@/lib/supabaseAdmin': { getSupabaseAdmin: () => ({ rpc: async name => {
    calls.push(name)
    const error = name === 'ahsp_search_mptk' ? failures.shift() ?? null : null
    return { data: error ? null : name === 'ahsp_search_mptk' ? { items: [], component: null, total: 0 } : {}, error }
  } }) },
}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/api/ahsp/mptk/route.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
  { exports, require: name => imports[name], Response, URL, crypto: webcrypto, console: { error() {} } })
const get = () => exports.GET(new Request('http://localhost/api/ahsp/mptk'))
const searches = () => calls.filter(name => name === 'ahsp_search_mptk').length

failures = [timeout]
assert.equal((await get()).status, 200, 'One timeout is retried and succeeds')
assert.equal(searches(), 2)

calls = []; failures = [timeout, timeout]
const failed = await get()
assert.equal(failed.status, 503, 'A second timeout is reported')
assert.equal(searches(), 2, 'Only one retry')
assert.match((await failed.json()).error, /batas waktu/)

calls = []; failures = [{ code: 'PGRST202', message: 'missing' }]
assert.equal((await get()).status, 503)
assert.equal(searches(), 1, 'Other errors are not retried')
console.log('MPTK: statement timeout is retried once.')
