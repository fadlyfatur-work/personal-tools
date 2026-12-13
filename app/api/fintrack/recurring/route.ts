import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { requireFintrackIdentity } from '@/lib/fintrackUser'
import { checkRecurringWallets, isMissingSchema, missingMigration, recurringRow, recurringSchema } from '@/lib/fintrackRecurringServer'

export const dynamic = 'force-dynamic'

export async function GET() {
  const auth = await requireFintrackIdentity()
  if (!auth.identity) return auth.response
  const { data, error } = await supabaseAdmin.from('fintrack_recurring').select('*').eq('user_id', auth.identity.id).order('next_due')
  if (isMissingSchema(error)) return NextResponse.json({ available: false, data: [] })
  if (error) return NextResponse.json({ error: 'Jadwal rutin gagal dimuat' }, { status: 500 })
  return NextResponse.json({ available: true, data }, { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function POST(req: NextRequest) {
  const auth = await requireFintrackIdentity()
  if (!auth.identity) return auth.response
  const parsed = recurringSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  const walletError = await checkRecurringWallets(auth.identity.id, parsed.data)
  if (walletError) return NextResponse.json({ error: walletError }, { status: 400 })
  const { data, error } = await supabaseAdmin.from('fintrack_recurring').insert({ ...recurringRow(parsed.data), user_id: auth.identity.id }).select().single()
  if (isMissingSchema(error)) return NextResponse.json({ error: missingMigration }, { status: 503 })
  if (error) return NextResponse.json({ error: 'Jadwal gagal disimpan' }, { status: 500 })
  return NextResponse.json({ data }, { status: 201 })
}
