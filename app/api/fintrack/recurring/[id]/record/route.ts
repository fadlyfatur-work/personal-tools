import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { requireFintrackIdentity } from '@/lib/fintrackUser'
import { nextMonthly } from '@/lib/fintrackRecurring'
import { isMissingSchema, missingMigration } from '@/lib/fintrackRecurringServer'
import { jakartaDate } from '@/lib/fintrackPresentation'

export const dynamic = 'force-dynamic'

const schema = z.object({
  due: z.iso.date(),
  action: z.enum(['record', 'skip']).default('record'),
  allow_negative: z.boolean().default(false),
})
const alreadyHandled = 'Jadwal ini sudah diproses. Muat ulang halaman.'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireFintrackIdentity()
  if (!auth.identity) return auth.response
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Permintaan tidak valid' }, { status: 400 })
  const { id } = await params
  const { due, action, allow_negative } = parsed.data

  if (action === 'skip') {
    const { data: item } = await supabaseAdmin.from('fintrack_recurring').select('day_of_month').eq('id', id).eq('user_id', auth.identity.id).maybeSingle()
    if (!item) return NextResponse.json({ error: 'Jadwal tidak ditemukan' }, { status: 404 })
    // Matching next_due makes a double tap harmless.
    const { data, error } = await supabaseAdmin.from('fintrack_recurring').update({ next_due: nextMonthly(due, item.day_of_month), updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', auth.identity.id).eq('next_due', due).select('id')
    if (error) return NextResponse.json({ error: 'Jadwal gagal dilewati' }, { status: 500 })
    if (!data?.length) return NextResponse.json({ error: alreadyHandled }, { status: 409 })
    return NextResponse.json({ success: true })
  }

  const { data, error } = await supabaseAdmin.rpc('fintrack_record_recurring', { p_actor_id: auth.identity.id, p_id: id, p_due: due, p_date: jakartaDate(), p_allow_negative: allow_negative })
  if (error?.message.includes('FINTRACK_NEGATIVE_BALANCE')) return NextResponse.json({ error: 'Saldo akan minus.', code: 'NEGATIVE_BALANCE' }, { status: 409 })
  if (error?.message.includes('FINTRACK_ALREADY_RECORDED')) return NextResponse.json({ error: alreadyHandled }, { status: 409 })
  if (error?.message.includes('FINTRACK_DEBT_OVERPAY')) return NextResponse.json({ error: 'Bayaran melebihi sisa utang. Ubah nominal jadwal.' }, { status: 400 })
  if (isMissingSchema(error)) return NextResponse.json({ error: missingMigration }, { status: 503 })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ data }, { status: 201 })
}
