// MPTK cache migration: same results as before, kept in step with ahsp_items. Local PGlite only.
// node scripts/test-ahsp-mptk-cache.mjs [--snapshot=<json from ahsp_items>]
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const entry = ['.tools', '.next'].map(dir => `${dir}/ahsp-sql-test/node_modules/@electric-sql/pglite/dist/index.js`).find(existsSync)
assert.ok(entry, 'PGlite belum terpasang; lihat docs/ahsp.md')
const { PGlite } = await import(pathToFileURL(entry).href)

const migration = '202612080001_ahsp_mptk_cache.sql'
const run = (db, file) => db.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'))
const database = async () => {
  const db = new PGlite()
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;')
  for (const file of readdirSync('supabase/migrations').filter(name => name.includes('ahsp') && name < migration).sort()) await run(db, file)
  return db
}
const call = async (db, name, args = {}) => {
  const entries = Object.entries(args)
  return (await db.query(`select ${name}(${entries.map(([key], i) => `${key}=>$${i + 1}`).join(',')}) as result`, entries.map(([, value]) => value))).rows[0].result
}
const timings = []
const read = async (db, label) => {
  const out = {}
  const timed = async (name, fn) => {
    const start = performance.now()
    out[name] = await fn()
    timings.push([label, name, Math.round(performance.now() - start)])
  }
  await timed('search', () => call(db, 'ahsp_search_mptk'))
  await timed('stats', () => call(db, 'ahsp_mptk_validation_stats'))
  await timed('coefficients', () => call(db, 'ahsp_mptk_coefficients', { p_keys: out.search.items.map(item => item.key) }))
  await timed('keyword', () => call(db, 'ahsp_search_mptk', { p_q: 'semen', p_group: 'bahan' }))
  await timed('detail', () => call(db, 'ahsp_search_mptk', { p_key: out.search.items[0]?.key ?? '' }))
  await timed('archive', () => call(db, 'ahsp_search_mptk', { p_regulation: 'SE 182/2025' }))
  out.validation = (await db.query('select * from ahsp_mptk_validation order by item_id, position')).rows
  out.occurrences = (await db.query('select * from ahsp_mptk_occurrences order by item_id, position')).rows
  return out
}
const same = (after, before) => { for (const key of Object.keys(before)) assert.deepEqual(after[key], before[key], `"${key}" is unchanged by the migration`) }

const snapshot = process.argv.find(arg => arg.startsWith('--snapshot='))?.slice(11)
if (snapshot) {
  const db = await database()
  const { items, sources } = JSON.parse(readFileSync(snapshot, 'utf8'))
  await db.query('insert into ahsp_sources select * from jsonb_populate_recordset(null::ahsp_sources, $1::jsonb)', [JSON.stringify(sources)])
  const columns = Object.keys(items[0]).join(',')
  await db.query(`insert into ahsp_items (${columns}) select ${columns} from jsonb_populate_recordset(null::ahsp_items, $1::jsonb)`, [JSON.stringify(items)])
  await db.exec('analyze')
  const before = await read(db, 'sebelum')
  const start = performance.now()
  await run(db, migration)
  console.log(`migrasi: ${Math.round(performance.now() - start)} ms untuk ${items.length} item`)
  await db.exec('analyze')
  same(await read(db, 'sesudah'), before)
  console.log(`komponen: ${before.validation.length}, hasil identik`)
  console.table(timings.filter(t => t[0] === 'sebelum').map(([, name, ms]) => ({ kueri: name, sebelum_ms: ms, sesudah_ms: timings.find(t => t[0] === 'sesudah' && t[1] === name)[2] })))
  await db.close()
  process.exit(0)
}

const db = await database()
await db.exec(`insert into ahsp_sources (id,title,annex,url,sha256,page_count,checked_at)
  values ('source','Sumber uji','Lampiran I','https://example.test/source','test',50,now())`)
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const item = (n, components, extra = {}) => {
  const data = { id: id(n), code: `J${n}`, name: `Pekerjaan ${n}`, unit: 'm3', field: 'Umum', regulation: 'SE 47/2026', analysis_status: 'extracted', reconciliation_status: 'cocok', source_id: 'source', page_from: 4, output_quantity: 10, components, ...extra }
  const columns = Object.keys(data).join(',')
  return db.query(`insert into ahsp_items (${columns}) select ${columns} from jsonb_populate_record(null::ahsp_items, $1::jsonb)`, [JSON.stringify(data)])
}
const part = (name, unit, group = 'tenaga', extra = {}) => ({ name, unit, group, code: '', coefficient: .2, expression: '', ...extra })
await item(1, [part('Pekerja', 'OH'), part('Semen', 'kg', 'bahan', { variables: [{ code: 'x' }] }), part('Bahan Pasir', 'm3', 'tenaga', { sourceLine: ' B Bahan Pasir' }), part('', 'OH'), part('Helm', 'bh', 'smkk')])
await item(2, [part('Mandor', 'jam')], { analysis_origin: 'sipasti', analysis_status: 'needs_review' })
await item(3, [part('Semen', 'kg', 'bahan')], { regulation: 'SE 182/2025' })
await item(4, [part('Arsip', 'kg', 'bahan')], { archived_at: '2026-01-01T00:00:00Z' })
await item(5, [], { analysis_status: 'unavailable' })

const before = await read(db, 'sebelum')
assert.ok(before.occurrences.some(row => row.name === 'Mandor'), 'Fixture covers the SIPASTI labor-hour rule')
assert.ok(before.occurrences.some(row => row.category_corrected), 'Fixture covers a corrected category')
await run(db, migration)
same(await read(db, 'sesudah'), before)

const names = async () => (await db.query('select distinct name from ahsp_mptk_occurrences order by name')).rows.map(row => row.name)
await db.exec('set role service_role')
await item(6, [part('Tukang', 'OH')])
assert.ok((await names()).includes('Tukang'), 'A new item is cached')
await db.query('update ahsp_items set components=$1 where id=$2', [JSON.stringify([part('Kepala Tukang', 'OH')]), id(6)])
assert.ok((await names()).includes('Kepala Tukang') && !(await names()).includes('Tukang'), 'Changed components replace the old rows')
await db.query("update ahsp_items set analysis_origin='pdf' where id=$1", [id(2)])
assert.ok(!(await names()).includes('Mandor'), 'A changed origin revalidates the unit')
await db.query('update ahsp_items set archived_at=now() where id=$1', [id(6)])
assert.ok(!(await names()).includes('Kepala Tukang'), 'Archived items leave the views')
await db.query("update ahsp_items set components='[]', analysis_status='unavailable' where id=$1", [id(1)])
assert.equal((await db.query('select count(*)::int as n from ahsp_mptk_cache where item_id=$1', [id(1)])).rows[0].n, 0)
await db.query('delete from ahsp_items where id=$1', [id(3)])
assert.equal((await db.query('select count(*)::int as n from ahsp_mptk_cache where item_id=$1', [id(3)])).rows[0].n, 0, 'Deleting an item removes its rows')
await db.query('select ahsp_mptk_cache_rebuild()')
const count = async () => (await db.query('select count(*)::int as n from ahsp_mptk_cache')).rows[0].n
const rebuilt = await count()
await db.query('select ahsp_mptk_cache_rebuild()')
assert.equal(await count(), rebuilt, 'Rebuild is repeatable')
await db.exec('reset role')
for (const role of ['anon', 'authenticated']) {
  await db.exec(`set role ${role}`)
  await assert.rejects(db.query('select * from ahsp_mptk_cache'), /permission denied/)
  await assert.rejects(db.query('select ahsp_mptk_cache_rebuild()'), /permission denied/)
  await db.exec('reset role')
}
await run(db, migration)
assert.equal(await count(), rebuilt, 'Running the migration twice is safe')

// The rollback written in the migration header.
const cached = await names()
const views = readFileSync('supabase/migrations/202611210002_ahsp_item_archiving.sql', 'utf8')
  .match(/create or replace view public\.ahsp_mptk_[\s\S]*?;/g)
assert.equal(views.length, 2)
await db.exec(`${views.join('\n')}
  drop trigger ahsp_mptk_cache_sync on public.ahsp_items;
  drop function public.ahsp_mptk_cache_sync(), public.ahsp_mptk_cache_rebuild(), public.ahsp_mptk_cache_item(uuid, jsonb, text);
  drop table public.ahsp_mptk_cache;`)
assert.deepEqual(await names(), cached, 'Rollback restores the uncached views')
await item(7, [part('Operator', 'OH')])
assert.ok((await names()).includes('Operator'))
await db.close()
console.log('MPTK cache: identical results, trigger upkeep, rebuild, access rules, and rollback passed.')
