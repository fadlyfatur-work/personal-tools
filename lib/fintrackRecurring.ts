import type { TransactionType } from '@/types/fintrack'

export interface Recurring {
  id: string
  name: string
  type: TransactionType
  amount: number
  from_account_id: string | null
  to_account_id: string | null
  category_id: string | null
  debt_payment_expense: boolean
  day_of_month: number
  next_due: string
}

/** Same day next month; days 29 to 31 fall back to the last day of shorter months. */
export function nextMonthly(due: string, day: number) {
  const date = new Date(`${due}T00:00:00Z`)
  const year = date.getUTCFullYear(), month = date.getUTCMonth() + 1
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return new Date(Date.UTC(year, month, Math.min(day, last))).toISOString().slice(0, 10)
}

export function daysUntil(due: string, today: string) {
  return Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)
}

export function dueLabel(due: string, today: string) {
  const days = daysUntil(due, today)
  if (days < 0) return `Terlambat ${-days} hari`
  if (days === 0) return 'Jatuh tempo hari ini'
  if (days === 1) return 'Jatuh tempo besok'
  return `Jatuh tempo ${new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${due}T00:00:00Z`))}`
}
