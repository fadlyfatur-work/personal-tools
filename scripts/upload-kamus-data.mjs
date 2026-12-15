// Upload kamus-data-files/ (local only, gitignored) to the private Supabase bucket.
// Usage: node --env-file=.env.local scripts/upload-kamus-data.mjs
// Apply supabase/migrations/202612150002_security_hardening.sql first (creates the bucket).
import fs from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

const ROOT = 'kamus-data-files'
const BUCKET = 'kamus-data-private'
const TYPES = { '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' }

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('Supabase URL and server service-role key are required.')
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

const files = (await fs.readdir(ROOT, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile())
  .map(entry => path.relative(ROOT, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))

let failed = 0
for (const file of files) {
  const type = TYPES[path.extname(file).toLowerCase()]
  if (!type) { console.log(`skip  ${file}`); continue }
  const { error } = await db.storage.from(BUCKET).upload(file, await fs.readFile(path.join(ROOT, file)), { contentType: type, upsert: true })
  if (error) { failed++; console.error(`FAIL  ${file}: ${error.message}`) } else console.log(`ok    ${file}`)
}
if (failed) process.exit(1)
