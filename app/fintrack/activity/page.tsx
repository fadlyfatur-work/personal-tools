'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { CaretLeft, CaretRight, Funnel, MagnifyingGlass } from '@phosphor-icons/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Header } from '../components/header'
import { BottomNav } from '../components/bottom-nav'
import { CoverAmount } from '../components/cover'
import { formatRupiah } from '../components/account-card'
import { useFintrack } from '../components/fintrack-provider'
import { TransactionList } from '../components/transaction-list'
import { ActivityCalendar } from '../components/activity-calendar'
import { ReportView, reportTotals } from '../components/report-view'
import { MonthPicker, monthName } from '../components/month-picker'
import { sortCategoryTree } from '@/lib/fintrackCategories'
import { activityAccount } from '@/lib/fintrackUx'
import { fintrackActivityOptions } from '@/lib/fintrackClient'

export default function ActivityPage() {
  return <Suspense fallback={<p role="status">Memuat aktivitas...</p>}><ActivityFromLink /></Suspense>
}

function ActivityFromLink() {
  const params = useSearchParams()
  return <ActivityContent key={params.toString()} initialMonth={params.get('month') || ''} initialCategory={params.get('parent_id') || '__all__'} initialSubcategory={params.get('category_id') || '__all__'} initialAccount={activityAccount(params.get('account_id'))} />
}

function ActivityContent({ initialMonth, initialCategory, initialSubcategory, initialAccount }: { initialMonth: string; initialCategory: string; initialSubcategory: string; initialAccount: string }) {
  const { data, user, accounts, categories, loading, openComposer } = useFintrack()
  const [view, setView] = useState<'transactions' | 'report'>('transactions')
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all')
  const [month, setMonth] = useState(/^\d{4}-(0[1-9]|1[0-2])$/.test(initialMonth) ? initialMonth : '')
  const [account, setAccount] = useState(initialAccount)
  const [selectedDate, setSelectedDate] = useState('')
  const [subcategory, setSubcategory] = useState(initialSubcategory)
  const [category, setCategory] = useState(initialCategory)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(initialCategory !== '__all__' || initialSubcategory !== '__all__')
  useEffect(() => {
    const timer = window.setTimeout(() => { setSearchTerm(search.trim()); setPage(1) }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const selectedMonth = month || data?.report.month || ''
  const report_ = view === 'report'
  const params = new URLSearchParams({ month: selectedMonth, details: report_ ? '1' : '0', page: String(report_ ? 1 : page), include_transfers: report_ ? '0' : '1' })
  if (account !== '__all__') params.set('account_id', account)
  if (!report_) {
    if (category !== '__all__' && category !== '__none__') params.set('parent_id', category)
    if (subcategory !== '__all__') params.set('category_id', subcategory)
    if (category === '__none__') params.set('category_id', category)
    if (selectedDate) params.set('date', selectedDate)
    if (filter !== 'all') params.set('transaction_type', filter)
    if (searchTerm) params.set('q', searchTerm)
  }
  const reportQuery = useQuery({
    ...fintrackActivityOptions(user?.id, params.toString()),
    enabled: Boolean(user && data),
    staleTime: 5 * 60 * 1000,
    placeholderData: keepPreviousData,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
  })
  if (loading || !data || !user) return <div className="ft-skeleton" role="status"><span className="ft-sr-only">Memuat aktivitas</span><div className="ft-skeleton-line" style={{ height: 190 }} /><div className="ft-skeleton-line" style={{ height: 300 }} /></div>

  const report = reportQuery.data
  const busy = reportQuery.isPending || reportQuery.isPlaceholderData || (!report_ && search.trim() !== searchTerm)
  const categoryOptions = sortCategoryTree(categories.filter(item => account === '__all__' || item.plan_id === accounts.find(wallet => wallet.id === account)?.plan_id))
  const activeFilters = Number(account !== '__all__') + Number(category !== '__all__') + Number(subcategory !== '__all__')
  const emptyLabel = accounts.length === 0 ? 'Belum ada dompet. Tambahkan lewat Kelola.' : searchTerm ? `Tidak ada catatan yang cocok dengan “${searchTerm}”.` : activeFilters || filter !== 'all' || selectedDate ? 'Tidak ada transaksi yang cocok dengan filter.' : 'Belum ada transaksi di periode ini.'
  const totals = report ? reportTotals(report) : null
  const money = (value?: number) => value === undefined ? '...' : formatRupiah(value)

  function selectMonth(value: string) { setMonth(value); setSelectedDate(''); setPage(1) }
  function selectWallet(value: string) { setAccount(value); setCategory('__all__'); setSubcategory('__all__'); setPage(1) }
  const walletSelect = (id: string) => <div className="ft-field">
    <label htmlFor={id}>Dompet</label>
    <select id={id} className="ft-input" value={account} onChange={event => selectWallet(event.target.value)}>
      <option value="__all__">Semua dompet</option>
      {accounts.map(item => <option key={item.id} value={item.id}>{item.name}{item.access_role !== 'owner' ? ' (dibagikan)' : ''}</option>)}
    </select>
  </div>

  const otherKind = kind === 'expense' ? 'income' : 'expense'
  const names = { income: 'Pemasukan', expense: 'Pengeluaran' }
  const difference = totals ? totals.income - totals.expense : 0
  const change = report && totals ? totals[kind] - report.previous[kind] : 0

  return <main className="ft-container">
    <Header user={user} title={report_ ? 'Laporan' : 'Aktivitas'}>
      <MonthPicker value={selectedMonth} latest={data.report.month} onChange={selectMonth} />
      {report_ ? <>
        <CoverAmount label={`${names[kind]} ${monthName(selectedMonth, { month: 'long' })}`} value={totals?.[kind] ?? 0}>
          {report && <p>{change === 0 ? `Sama dengan ${monthName(report.previous.month, { month: 'long' })}` : `${change < 0 ? 'Turun' : 'Naik'} ${formatRupiah(Math.abs(change))} dari ${monthName(report.previous.month, { month: 'long' })}`}</p>}
        </CoverAmount>
        <div className="ft-split">
          <div><span>{names[otherKind]}</span><b>{money(totals?.[otherKind])}</b></div>
          <div><span>Selisih</span><b>{totals ? `${difference > 0 ? '+' : difference < 0 ? '−' : ''}${formatRupiah(Math.abs(difference))}` : '...'}</b></div>
        </div>
      </> : <div className="ft-split">
        <div><span>Pemasukan</span><b>{money(totals?.income)}</b></div>
        <div><span>Pengeluaran</span><b>{money(totals?.expense)}</b></div>
      </div>}
    </Header>

    <section className="ft-section ft-stack-gap">
      <div className="ft-tabs" role="group" aria-label="Tampilan aktivitas">
        <button type="button" aria-pressed={!report_} onClick={() => { setView('transactions'); setPage(1) }}>Transaksi</button>
        <button type="button" aria-pressed={report_} onClick={() => setView('report')}>Laporan</button>
      </div>
      {report_ ? <>
        <div className="ft-tabs" role="group" aria-label="Jenis laporan">
          {(['expense', 'income'] as const).map(value => <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>{names[value]}</button>)}
        </div>
        {walletSelect('report-account')}
      </> : <>
        <div className="ft-search">
          <label className="ft-search-field"><MagnifyingGlass size={18} aria-hidden="true" /><span className="ft-sr-only">Cari transaksi</span><input type="search" placeholder="Cari transaksi" maxLength={100} value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} /></label>
          <button type="button" className="ft-icon-button ft-filter-button" aria-label={`Filter dompet dan kategori${activeFilters ? `, ${activeFilters} aktif` : ''}`} aria-expanded={filtersOpen} aria-controls="activity-filters" onClick={() => setFiltersOpen(!filtersOpen)}><Funnel size={20} aria-hidden="true" />{activeFilters > 0 && <span aria-hidden="true">{activeFilters}</span>}</button>
        </div>
        <div id="activity-filters" className="ft-stack-gap" hidden={!filtersOpen}>
          {walletSelect('transaction-account')}
          <div className="ft-field"><label htmlFor="transaction-category">Kategori</label><select id="transaction-category" className="ft-input" value={category} onChange={event => { setCategory(event.target.value); setSubcategory('__all__'); setPage(1) }}><option value="__all__">Semua kategori</option><option value="__none__">Tanpa kategori</option>{categoryOptions.filter(item => !item.parent_id).map(item => <option key={item.id} value={item.id}>{item.emoji ? `${item.emoji} ` : ''}{item.name}</option>)}</select></div>
          {categoryOptions.some(item => item.parent_id === category) && <div className="ft-field"><label htmlFor="activity-subcategory">Subkategori</label><select id="activity-subcategory" className="ft-input" value={subcategory} onChange={event => { setSubcategory(event.target.value); setPage(1) }}><option value="__all__">Semua subkategori</option><option value={category}>Langsung ke induk</option>{categoryOptions.filter(item => item.parent_id === category).map(item => <option key={item.id} value={item.id}>{item.emoji} {item.name}</option>)}</select></div>}
        </div>
        {report && <ActivityCalendar key={`${report.period_start}-${report.period_end}`} start={report.period_start} end={report.period_end} days={report.calendar_days || []} selected={selectedDate} onSelect={day => { setSelectedDate(day); setPage(1) }} />}
        <div className="ft-tabs" role="group" aria-label="Filter transaksi">{([['all', 'Semua'], ['income', 'Pemasukan'], ['expense', 'Pengeluaran']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => { setFilter(value); setPage(1) }}>{label}</button>)}</div>
      </>}
    </section>

    {reportQuery.error && <div className="ft-section"><div className="ft-inline-message ft-error" role="alert"><p>{reportQuery.error.message}</p><button type="button" className="ft-button" onClick={() => void reportQuery.refetch()}>Coba lagi</button></div></div>}
    <p className="ft-loading-note ft-section" role="status">{busy && !reportQuery.error ? 'Memuat...' : ''}</p>
    {report && <div className={busy ? 'ft-stale' : undefined}>
      {report_ ? <ReportView report={report} categories={categories} kind={kind} onShowTransactions={id => { setView('transactions'); setCategory(id || '__none__'); setSubcategory('__all__'); setFilter(kind); setFiltersOpen(true); setPage(1); window.scrollTo({ top: 0 }) }} /> : <div className="ft-section" style={{ marginTop: 0 }}>
        <TransactionList transactions={report.transactions} accounts={accounts} categories={categories} emptyLabel={emptyLabel} onEdit={openComposer} />
        {report.transaction_total > report.transaction_page_size && <nav className="ft-pagination" aria-label="Halaman transaksi">
          <button type="button" className="ft-icon-button" disabled={busy || report.transaction_page <= 1} onClick={() => setPage(report.transaction_page - 1)} aria-label="Halaman sebelumnya"><CaretLeft size={16} aria-hidden="true" /></button>
          <span>Halaman {report.transaction_page} dari {Math.ceil(report.transaction_total / report.transaction_page_size)}</span>
          <button type="button" className="ft-icon-button" disabled={busy || report.transaction_page >= Math.ceil(report.transaction_total / report.transaction_page_size)} onClick={() => setPage(report.transaction_page + 1)} aria-label="Halaman berikutnya"><CaretRight size={16} aria-hidden="true" /></button>
        </nav>}
      </div>}
    </div>}
    <BottomNav />
  </main>
}
