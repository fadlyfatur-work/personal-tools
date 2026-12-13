import { CaretDown } from '@phosphor-icons/react'
import type { Transaction } from '@/types/fintrack'
import { weekExpense } from '@/lib/fintrackCategories'
import { formatRupiah } from './account-card'

/** Collapsible spending total for the last seven days, shown on the home cover. */
export function WeekSummary({ transactions, today }: { transactions: Transaction[]; today: string }) {
  const week = weekExpense(transactions, today)
  return <details className="ft-week">
    <summary><span>Total pengeluaran 7 hari terakhir</span><CaretDown size={16} aria-hidden="true" /></summary>
    <p><span>{week.count} transaksi</span><b>{formatRupiah(week.expense)}</b></p>
  </details>
}
