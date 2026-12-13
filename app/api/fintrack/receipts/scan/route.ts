import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { getOwnedPlanId, requireFintrackIdentity } from '@/lib/fintrackUser'
import { parseReceiptDraft, receiptRequestBody } from '@/lib/fintrackReceiptAi'
import { jakartaDate } from '@/lib/fintrackPresentation'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const schema = z.object({ image: z.string().min(100).max(4_000_000).regex(/^[A-Za-z0-9+/=]+$/) })
const SCAN_LIMIT = 10
const SCAN_WINDOW_MS = 10 * 60 * 1000
// Per server instance; enough to stop accidental bursts against the free quota.
const recentScans = new Map<string, number[]>()

export async function POST(req: NextRequest) {
  const auth = await requireFintrackIdentity()
  if (!auth.identity) return auth.response
  const key = process.env.GEMINI_API_KEY
  if (!key) return NextResponse.json({ error: 'Pindai struk belum diaktifkan.' }, { status: 503 })
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Foto terlalu besar atau tidak valid.' }, { status: 400 })

  const userId = auth.identity.id
  const now = Date.now()
  const scans = (recentScans.get(userId) || []).filter(time => now - time < SCAN_WINDOW_MS)
  if (scans.length >= SCAN_LIMIT) return NextResponse.json({ error: 'Terlalu banyak pindaian. Coba lagi beberapa menit.' }, { status: 429 })
  recentScans.set(userId, [...scans, now])

  const planId = await getOwnedPlanId(userId)
  const { data: categories } = planId
    ? await supabaseAdmin.from('fintrack_categories').select('id, name, parent_id').eq('plan_id', planId).eq('type', 'expense').is('archived_at', null)
    : { data: [] }

  const model = process.env.FINTRACK_GEMINI_MODEL || 'gemini-3.1-flash-lite'
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(receiptRequestBody(parsed.data.image, (categories || []).map(item => item.name))),
      signal: AbortSignal.timeout(40000),
      cache: 'no-store',
    })
    if (response.status === 429) return NextResponse.json({ error: 'Kuota gratis habis. Coba lagi nanti atau isi manual.' }, { status: 429 })
    if (!response.ok) throw new Error(`Gemini ${response.status}`)
    const body = await response.json()
    const draft = parseReceiptDraft(body?.candidates?.[0]?.content?.parts?.[0]?.text, categories || [], jakartaDate())
    if (!draft.amount) return NextResponse.json({ error: 'Total di struk tidak terbaca. Isi manual.' }, { status: 422 })
    return NextResponse.json({ data: draft }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('Receipt scan failed', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Struk tidak terbaca. Coba lagi atau isi manual.' }, { status: 502 })
  }
}
