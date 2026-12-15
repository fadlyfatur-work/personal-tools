import { scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { SignJWT, jwtVerify } from 'jose'

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>

export const KAMUS_COOKIE = 'kamus_data_session'
export const KAMUS_SESSION_SECONDS = 8 * 60 * 60

function secretKey() {
  const secret = process.env.KAMUS_DATA_SESSION_SECRET
  return secret && secret.length >= 32 ? new TextEncoder().encode(secret) : null
}

export function isKamusConfigured() {
  return Boolean(process.env.KAMUS_DATA_PIN_HASH && secretKey())
}

/** KAMUS_DATA_PIN_HASH berformat `scrypt:<salt hex>:<hash hex>` (buat dengan scripts/generate-kamus-data-secrets.mjs). */
export async function verifyKamusPin(pin: string) {
  const [scheme, saltHex, hashHex] = (process.env.KAMUS_DATA_PIN_HASH ?? '').split(':')
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false
  const expected = Buffer.from(hashHex, 'hex')
  const actual = await scryptAsync(pin, Buffer.from(saltHex, 'hex'), expected.length)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export async function createKamusToken() {
  const key = secretKey()
  if (!key) throw new Error('KAMUS_DATA_SESSION_SECRET is not configured')
  return new SignJWT({ scope: 'kamus-data' }).setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt().setExpirationTime(`${KAMUS_SESSION_SECONDS}s`).sign(key)
}

export async function isKamusTokenValid(token: string | undefined) {
  const key = secretKey()
  if (!token || !key) return false
  try {
    const { payload } = await jwtVerify(token, key)
    return payload.scope === 'kamus-data'
  } catch { return false }
}

export function kamusCookie(token: string, maxAge: number) {
  return `${KAMUS_COOKIE}=${encodeURIComponent(token)}; Path=/kamus-data-fitur; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`
}

export function readKamusCookie(request: Request) {
  const raw = request.headers.get('cookie')?.split(';').map(part => part.trim()).find(part => part.startsWith(`${KAMUS_COOKIE}=`))?.slice(KAMUS_COOKIE.length + 1)
  return raw ? decodeURIComponent(raw) : undefined
}

export function isSameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try { return new URL(origin).origin === new URL(request.url).origin } catch { return false }
}
