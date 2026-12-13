import { z } from 'zod'
import { getAccountAccess } from './fintrackUser'

export const recurringSchema = z.object({
  name: z.string().trim().min(1, 'Isi nama jadwal').max(60),
  type: z.enum(['income', 'expense', 'transfer']),
  amount: z.number().positive('Nominal harus lebih dari 0').finite().max(999999999999),
  from_account_id: z.string().uuid().nullable().default(null),
  to_account_id: z.string().uuid().nullable().default(null),
  category_id: z.string().uuid().nullable().default(null),
  debt_payment_expense: z.boolean().default(false),
  next_due: z.iso.date(),
})

export function isMissingSchema(error: { code?: string } | null) {
  return Boolean(error && ['42P01', 'PGRST202', 'PGRST205', '42883'].includes(error.code || ''))
}

export const missingMigration = 'Fitur ini belum aktif. Jalankan migrasi 202612130001_fintrack_adjust_recurring.sql di Supabase.'

/** Returns an error message when the wallets do not match the transaction type or the user cannot use them. */
export async function checkRecurringWallets(userId: string, value: z.infer<typeof recurringSchema>) {
  const { type, from_account_id: from, to_account_id: to } = value
  if (type === 'income' && (!to || from)) return 'Pilih dompet tujuan uang masuk.'
  if (type === 'expense' && (!from || to)) return 'Pilih dompet untuk membayar.'
  if (type === 'transfer' && (!from || !to || from === to)) return 'Pilih dua dompet yang berbeda.'
  for (const id of [from, to]) {
    if (id && !(await getAccountAccess(userId, id))?.canManage) return 'Tidak punya akses ke dompet.'
  }
  return ''
}

export function recurringRow(value: z.infer<typeof recurringSchema>) {
  return {
    ...value,
    category_id: value.type === 'transfer' && !value.debt_payment_expense ? null : value.category_id,
    debt_payment_expense: value.type === 'transfer' && value.debt_payment_expense,
    day_of_month: Number(value.next_due.slice(-2)),
  }
}
