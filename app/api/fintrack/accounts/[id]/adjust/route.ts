import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { getAccountAccess, requireFintrackIdentity } from '@/lib/fintrackUser'
import { isMissingSchema, missingMigration } from '@/lib/fintrackRecurringServer'
import { jakartaDate } from '@/lib/fintrackPresentation'

export const dynamic = 'force-dynamic'

const schema = z.object({ balance: z.number().finite().min(-999999999999).max(999999999999) })

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireFintrackIdentity()
  if (!auth.identity) return auth.response
  const { id } = await params
  const access = await getAccountAccess(auth.identity.id, id)
  if (!access?.canManage) return NextResponse.json({ error: 'Tidak punya izin mengubah dompet' }, { status: 403 })
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Saldo tidak valid' }, { status: 400 })
  const { data, error } = await supabaseAdmin.rpc('fintrack_adjust_balance', { p_actor_id: auth.identity.id, p_account_id: id, p_new_balance: parsed.data.balance, p_date: jakartaDate() })
  if (isMissingSchema(error)) return NextResponse.json({ error: missingMigration }, { status: 503 })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ data }, { status: 201 })
}
