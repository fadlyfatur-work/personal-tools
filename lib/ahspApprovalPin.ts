import { compare } from 'bcryptjs'
import { approvalSourceHash } from '@/lib/ahspApproval'
import { getSupabaseAdmin } from '@/lib/supabaseAdmin'

// Checks the admin PIN inside the request that writes data, so every save asks for it again.
// Returns an error Response when the PIN is missing, wrong, or locked out; null when it is correct.
export async function rejectBadApprovalPin(request: Request, pin: string): Promise<Response | null> {
  const hash = process.env.AHSP_APPROVAL_PIN_HASH
  const secret = process.env.AHSP_APPROVAL_SESSION_SECRET
  if (!hash || !secret || secret.length < 32) return Response.json({ error: 'Akses approval belum dikonfigurasi di server.' }, { status: 503 })
  if (!/^\d{6,12}$/.test(pin)) return Response.json({ error: 'PIN tidak benar.' }, { status: 401 })
  try {
    const db = getSupabaseAdmin(), sourceHash = approvalSourceHash(request)
    const { data: lock, error: lockError } = await db.from('ahsp_approval_pin_limits').select('failures,locked_until').eq('source_hash', sourceHash).maybeSingle()
    if (lockError) throw lockError
    if (lock?.locked_until && new Date(lock.locked_until).getTime() > Date.now()) return Response.json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, { status: 429 })
    if (!await compare(pin, hash)) {
      const { error } = await db.rpc('ahsp_record_approval_pin_failure', { p_source_hash: sourceHash })
      if (error) throw error
      return Response.json({ error: 'PIN tidak benar.' }, { status: 401 })
    }
    const { error: clearError } = await db.from('ahsp_approval_pin_limits').delete().eq('source_hash', sourceHash)
    if (clearError) throw clearError
    return null
  } catch {
    return Response.json({ error: 'Akses approval belum siap. Pastikan migrasi dan konfigurasi tersedia.' }, { status: 503 })
  }
}
