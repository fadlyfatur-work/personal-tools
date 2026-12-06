import { randomBytes, scryptSync } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'

// Membuat nilai env untuk PIN Kamus Data. Jangan commit hasilnya.
const terminal = createInterface({ input: stdin, output: stdout })
try {
  const pin = await terminal.question('PIN Kamus Data (6–12 angka): ')
  if (!/^\d{6,12}$/.test(pin)) throw new Error('PIN harus berisi 6–12 angka.')
  const salt = randomBytes(16)
  const hash = scryptSync(pin, salt, 32)
  stdout.write(`\nTambahkan ke .env.local dan env deploy (jangan commit):\nKAMUS_DATA_PIN_HASH=scrypt:${salt.toString('hex')}:${hash.toString('hex')}\nKAMUS_DATA_SESSION_SECRET=${randomBytes(32).toString('base64url')}\n`)
} finally { terminal.close() }
