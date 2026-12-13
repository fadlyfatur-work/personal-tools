'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowClockwise, CaretRight, PencilSimple } from '@phosphor-icons/react'
import { Header } from './components/header'
import { BottomNav } from './components/bottom-nav'
import { CoverAmount } from './components/cover'
import { AccountCard, formatRupiah } from './components/account-card'
import { useFintrack } from './components/fintrack-provider'
import { CategoryBudget } from './components/category-budget'
import { TransactionList } from './components/transaction-list'
import { BalanceChart } from './components/balance-chart'
import { RecurringReminders } from './components/recurring'
import { AdjustBalance } from './components/adjust-balance'
import { WeekSummary } from './components/week-summary'
import { compareBudgetUsage } from '@/lib/fintrackOrdering'
import { categoryBudget } from '@/lib/fintrackCategories'
import { runningBalances } from '@/lib/fintrackLedger'
import { jakartaDate } from '@/lib/fintrackPresentation'

/** The bootstrap request returns this many of the newest transactions. */
const LOADED_LIMIT = 60
const format = (value: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('id-ID', { ...options, timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`))

function periodLabel(start: string, end: string) {
  const sameMonth = start.slice(0, 7) === end.slice(0, 7)
  return `${format(start, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'long' })} sampai ${format(end, { day: 'numeric', month: 'long' })}`
}

export default function FintrackHome() {
  const { data, user, accounts, categories, transactions, loading, error, beginTask, endTask, isBusy, refreshData, openComposer, focusAccountId, setFocusAccountId } = useFintrack()
  const [panel, setPanel] = useState<'transactions' | 'budgets'>('transactions')
  const [visibleCount, setVisibleCount] = useState(8)
  const [adjusting, setAdjusting] = useState<string | null>(null)

  const homeAccounts = accounts.filter(account => !account.is_goal)
  const displayedAccounts = data?.sort_accounts_by_balance ? [...homeAccounts].sort((a, b) => Number(b.current_balance) - Number(a.current_balance) || a.name.localeCompare(b.name)) : homeAccounts
  const selected = displayedAccounts.find(account => account.id === focusAccountId) || displayedAccounts[0]

  useEffect(() => {
    if (selected && !focusAccountId) setFocusAccountId(selected.id)
  }, [selected, focusAccountId, setFocusAccountId])

  async function refreshLatest() {
    beginTask('transactions-refresh', 'Memuat transaksi terbaru')
    try { await refreshData() } finally { endTask('transactions-refresh') }
  }

  if (loading) return <div className="ft-skeleton" role="status"><span className="ft-sr-only">Memuat FinTrack</span><div className="ft-skeleton-line" style={{ width: 142 }} /><div className="ft-skeleton-line" style={{ height: 210 }} /><div className="ft-skeleton-line" style={{ height: 94 }} /></div>
  if (!user || !data) return null

  const debt = selected?.classification === 'liability'
  const walletTransactions = selected
    ? transactions.filter(item => item.from_account_id === selected.id || item.to_account_id === selected.id)
      .sort((a, b) => `${b.transaction_date}${b.created_at || ''}`.localeCompare(`${a.transaction_date}${a.created_at || ''}`))
    : []
  const today = jakartaDate()
  const oldestLoaded = transactions.reduce((oldest, item) => item.transaction_date < oldest ? item.transaction_date : oldest, today)
  // With a full page of results, older movements may be missing, so the chart starts at the oldest one loaded.
  const chartFrom = transactions.length >= LOADED_LIMIT && oldestLoaded > data.report.period_start ? oldestLoaded : data.report.period_start
  const chartTransactions = walletTransactions.filter(item => item.transaction_date >= chartFrom)
  const balances = selected ? runningBalances(selected, walletTransactions).after : undefined
  const budgetWatchers = categories.filter(category => category.plan_id === data.personal_plan_id && category.type === 'expense' && !category.parent_id && categoryBudget(category, categories) > 0).map(category => {
    const used = data.report.expense.find(slice => slice.category_id === category.id)?.amount || 0
    const budget = categoryBudget(category, categories)
    return { category, used, budget, percentage: Math.round(used / budget * 100) }
  }).filter(item => item.used > 0).sort(compareBudgetUsage)

  return <main className="ft-container">
    <Header user={user}>
      <CoverAmount label="Aset bersih" value={data.summary.net_worth}>
        <p>Aset <b>{formatRupiah(data.summary.assets)}</b> Utang <b>{formatRupiah(data.summary.liabilities)}</b></p>
      </CoverAmount>
      <WeekSummary transactions={transactions} today={today} />
      <div className="ft-split">
        <div><span>Pemasukan</span><b>{formatRupiah(data.summary.income)}</b></div>
        <div><span>Pengeluaran</span><b>{formatRupiah(data.summary.expense)}</b></div>
      </div>
    </Header>

    <div className="ft-shelf" role="group" aria-label="Dompet">
      {displayedAccounts.map(account => <AccountCard key={account.id} account={account} selected={selected?.id === account.id} onClick={() => { setFocusAccountId(account.id); setPanel('transactions'); setVisibleCount(8) }} />)}
      <Link href="/fintrack/manage" className="ft-wallet"><span><PencilSimple size={18} aria-hidden="true" />Kelola</span><b>{displayedAccounts.length ? 'Semua dompet' : 'Tambah dompet'}</b></Link>
    </div>

    {error && <p className="ft-inline-message ft-error" role="alert">{error}</p>}
    <RecurringReminders />

    <section className="ft-section">
      <div className="ft-tabs" role="group" aria-label="Tampilan beranda">
        <button type="button" aria-pressed={panel === 'transactions'} onClick={() => setPanel('transactions')}>Mutasi</button>
        <button type="button" aria-pressed={panel === 'budgets'} onClick={() => setPanel('budgets')}>Sisa budget</button>
      </div>

      {panel === 'transactions' ? (!selected ? <div className="ft-card ft-empty" style={{ marginTop: 16 }}><strong>Belum ada dompet</strong><p>Tambahkan dompet pertama untuk mulai mencatat.</p><Link href="/fintrack/manage" className="ft-button ft-button-primary">Tambah dompet</Link></div> : <div data-updating={isBusy('transactions-refresh')}>
        <div className="ft-head" style={{ marginTop: 20 }}>
          <div><h2>{debt ? 'Sisa utang' : 'Saldo'} {selected.name}</h2><p className="ft-muted">{periodLabel(data.report.period_start, data.report.period_end)}</p></div>
          <button type="button" className="ft-round" aria-label="Muat ulang transaksi" disabled={isBusy('transactions-refresh')} onClick={() => void refreshLatest()}><ArrowClockwise size={20} aria-hidden="true" /></button>
        </div>
        {debt && selected.can_manage && <div className="ft-actions-row" style={{ marginTop: 10 }}>
          {Number(selected.current_balance) > 0
            ? <button type="button" className="ft-button ft-button-primary" onClick={() => openComposer(null, { type: 'transfer', to_account_id: selected.id })}>Bayar utang</button>
            : <p className="ft-positive" style={{ flex: 1, fontWeight: 600 }}>Lunas</p>}
          <button type="button" className="ft-button" onClick={() => openComposer(null, { type: 'expense', from_account_id: selected.id })}>Tambah utang</button>
          <button type="button" className="ft-button" onClick={() => setAdjusting(selected.id)}>Sesuaikan</button>
        </div>}
        <BalanceChart account={selected} newestFirst={chartTransactions} from={chartFrom} to={today} />
        <TransactionList showSubtotal={false} wallet={selected} balances={balances} transactions={walletTransactions.slice(0, visibleCount)} accounts={accounts} categories={categories} onEdit={openComposer} emptyLabel={`Belum ada mutasi di ${selected.name}.`} />
        {visibleCount < walletTransactions.length && <button type="button" className="ft-button ft-button-wide" style={{ marginTop: 12 }} onClick={() => setVisibleCount(count => count + 8)}>Tampilkan lagi</button>}
        <Link href={`/fintrack/activity?account_id=${selected.id}`} className="ft-link">Lihat semua<CaretRight size={16} aria-hidden="true" /></Link>
      </div>) : <>
        <div className="ft-head" style={{ marginTop: 12 }}><span className="ft-muted">{format(`${data.report.month}-01`, { month: 'long', year: 'numeric' })}</span><Link href="/fintrack/manage?tab=categories" className="ft-link">Atur budget</Link></div>
        {budgetWatchers.length > 0
          ? budgetWatchers.map(({ category, used }) => <CategoryBudget month={data.report.month} key={category.id} category={category} used={used} categories={categories} totals={data.report.category_expense || data.report.expense} />)
          : <div className="ft-card ft-empty"><p>Belum ada pengeluaran di kategori berbudget.</p></div>}
      </>}
    </section>

    <BottomNav />
    {adjusting && accounts.some(account => account.id === adjusting) && <AdjustBalance account={accounts.find(account => account.id === adjusting)!} onClose={() => setAdjusting(null)} />}
  </main>
}
