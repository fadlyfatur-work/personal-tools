import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { requireFintrackIdentity } from '@/lib/fintrackUser'
import { checkRecurringWallets, recurringRow, recurringSchema } from '@/lib/fintrackRecurringServer'

export const dynamic = 'force-dynamic'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireFintrackIdentity()
  if (!auth.identity) return auth.response
  const parsed = recurringSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  const walletError = await checkRecurringWallets(auth.identity.id, parsed.data)
  if (walletError) return NextResponse.json({ error: walletError }, { status: 400 })
  const { id } = await params
  const { data, error } = await supabaseAdmin.from('fintrack_recurring').update({ ...recurringRow(parsed.data), updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', auth.identity.id).select().single()
  if (error) return NextResponse.json({ error: 'Jadwal gagal disimpan' }, { status: 500 })
  return NextResponse.json({ data })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireFintrackIdentity()
  if (!auth.identity) return auth.response
  const { id } = await params
  const { error } = await supabaseAdmin.from('fintrack_recurring').delete().eq('id', id).eq('user_id', auth.identity.id)
  if (error) return NextResponse.json({ error: 'Jadwal gagal dihapus' }, { status: 500 })
  return NextResponse.json({ success: true })
}
