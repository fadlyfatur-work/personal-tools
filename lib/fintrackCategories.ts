import type { Category, ReportSlice, Transaction } from '@/types/fintrack'

type ReportCategory = Pick<Category, 'id' | 'name' | 'emoji' | 'parent_id'>

export function reportTransactionType(transaction: Pick<Transaction, 'type' | 'debt_payment_expense' | 'is_adjustment'>) {
  // A balance correction moves money in the wallet but is neither income nor spending.
  if (transaction.is_adjustment) return 'transfer'
  return transaction.type === 'transfer' && transaction.debt_payment_expense ? 'expense' : transaction.type
}

export function sortCategoryTree(categories: Category[]) {
  const categoryMap = new Map(categories.map(item => [item.id, item]))
  return [...categories].sort((a, b) => {
    const parentA = categoryMap.get(a.parent_id || '') || a
    const parentB = categoryMap.get(b.parent_id || '') || b
    return parentA.name.localeCompare(parentB.name, 'id') || parentA.id.localeCompare(parentB.id)
      || Number(Boolean(a.parent_id)) - Number(Boolean(b.parent_id)) || a.name.localeCompare(b.name, 'id')
  })
}

export function categoryLabel(category: Category, categories: Category[]) {
  const parent = categories.find(item => item.id === category.parent_id)
  return parent ? `${parent.name} > ${category.name}` : category.name
}

export function categoryBudget(category: Category, categories: Category[]) {
  if (category.parent_id || category.budget_mode !== 'children') return Number(category.budget_amount || 0)
  return categories.filter(item => item.parent_id === category.id && !item.archived_at).reduce((sum, item) => sum + Number(item.budget_amount || 0), 0)
}

export function categorySlices(transactions: Transaction[], categories: ReportCategory[], type: 'income' | 'expense', parentId?: string | null, groupParents = true): ReportSlice[] {
  const categoryMap = new Map(categories.map(item => [item.id, item]))
  const grouped = new Map<string, ReportSlice>()
  for (const transaction of transactions) {
    if (reportTransactionType(transaction) !== type) continue
    const leaf = transaction.category_id ? categoryMap.get(transaction.category_id) : undefined
    if (parentId && leaf?.id !== parentId && leaf?.parent_id !== parentId) continue
    const category = groupParents && !parentId && leaf?.parent_id ? categoryMap.get(leaf.parent_id) || leaf : leaf
    const key = category?.id || '__none__'
    const entry = grouped.get(key) || { category_id: category?.id || null, category_ids: [], name: parentId && category?.id === parentId ? `${category.name} (langsung)` : category?.name || 'Tanpa kategori', emoji: category?.emoji, amount: 0 }
    if (transaction.category_id && !entry.category_ids.includes(transaction.category_id)) entry.category_ids.push(transaction.category_id)
    entry.amount += Number(transaction.amount)
    grouped.set(key, entry)
  }
  return [...grouped.values()].sort((a, b) => b.amount - a.amount)
}

/** First day of the seven-day window that ends on `today`, both inclusive. */
export function weekStartDate(today: string) {
  const date = new Date(`${today}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() - 6)
  return date.toISOString().slice(0, 10)
}

/** Spending in the last seven days. Income, transfers and balance adjustments are left out. */
export function weekExpense(transactions: Transaction[], today: string) {
  const start = weekStartDate(today)
  const spent = transactions.filter(item => item.transaction_date >= start && item.transaction_date <= today && reportTransactionType(item) === 'expense')
  return { start, count: spent.length, expense: spent.reduce((sum, item) => sum + Number(item.amount), 0) }
}
