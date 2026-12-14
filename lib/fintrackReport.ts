import { categorySlices, reportTransactionType } from '@/lib/fintrackCategories'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { getOwnedPlanId } from '@/lib/fintrackUser'
import type { FintrackReport, Transaction } from '@/types/fintrack'

export function reportRange(month: string, cutoffDay: number) {
  const endMonth = new Date(`${month}-01T00:00:00Z`)
  const startDate = new Date(endMonth)
  if (cutoffDay === 1) {
    const nextDate = new Date(endMonth); nextDate.setUTCMonth(nextDate.getUTCMonth() + 1)
    return { start: month + '-01', end: new Date(nextDate.getTime() - 86400000).toISOString().slice(0, 10) }
  }
  startDate.setUTCMonth(startDate.getUTCMonth() - 1)
  startDate.setUTCDate(cutoffDay)
  const endDate = new Date(endMonth)
  endDate.setUTCDate(cutoffDay - 1)
  return { start: startDate.toISOString().slice(0, 10), end: endDate.toISOString().slice(0, 10) }
}

export function currentReportMonth(cutoffDay: number, now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).filter((part) => part.type !== 'literal').map((part) => [part.type, Number(part.value)]))
  const date = new Date(Date.UTC(parts.year, parts.month - 1, 1))
  if (cutoffDay > 1 && parts.day >= cutoffDay) date.setUTCMonth(date.getUTCMonth() + 1)
  return date.toISOString().slice(0, 7)
}

export function previousReportMonth(month: string) {
  const date = new Date(`${month}-01T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() - 1)
  return date.toISOString().slice(0, 7)
}

export function moveReportMonth(month: string, delta: number) {
  const date = new Date(`${month}-01T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + delta)
  return date.toISOString().slice(0, 7)
}

export function buildFintrackReport(month: string, cutoffDay: number, transactions: Transaction[], categories: Array<{ id: string; name: string; emoji?: string | null; parent_id?: string | null }>): FintrackReport {
  const previous = previousReportMonth(month)
  const currentRange = reportRange(month, cutoffDay)
  const previousRange = reportRange(previous, cutoffDay)
  const seenIds = new Set<string>()
  const all = transactions.filter((value) => {
    if (seenIds.has(value.id)) return false
    seenIds.add(value.id)
    return true
  })
  const current = all
    .filter((item) => item.transaction_date >= currentRange.start && item.transaction_date <= currentRange.end)
    .sort((a, b) => `${b.transaction_date}${b.created_at || ''}`.localeCompare(`${a.transaction_date}${a.created_at || ''}`))
  const before = all.filter((item) => item.transaction_date >= previousRange.start && item.transaction_date <= previousRange.end)
  const reportFor = (type: 'income' | 'expense') => categorySlices(current, categories, type)
  const dailyMap = new Map<string, { day: string; income: number; expense: number }>()
  for (const transaction of all) {
    if (reportTransactionType(transaction) === 'transfer') continue
    const point = dailyMap.get(transaction.transaction_date) || { day: transaction.transaction_date, income: 0, expense: 0 }
    point[reportTransactionType(transaction) as 'income' | 'expense'] += Number(transaction.amount)
    dailyMap.set(transaction.transaction_date, point)
  }
  const trendEnd = new Date(`${currentRange.end}T00:00:00Z`)
  const dailyStart = new Date(trendEnd); dailyStart.setUTCDate(dailyStart.getUTCDate() - 29)
  const daily = [...dailyMap.values()]
    .filter((point) => point.day >= dailyStart.toISOString().slice(0, 10) && point.day <= currentRange.end && (point.income > 0 || point.expense > 0))
    .sort((a, b) => a.day.localeCompare(b.day))
  const weeklyStart = new Date(`${currentRange.start}T00:00:00Z`)
  const weeklyEnd = new Date(`${currentRange.end}T00:00:00Z`)
  const weekCount = Math.ceil((weeklyEnd.getTime() - weeklyStart.getTime() + 86400000) / (7 * 86400000))
  const weekly = Array.from({ length: weekCount }, (_, index) => {
    const start = new Date(weeklyStart); start.setUTCDate(start.getUTCDate() + index * 7)
    const end = new Date(Math.min(start.getTime() + 6 * 86400000, weeklyEnd.getTime()))
    const startKey = start.toISOString().slice(0, 10), endKey = end.toISOString().slice(0, 10)
    const values = all.filter((item) => reportTransactionType(item) !== 'transfer' && item.transaction_date >= startKey && item.transaction_date <= endKey)
    const startLabel = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: start.getUTCMonth() === end.getUTCMonth() ? undefined : 'short', timeZone: 'UTC' }).format(start)
    const endLabel = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(end)
    return { key: startKey, label: `${startLabel}-${endLabel}`, income: values.filter((item) => reportTransactionType(item) === 'income').reduce((sum, item) => sum + Number(item.amount), 0), expense: values.filter((item) => reportTransactionType(item) === 'expense').reduce((sum, item) => sum + Number(item.amount), 0) }
  })
  const monthly = Array.from({ length: 5 }, (_, index) => {
    const key = moveReportMonth(month, index - 4), range = reportRange(key, cutoffDay)
    const values = all.filter((item) => reportTransactionType(item) !== 'transfer' && item.transaction_date >= range.start && item.transaction_date <= range.end)
    return { key, label: new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(new Date(`${key}-01T00:00:00Z`)), income: values.filter((item) => reportTransactionType(item) === 'income').reduce((sum, item) => sum + Number(item.amount), 0), expense: values.filter((item) => reportTransactionType(item) === 'expense').reduce((sum, item) => sum + Number(item.amount), 0) }
  })
  return {
    month,
    category_expense: categorySlices(current, categories, 'expense', null, false),
    category_income: categorySlices(current, categories, 'income', null, false),
    period_start: currentRange.start,
    period_end: currentRange.end,
    income: reportFor('income'),
    expense: reportFor('expense'),
    transactions: current,
    transaction_total: current.length,
    transaction_page: 1,
    transaction_page_size: current.length,
    previous: {
      month: previous,
      income: before.filter((item) => reportTransactionType(item) === 'income').reduce((sum, item) => sum + Number(item.amount), 0),
      expense: before.filter((item) => reportTransactionType(item) === 'expense').reduce((sum, item) => sum + Number(item.amount), 0),
      income_categories: categorySlices(before, categories, 'income'),
      expense_categories: categorySlices(before, categories, 'expense'),
    },
    daily,
    weekly,
    monthly,
    trend_detail_loaded: true,
  }
}

// PostgREST puts `in` lists in the URL, so a few hundred IDs make the request fail. A response also holds at most 1000 rows.
const ID_BATCH = 200
const ROW_PAGE = 1000

async function walletTransactionIds(accountIds: string[]) {
  const ids = new Set<string>()
  for (let from = 0; accountIds.length; from += ROW_PAGE) {
    const { data, error } = await supabaseAdmin.from('fintrack_transaction_entries').select('transaction_id').in('account_id', accountIds).order('transaction_id').range(from, from + ROW_PAGE - 1)
    if (error) throw error
    for (const entry of data || []) ids.add(entry.transaction_id as string)
    if (!data || data.length < ROW_PAGE) break
  }
  return [...ids]
}

async function postedTransactions(ids: string[], start: string, end: string) {
  const batches = Array.from({ length: Math.ceil(ids.length / ID_BATCH) }, (_, index) => ids.slice(index * ID_BATCH, (index + 1) * ID_BATCH))
  const results = await Promise.all(batches.map(batch => supabaseAdmin.from('fintrack_transactions').select('*').in('id', batch).eq('status', 'posted').gte('transaction_date', start).lte('transaction_date', end)))
  return results.flatMap(({ data, error }) => {
    if (error) throw error
    return (data || []) as Transaction[]
  })
}

export async function getFintrackReport(userId: string, month: string, requestedCutoffDay?: number, accountId?: string | null, parentId?: string | null): Promise<FintrackReport> {
  const planId = await getOwnedPlanId(userId)
  const profile = requestedCutoffDay ? null : await supabaseAdmin.from('fintrack_users').select('month_cutoff_day').eq('id', userId).single()
  const cutoffDay = requestedCutoffDay || Number(profile?.data?.month_cutoff_day || 1)
  const oldestTrendMonth = moveReportMonth(month, -4)
  const currentRange = reportRange(month, cutoffDay)
  const trendRange = reportRange(oldestTrendMonth, cutoffDay)

  const memberships = await supabaseAdmin
    .from('fintrack_account_collaborators')
    .select('account_id, fintrack_accounts!inner(plan_id)')
    .eq('user_id', userId)
    .is('revoked_at', null)
  if (memberships.error) throw memberships.error

  const sharedAccountIds = (memberships.data || []).map((row) => row.account_id)
  const ownedAccounts = planId ? await supabaseAdmin.from('fintrack_accounts').select('id').eq('plan_id', planId).eq('archived', false) : { data: [], error: null }
  if (ownedAccounts.error) throw ownedAccounts.error
  const accessibleAccountIds = [...new Set([...(ownedAccounts.data || []).map((account) => account.id), ...sharedAccountIds])]
  if (accountId && !accessibleAccountIds.includes(accountId)) throw new Error('Tidak punya akses ke dompet')
  const planIds = [...new Set([
    ...(planId ? [planId] : []),
    ...(memberships.data || []).map((row) => (row.fintrack_accounts as unknown as { plan_id: string }).plan_id),
  ])]

  const [ownedTransactions, entryIds, categoriesResult] = await Promise.all([
    planId
      ? supabaseAdmin.from('fintrack_transactions').select('*').eq('plan_id', planId).eq('status', 'posted').gte('transaction_date', trendRange.start).lte('transaction_date', currentRange.end)
      : Promise.resolve({ data: [], error: null }),
    walletTransactionIds(accessibleAccountIds),
    planIds.length
      ? supabaseAdmin.from('fintrack_categories').select('id, name, emoji, parent_id').in('plan_id', planIds)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (ownedTransactions.error || categoriesResult.error) throw ownedTransactions.error || categoriesResult.error

  const loaded = new Set((ownedTransactions.data || []).map((transaction) => transaction.id))
  const sharedTransactions = await postedTransactions(entryIds.filter((id) => !loaded.has(id)), trendRange.start, currentRange.end)

  const all = ([...(ownedTransactions.data || []), ...sharedTransactions] as Transaction[])
    .filter((transaction) => !accountId || transaction.from_account_id === accountId || transaction.to_account_id === accountId)
  const categories = categoriesResult.data || []
  const scoped = parentId ? all.filter(item => item.category_id === parentId || categories.some(category => category.id === item.category_id && category.parent_id === parentId)) : all
  const report = buildFintrackReport(month, cutoffDay, scoped, categories)
  if (parentId) {
    report.income = categorySlices(report.transactions, categories, 'income', parentId)
    report.expense = categorySlices(report.transactions, categories, 'expense', parentId)
    report.transactions = report.transactions.filter(item => item.category_id === parentId || categories.some(category => category.id === item.category_id && category.parent_id === parentId))
  }
  return report
}
