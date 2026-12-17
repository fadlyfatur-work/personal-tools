import { getSupabaseAdmin } from '@/lib/supabaseAdmin'
import { adminSaveSchema, isSameOrigin } from '@/lib/ahspApproval'
import { rejectBadApprovalPin } from '@/lib/ahspApprovalPin'
import { clientKey, rateLimit } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

const clearMessage = /^(Kelompok|Identitas|Koefisien|Komponen|Analisis perlu|Item berubah)/

// Admin edit + verify in one step. The PIN is checked in this request, so every save asks for it again.
// The edit goes through the same submission record and review function as a public proposal, so it keeps the audit trail.
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: 'Permintaan tidak valid.' }, { status: 403 })
  if (Number(request.headers.get('content-length')) > 200000) return Response.json({ error: 'Permintaan terlalu besar.' }, { status: 413 })
  const limit = await rateLimit(`ahsp-admin-save:${clientKey(request)}`, 20, 10 * 60 * 1000)
  if (!limit.ok) return Response.json({ error: 'Terlalu banyak permintaan. Coba lagi nanti.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } })
  let parsed
  try {
    const text = await request.text()
    if (text.length > 200000) return Response.json({ error: 'Permintaan terlalu besar.' }, { status: 413 })
    parsed = adminSaveSchema.safeParse(JSON.parse(text))
  } catch { return Response.json({ error: 'Data tidak valid.' }, { status: 400 }) }
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? 'Lengkapi data analisis.' }, { status: 400 })

  const pinError = await rejectBadApprovalPin(request, parsed.data.pin)
  if (pinError) return pinError

  try {
    const db = getSupabaseAdmin()
    const { data: item, error: itemError } = await db.from('ahsp_items').select('id,code,name,unit,field,regulation,components,analysis_status,verification_status').eq('id', parsed.data.itemId).is('archived_at', null).maybeSingle()
    if (itemError) throw itemError
    if (!item || item.verification_status !== 'needs_review' || item.field === 'SMKK') return Response.json({ error: 'Item ini tidak dapat diverifikasi.' }, { status: 409 })
    const snapshot = { code: item.code, name: item.name, unit: item.unit, field: item.field, regulation: item.regulation, components: item.components, analysis_status: item.analysis_status }
    const { data: submission, error } = await db.from('ahsp_analysis_submissions').insert({ item_id: item.id, base_snapshot: snapshot, components: parsed.data.components, source_reference: parsed.data.sourceReference }).select('id').single()
    if (error?.code === '23505') return Response.json({ error: 'Ada usulan yang menunggu approval untuk pekerjaan ini. Selesaikan dulu di /ahsp/approval.' }, { status: 409 })
    if (error) throw error
    const { data: result, error: reviewError } = await db.rpc('ahsp_review_analysis_submission', {
      p_submission_id: submission.id, p_action: 'approve', p_review_note: 'Diedit dan diverifikasi admin.', p_confirm_identity: true,
    })
    if (reviewError) {
      await db.from('ahsp_analysis_submissions').update({ status: 'rejected', review_note: 'Gagal diproses saat verifikasi admin.', reviewed_at: new Date().toISOString() }).eq('id', submission.id)
      return Response.json({ error: clearMessage.test(reviewError.message ?? '') ? reviewError.message : 'Perubahan gagal disimpan. Periksa data komponen dan coba lagi.' }, { status: 409 })
    }
    return Response.json({ result }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: 'Perubahan belum dapat disimpan. Pastikan migrasi approval sudah diterapkan.' }, { status: 503 })
  }
}
