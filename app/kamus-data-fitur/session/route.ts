import { createKamusToken, isKamusConfigured, isSameOrigin, kamusCookie, KAMUS_SESSION_SECONDS, verifyKamusPin } from '@/lib/kamusDataAuth'
import { clientKey, rateLimit } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: 'Permintaan tidak valid.' }, { status: 403 })
  if (!isKamusConfigured()) return Response.json({ error: 'Akses kamus data belum dikonfigurasi di server.' }, { status: 503 })
  const limit = await rateLimit(`kamus-data-pin:${clientKey(request)}`, 5, 15 * 60 * 1000)
  if (!limit.ok) return Response.json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } })
  let pin = ''
  try {
    const text = await request.text()
    if (text.length > 2000) return Response.json({ error: 'Permintaan tidak valid.' }, { status: 413 })
    const body = JSON.parse(text)
    pin = typeof body.pin === 'string' ? body.pin : ''
  } catch { /* JSON tidak valid */ }
  if (!/^\d{6,12}$/.test(pin) || !await verifyKamusPin(pin)) return Response.json({ error: 'PIN tidak benar.' }, { status: 401 })
  return Response.json({ authenticated: true }, { headers: { 'Set-Cookie': kamusCookie(await createKamusToken(), KAMUS_SESSION_SECONDS), 'Cache-Control': 'no-store' } })
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: 'Permintaan tidak valid.' }, { status: 403 })
  return Response.json({ authenticated: false }, { headers: { 'Set-Cookie': kamusCookie('', 0), 'Cache-Control': 'no-store' } })
}
