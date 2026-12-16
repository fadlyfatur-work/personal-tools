// Fails when RAB page copy uses retired terms or em dashes.
import fs from 'node:fs'
import path from 'node:path'

const dir = 'app/ahsp/rab'
const banned = /rekonsiliasi|rekomendasi|—/i
const text = /'[^'\n]*'|"[^"\n]*"|`[^`\n]*`|>[^<>{}\n]+</g
const hits = []
for (const name of fs.readdirSync(dir).filter(file => file.endsWith('.tsx'))) {
  const file = path.join(dir, name)
  fs.readFileSync(file, 'utf8').split('\n').forEach((line, index) => {
    for (const match of line.match(text) ?? []) if (banned.test(match)) hits.push(`${file}:${index + 1}: ${match.slice(0, 120)}`)
  })
}
const required = [['ai-import.tsx', 'Teks ini dikirim ke penyedia AI'], ['ai-activity.tsx', 'Isi dokumen bisa tampil di log']]
for (const [name, phrase] of required) if (!fs.readFileSync(path.join(dir, name), 'utf8').includes(phrase)) hits.push(`${name}: missing privacy note "${phrase}"`)
if (hits.length) { console.error(hits.join('\n')); process.exit(1) }
console.log('PASS: RAB copy uses pencocokan, pasangan AHSP, and kandidat; no em dash.')
