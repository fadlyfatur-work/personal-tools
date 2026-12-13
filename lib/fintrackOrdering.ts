import type { Category, Transaction } from '@/types/fintrack'

export function compareBudgetUsage(a: { used: number; budget: number }, b: { used: number; budget: number }) {
  return b.used / b.budget - a.used / a.budget || b.used - a.used
}

export function compareCategoryUsage(a: Category, b: Category) {
  return (b.usage_count || 0) - (a.usage_count || 0) || a.name.localeCompare(b.name, 'id')
}

export function searchTransactionNotes(transactions: Transaction[], query: string) {
  const term = query.trim().toLocaleLowerCase('id')
  return term ? transactions.filter(item => (item.note || '').toLocaleLowerCase('id').includes(term)) : transactions
}

export function suggestTransactionNotes(transactions: Transaction[], query: string) {
  const term = query.trim().toLocaleLowerCase('id')
  if (Array.from(term).length < 3) return []
  const suggestions = new Map<string, { note: string; count: number }>()
  for (const transaction of transactions) {
    const note = transaction.note?.trim(), key = note?.toLocaleLowerCase('id')
    if (!note || !key || note.length > 100 || key === term || !key.includes(term)) continue
    const entry = suggestions.get(key)
    suggestions.set(key, { note: entry?.note || note, count: (entry?.count || 0) + 1 })
  }
  return [...suggestions.values()].sort((a, b) => b.count - a.count || a.note.localeCompare(b.note, 'id')).slice(0, 5).map(item => item.note)
}

interface ShortcutContext { type: string; categoryId?: string; toAccountId?: string }

function shortcutHistory(transactions: Transaction[], { type, categoryId, toAccountId }: ShortcutContext) {
  return transactions.filter(item => !item.is_adjustment && item.type === type
    && (!categoryId || item.category_id === categoryId)
    && (!toAccountId || item.to_account_id === toAccountId))
}

/** Amounts used at least twice for this kind of transaction, smallest first. */
export function frequentAmounts(transactions: Transaction[], context: ShortcutContext) {
  const counts = new Map<number, number>()
  for (const item of shortcutHistory(transactions, context)) counts.set(Number(item.amount), (counts.get(Number(item.amount)) || 0) + 1)
  return [...counts].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 3).map(([amount]) => amount).sort((a, b) => a - b)
}

/** Notes used at least twice for this kind of transaction, most used first. */
export function frequentNotes(transactions: Transaction[], context: ShortcutContext) {
  const counts = new Map<string, { note: string; count: number }>()
  for (const item of shortcutHistory(transactions, context)) {
    const note = item.note?.trim(), key = note?.toLocaleLowerCase('id')
    if (!note || !key || note.length > 40) continue
    counts.set(key, { note: counts.get(key)?.note || note, count: (counts.get(key)?.count || 0) + 1 })
  }
  return [...counts.values()].filter(item => item.count > 1).sort((a, b) => b.count - a.count || a.note.localeCompare(b.note, 'id')).slice(0, 3).map(item => item.note)
}
