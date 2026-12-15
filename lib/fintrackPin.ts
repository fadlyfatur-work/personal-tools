import bcrypt from 'bcryptjs'
import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from './supabaseAdmin'

/**
 * Counts one PIN attempt *before* bcrypt runs (5 per 15 minutes per user), so parallel
 * guesses cannot slip past the lock. Returns a ready response when blocked, else null.
 */
export async function takePinAttempt(userId: string) {
  const { data: lockedUntil, error } = await supabaseAdmin.rpc('fintrack_take_pin_attempt', { p_user_id: userId })
  if (error) {
    console.error(error)
    return NextResponse.json({ error: 'Login PIN belum siap. Jalankan migration 202612150002_security_hardening.sql.' }, { status: 503 })
  }
  if (lockedUntil) {
    const retryAfter = Math.max(1, Math.ceil((new Date(lockedUntil).getTime() - Date.now()) / 1000))
    return NextResponse.json({ error: 'Terlalu banyak percobaan PIN. Coba kembali beberapa menit lagi.' }, { status: 429, headers: { 'Retry-After': String(retryAfter) } })
  }
  return null
}

export async function clearPinAttempts(userId: string, extra: Record<string, string> = {}) {
  await supabaseAdmin.from('fintrack_users').update({ pin_failed_attempts: 0, pin_locked_until: null, updated_at: new Date().toISOString(), ...extra }).eq('id', userId)
}

export async function requireSensitivePin(req: NextRequest, userId: string) {
  const { data: user } = await supabaseAdmin.from('fintrack_users').select('pin_hash').eq('id', userId).maybeSingle()
  if (!user?.pin_hash) return null
  const pin = req.headers.get('x-fintrack-pin') || ''
  const wrong = NextResponse.json({ error: 'PIN konfirmasi salah atau belum diisi', pin_required: true }, { status: 403 })
  if (!/^\d{6}$/.test(pin)) return wrong
  const blocked = await takePinAttempt(userId)
  if (blocked) return blocked
  if (!(await bcrypt.compare(pin, user.pin_hash))) return wrong
  await clearPinAttempts(userId)
  return null
}
