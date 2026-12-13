'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Archive, ArrowDown, ArrowUp, CalendarCheck, Eye, EyeSlash, Minus, PencilSimple, Plus, Scales, Tag, Trash, X } from '@phosphor-icons/react'
import { ProviderIcon } from '../components/provider-icon'
import { ActionMenu } from '../components/action-menu'
import { Header } from '../components/header'
import { BottomNav } from '../components/bottom-nav'
import { formatRupiah, walletBalance } from '../components/account-card'
import { useFintrack } from '../components/fintrack-provider'
import { AdjustBalance } from '../components/adjust-balance'
import { RecurringEditor, RecurringManager } from '../components/recurring'
import { walletProviders } from '@/lib/fintrackProviders'
import { categoryBudget, sortCategoryTree } from '@/lib/fintrackCategories'
import { fintrackRequest } from '@/lib/fintrackRequest'
import type { Account, AccountKind, Category } from '@/types/fintrack'

const emojiPresets = ['🛒', '🍽️', '🚗', '🏠', '💡', '💊', '🎓', '🎁', '✈️', '💼', '💰', '📈', '🎮', '🐾', '👨‍👩‍👧‍👦', '📦']
const emptyCategoryForm = { name: '', type: 'expense' as 'income' | 'expense', emoji: '🛒', budget_amount: '', parent_id: '', budget_mode: 'fixed' as 'fixed' | 'children' }
const emptyWalletForm = { name: '', kind: 'bank' as AccountKind, initial_balance: '', provider_code: '' }
const onlyDigits = (value: string) => value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '')
const formatNominal = (value: string) => value.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const tabs = { wallets: 'Dompet', categories: 'Kategori', recurring: 'Rutin' } as const
type Tab = keyof typeof tabs

export default function ManagePage() {
  return <Suspense fallback={<p role="status">Memuat Kelola...</p>}><ManageRoute /></Suspense>
}

function ManageRoute() {
  const params = useSearchParams()
  return <ManageContent key={params.toString()} />
}

function ManageContent() {
  const params = useSearchParams()
  const { categoryDraft, resumeTransaction, openComposer, data, user, accounts, categories, loading, setAccounts, setCategories, updateData, beginTask, endTask, isBusy, refreshData, ask, notify } = useFintrack()
  const requested = params.get('tab') as Tab | null
  const [tab, setTab] = useState<Tab>(requested && requested in tabs ? requested : 'wallets')
  const [walletForm, setWalletForm] = useState(emptyWalletForm)
  const [editingWallet, setEditingWallet] = useState<Account | null>(null)
  const [categoryForm, setCategoryForm] = useState(emptyCategoryForm)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [walletFormOpen, setWalletFormOpen] = useState(false)
  const [categoryFormOpen, setCategoryFormOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [adjusting, setAdjusting] = useState<Account | null>(null)
  const [newDebt, setNewDebt] = useState<Account | null>(null)
  const [reminderFor, setReminderFor] = useState<Account | null>(null)
  const autoSort = Boolean(data?.sort_accounts_by_balance)
  const displayedAccounts = autoSort ? [...accounts].sort((a, b) => Number(b.current_balance) - Number(a.current_balance) || a.name.localeCompare(b.name)) : accounts
  const failed = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback

  function openWalletForm(account?: Account) {
    setEditingWallet(account || null)
    setWalletForm(account ? { name: account.name, kind: account.kind, initial_balance: String(Math.trunc(Number(account.initial_balance))), provider_code: account.provider_code || '' } : emptyWalletForm)
    setFormError('')
    setWalletFormOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function saveWallet(event: React.FormEvent) {
    event.preventDefault(); setFormError(''); beginTask('wallet-create', editingWallet ? 'Memperbarui dompet' : 'Membuat dompet')
    try {
      const response = await fintrackRequest(editingWallet ? `/api/fintrack/accounts/${editingWallet.id}` : '/api/fintrack/accounts', { method: editingWallet ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editingWallet ? { name: walletForm.name, ...((walletForm.provider_code || null) !== (editingWallet.provider_code || null) ? { provider_code: walletForm.provider_code || null } : {}) } : { ...walletForm, provider_code: walletForm.provider_code || null, initial_balance: Number(walletForm.initial_balance || 0) }) })
      const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error || 'Dompet gagal disimpan')
      setAccounts((current) => editingWallet ? current.map(item => item.id === editingWallet.id ? { ...item, ...body.data } : item) : [...current, body.data])
      if (!editingWallet && walletForm.kind === 'debt') setNewDebt(body.data as Account)
      setEditingWallet(null); setWalletForm(emptyWalletForm); setWalletFormOpen(false)
      notify('success', editingWallet ? 'Dompet diperbarui.' : 'Dompet dibuat.')
      void refreshData()
    } catch (error) { setFormError(failed(error, 'Dompet gagal disimpan')) } finally { endTask('wallet-create') }
  }

  async function updateWallet(account: Account, update: { include_in_net_worth: boolean }) {
    beginTask(`wallet-${account.id}`, 'Memperbarui dompet')
    try {
      const response = await fintrackRequest(`/api/fintrack/accounts/${account.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(update) })
      const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error || 'Dompet gagal diperbarui')
      setAccounts((current) => current.map((item) => item.id === account.id ? { ...item, ...body.data, access_role: item.access_role, can_manage: item.can_manage } : item))
      void refreshData()
    } catch (error) { notify('error', failed(error, 'Dompet gagal diperbarui')) } finally { endTask(`wallet-${account.id}`) }
  }

  async function archiveWallet(account: Account) {
    const unpaid = account.classification === 'liability' && Number(account.current_balance) > 0
    if (await ask({ title: `Arsipkan ${account.name}?`, message: unpaid ? `Utang ini belum lunas, sisa ${formatRupiah(account.current_balance)}. Setelah diarsipkan, sisanya tidak dihitung lagi.` : `Saldo ${formatRupiah(account.current_balance)} tidak dihitung lagi.`, confirm: 'Arsipkan', danger: true }) === null) return
    beginTask(`wallet-${account.id}`, 'Mengarsipkan dompet')
    try {
      const response = await fintrackRequest(`/api/fintrack/accounts/${account.id}`, { method: 'DELETE' }); const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error || 'Dompet gagal diarsipkan')
      setAccounts((current) => current.filter((item) => item.id !== account.id))
      void refreshData()
    } catch (error) { notify('error', failed(error, 'Dompet gagal diarsipkan')) } finally { endTask(`wallet-${account.id}`) }
  }

  async function moveWallet(account: Account, direction: -1 | 1) {
    if (autoSort) return
    const owned = accounts.filter((item) => item.access_role === 'owner'), shared = accounts.filter((item) => item.access_role !== 'owner')
    const index = owned.findIndex((item) => item.id === account.id), target = index + direction
    if (index < 0 || target < 0 || target >= owned.length) return
    const reordered = [...owned]
    ;[reordered[index], reordered[target]] = [reordered[target], reordered[index]]
    const optimistic = reordered.map((item, position) => ({ ...item, sort_order: position }))
    setAccounts([...optimistic, ...shared]); beginTask('wallet-reorder', 'Menyimpan urutan dompet')
    try {
      const response = await fintrackRequest('/api/fintrack/accounts/reorder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ordered_ids: optimistic.map((item) => item.id) }) })
      const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error || 'Urutan dompet gagal disimpan')
      setAccounts([...(body.data as Account[]), ...shared])
    } catch (error) { setAccounts(accounts); notify('error', failed(error, 'Urutan dompet gagal disimpan')) } finally { endTask('wallet-reorder') }
  }

  async function toggleWalletSort() {
    const next = !autoSort; beginTask('wallet-sort-mode', 'Menyimpan urutan dompet')
    try {
      const response = await fintrackRequest('/api/fintrack/preferences', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sort_accounts_by_balance: next }) })
      const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error || 'Urutan gagal disimpan')
      updateData((current) => ({ ...current, sort_accounts_by_balance: next }))
    } catch (error) { notify('error', failed(error, 'Urutan gagal disimpan')) } finally { endTask('wallet-sort-mode') }
  }

  function openCategoryForm(category?: Category) {
    setEditingCategory(category || null)
    setCategoryForm(category ? { name: category.name, type: category.type, emoji: category.emoji || '🛒', parent_id: category.parent_id || '', budget_mode: category.budget_mode || 'fixed', budget_amount: category.budget_amount ? String(Math.trunc(Number(category.budget_amount))) : '' } : emptyCategoryForm)
    setFormError('')
    setCategoryFormOpen(true)
    window.setTimeout(() => document.getElementById('category-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
  }

  async function saveCategory(event: React.FormEvent) {
    event.preventDefault(); setFormError(''); beginTask('category-write', editingCategory ? 'Memperbarui kategori' : 'Membuat kategori')
    const payload = { name: categoryForm.name, type: categoryForm.type, emoji: categoryForm.emoji || null, parent_id: categoryForm.parent_id || null, budget_mode: categoryForm.parent_id ? 'fixed' : categoryForm.budget_mode, budget_amount: categoryForm.type === 'expense' && (categoryForm.parent_id || categoryForm.budget_mode === 'fixed') && categoryForm.budget_amount ? Number(categoryForm.budget_amount) : null }
    try {
      const response = await fintrackRequest(editingCategory ? `/api/fintrack/categories/${editingCategory.id}` : '/api/fintrack/categories', { method: editingCategory ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error || 'Kategori gagal disimpan')
      setCategories((current) => editingCategory ? current.map((item) => item.id === editingCategory.id ? body.data : item) : [...current, body.data].sort((a, b) => a.name.localeCompare(b.name)))
      void refreshData(); setCategoryForm(emptyCategoryForm); setEditingCategory(null); setCategoryFormOpen(false)
      notify('success', editingCategory ? 'Kategori diperbarui.' : 'Kategori dibuat.')
    } catch (error) { setFormError(failed(error, 'Kategori gagal disimpan')) } finally { endTask('category-write') }
  }

  async function archiveCategory(category: Category) {
    if (await ask({ title: `Arsipkan kategori ${category.name}?`, message: 'Transaksi lama tetap tersimpan.', confirm: 'Arsipkan', danger: true }) === null) return
    beginTask(`category-${category.id}`, 'Mengarsipkan kategori')
    try {
      const response = await fintrackRequest(`/api/fintrack/categories/${category.id}`, { method: 'DELETE' }); const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error || 'Kategori gagal diarsipkan')
      setCategories((current) => current.filter((item) => item.id !== category.id))
      void refreshData()
    } catch (error) { notify('error', failed(error, 'Kategori gagal diarsipkan')) } finally { endTask(`category-${category.id}`) }
  }

  if (loading) return <div className="ft-skeleton" role="status"><span className="ft-sr-only">Memuat Kelola</span><div className="ft-skeleton-line" style={{ height: 130 }} /><div className="ft-skeleton-line" style={{ height: 300 }} /></div>
  if (!user) return null
  const personalCategories = sortCategoryTree(categories.filter((category) => category.plan_id === data?.personal_plan_id))
  const parentCategory = personalCategories.find(item => item.id === categoryForm.parent_id)
  const childrenBudget = personalCategories.filter(item => Boolean(categoryForm.parent_id || editingCategory?.id) && item.parent_id === (categoryForm.parent_id || editingCategory?.id) && item.id !== editingCategory?.id).reduce((sum, item) => sum + Number(item.budget_amount || 0), 0)
  const budgetError = categoryForm.type !== 'expense' ? '' : parentCategory?.budget_mode !== 'children' && parentCategory?.budget_amount && childrenBudget + Number(categoryForm.budget_amount || 0) > Number(parentCategory.budget_amount)
    ? `Sisa jatah induk ${formatRupiah(Math.max(0, Number(parentCategory.budget_amount) - childrenBudget))}. Kurangi budget subkategori.`
    : !categoryForm.parent_id && categoryForm.budget_mode === 'fixed' && categoryForm.budget_amount && Number(categoryForm.budget_amount) < childrenBudget ? `Budget induk minimal ${formatRupiah(childrenBudget)}.` : ''
  const owned = accounts.filter((item) => item.access_role === 'owner')
  const debtForm = walletForm.kind === 'debt'

  function walletMeta(account: Account) {
    const amount = account.classification === 'liability'
      ? Number(account.current_balance) > 0 ? `Sisa utang ${formatRupiah(account.current_balance)}` : 'Lunas'
      : walletBalance(account)
    const flag = account.access_role !== 'owner' ? ', dibagikan' : account.include_in_net_worth === false ? ', di luar aset' : ''
    return amount + flag
  }

  return <main className="ft-container">
    <Header user={user} title="Kelola" sub="Dompet, kategori, dan jadwal" />
    <div className="ft-section ft-stack-gap">
      {categoryDraft && <div className="ft-card ft-card-pad ft-stack-gap"><p>Draf disimpan sementara.</p><button type="button" className="ft-button ft-button-primary" onClick={resumeTransaction}>Kembali ke transaksi</button></div>}
      <div className="ft-tabs" role="group" aria-label="Kelola data">{(Object.keys(tabs) as Tab[]).map(value => <button key={value} type="button" aria-pressed={tab === value} onClick={() => { setTab(value); setFormError('') }}>{tabs[value]}</button>)}</div>
    </div>

    {tab === 'recurring' ? <div className="ft-section" style={{ marginTop: 12 }}><RecurringManager /></div> : tab === 'wallets' ? <div className="ft-section ft-stack-gap" style={{ marginTop: 12 }}>
      <button className="ft-button ft-button-primary ft-button-wide" type="button" aria-expanded={walletFormOpen} onClick={() => walletFormOpen ? setWalletFormOpen(false) : openWalletForm()}>{walletFormOpen ? <X size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}{walletFormOpen ? 'Tutup form' : 'Tambah dompet'}</button>
      {walletFormOpen && <form className="ft-card ft-card-pad ft-form" onSubmit={saveWallet} data-updating={isBusy('wallet-create')}>
        <h2>{editingWallet ? 'Ubah dompet' : 'Tambah dompet'}</h2>
        <div className="ft-field"><label htmlFor="wallet-kind">Jenis</label><select id="wallet-kind" disabled={Boolean(editingWallet)} className="ft-input" value={walletForm.kind} onChange={(event) => setWalletForm({ ...walletForm, kind: event.target.value as AccountKind, provider_code: '' })}><option value="bank">Bank</option><option value="cash">Tunai</option><option value="ewallet">E-wallet</option><option value="emergency_fund">Dana darurat</option><option value="investment">Investasi</option><option value="debt">Utang</option><option value="receivable">Piutang</option></select></div>
        <div className="ft-field"><label htmlFor="wallet-name">{debtForm ? 'Utang ke siapa' : 'Nama dompet'}</label><input id="wallet-name" className="ft-input" placeholder={debtForm ? 'Misalnya, Paylater atau Pak Budi' : undefined} value={walletForm.name} onChange={(event) => setWalletForm({ ...walletForm, name: event.target.value })} required /></div>
        {(walletForm.kind === 'bank' || walletForm.kind === 'ewallet') && <div className="ft-field"><label htmlFor="wallet-provider">Bank atau e-wallet</label><select id="wallet-provider" className="ft-input" value={walletForm.provider_code} onChange={event => setWalletForm({ ...walletForm, provider_code: event.target.value })}><option value="">Penyedia lain</option>{walletProviders.filter(provider => provider.kind === walletForm.kind).map(provider => <option key={provider.code} value={provider.code}>{provider.name}</option>)}</select></div>}
        {!editingWallet && <div className="ft-field"><label htmlFor="initial-balance">{debtForm ? 'Jumlah utang (Rp)' : 'Saldo awal (Rp)'}</label><input id="initial-balance" className="ft-input" inputMode="numeric" value={formatNominal(walletForm.initial_balance)} onChange={(event) => setWalletForm({ ...walletForm, initial_balance: onlyDigits(event.target.value) })} /></div>}
        {formError && <p className="ft-inline-message ft-error" role="alert">{formError}</p>}
        <button className="ft-button ft-button-primary" disabled={isBusy('wallet-create')}>Simpan</button>
      </form>}
      {newDebt && <div className="ft-card ft-card-pad ft-stack-gap" role="status">
        <p>{newDebt.name} dicatat. Mau diingatkan tiap bulan untuk bayar?</p>
        <div className="ft-actions-row"><button type="button" className="ft-button ft-button-primary" onClick={() => { setReminderFor(newDebt); setNewDebt(null) }}><CalendarCheck size={18} aria-hidden="true" />Atur pengingat</button><button type="button" className="ft-button" onClick={() => setNewDebt(null)}>Nanti saja</button></div>
      </div>}
      <div className="ft-card ft-card-pad ft-switch-row">
        <div><h3>Urut saldo terbesar</h3><p className="ft-muted">{autoSort ? 'Saldo terbesar di atas.' : 'Saat ini urutan manual.'}</p></div>
        <button type="button" role="switch" className="ft-switch" aria-checked={autoSort} aria-label="Urut saldo terbesar" disabled={isBusy('wallet-sort-mode')} onClick={() => void toggleWalletSort()}><span /></button>
      </div>
      {displayedAccounts.length === 0 ? <div className="ft-card ft-empty"><strong>Belum ada dompet</strong><p>Tambah dompet untuk mulai mencatat.</p></div> : <ul className="ft-card ft-rows">{displayedAccounts.map((account) => {
        const ownedIndex = owned.findIndex((item) => item.id === account.id)
        const debt = account.classification === 'liability'
        return <li key={account.id} data-updating={isBusy(`wallet-${account.id}`) || isBusy('wallet-reorder')}>
          <ProviderIcon account={account} />
          <span className="ft-row-copy"><strong>{account.name}</strong><span>{walletMeta(account)}</span></span>
          <ActionMenu label={`Aksi ${account.name}`}>
            {debt && account.can_manage && <>
              {Number(account.current_balance) > 0 && <button type="button" role="menuitem" onClick={() => openComposer(null, { type: 'transfer', to_account_id: account.id })}><ArrowDown size={16} />Bayar utang</button>}
              <button type="button" role="menuitem" onClick={() => openComposer(null, { type: 'expense', from_account_id: account.id })}><Minus size={16} />Tambah utang</button>
            </>}
            {account.can_manage && !account.is_goal && <button type="button" role="menuitem" onClick={() => setAdjusting(account)}><Scales size={16} />{debt ? 'Sesuaikan sisa utang' : 'Sesuaikan saldo'}</button>}
            {account.access_role === 'owner' && !autoSort && <>
              <button type="button" role="menuitem" disabled={ownedIndex === 0} onClick={() => void moveWallet(account, -1)}><ArrowUp size={16} />Naikkan urutan</button>
              <button type="button" role="menuitem" disabled={ownedIndex === owned.length - 1} onClick={() => void moveWallet(account, 1)}><ArrowDown size={16} />Turunkan urutan</button>
            </>}
            {account.access_role === 'owner' && <button type="button" role="menuitem" onClick={() => void updateWallet(account, { include_in_net_worth: account.include_in_net_worth === false })}>{account.include_in_net_worth === false ? <Eye size={16} /> : <EyeSlash size={16} />}{account.include_in_net_worth === false ? 'Masukkan ke aset' : 'Keluarkan dari aset'}</button>}
            <button type="button" role="menuitem" disabled={!account.can_manage} onClick={() => openWalletForm(account)}><PencilSimple size={16} />Ubah dompet</button>
            {account.access_role === 'owner' && <button type="button" role="menuitem" className="danger" onClick={() => void archiveWallet(account)}><Archive size={16} />Arsipkan</button>}
          </ActionMenu>
        </li>
      })}</ul>}
      <p className="ft-muted">Dompet yang dikecualikan tidak masuk aset, tetapi tetap masuk laporan.</p>
    </div> : <>
      <div className="ft-section ft-stack-gap" style={{ marginTop: 12 }}>
        <button className="ft-button ft-button-primary ft-button-wide" type="button" aria-expanded={categoryFormOpen} onClick={() => categoryFormOpen ? setCategoryFormOpen(false) : openCategoryForm()}>{categoryFormOpen ? <X size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}{categoryFormOpen ? 'Tutup form' : 'Tambah kategori'}</button>
        {categoryFormOpen && <form id="category-form" className="ft-card ft-card-pad ft-form" onSubmit={saveCategory} data-updating={isBusy('category-write')}>
          <h2>{editingCategory ? 'Ubah kategori' : 'Tambah kategori'}</h2>
          <div className="ft-field"><label htmlFor="category-name">Nama kategori</label><input id="category-name" className="ft-input" value={categoryForm.name} onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })} required maxLength={60} /></div>
          <div className="ft-field">
            <span className="ft-field-title" id="emoji-label">Emoji</span>
            <div className="ft-emoji-presets" role="group" aria-labelledby="emoji-label">{emojiPresets.map((emoji) => <button type="button" key={emoji} aria-pressed={categoryForm.emoji === emoji} onClick={() => setCategoryForm({ ...categoryForm, emoji })}>{emoji}</button>)}</div>
            <input className="ft-input" aria-label="Emoji lain" value={categoryForm.emoji} maxLength={16} onChange={(event) => setCategoryForm({ ...categoryForm, emoji: event.target.value })} placeholder="Atau ketik emoji lain" />
          </div>
          <div className="ft-field"><label htmlFor="category-type">Tipe</label><select id="category-type" className="ft-input" value={categoryForm.type} onChange={(event) => setCategoryForm({ ...categoryForm, type: event.target.value as 'income' | 'expense', parent_id: '', budget_amount: event.target.value === 'income' ? '' : categoryForm.budget_amount })}><option value="expense">Pengeluaran</option><option value="income">Pemasukan</option></select></div>
          <div className="ft-field"><label htmlFor="category-parent">Kategori induk</label><select id="category-parent" className="ft-input" value={categoryForm.parent_id} onChange={event => setCategoryForm({ ...categoryForm, parent_id: event.target.value, budget_mode: 'fixed' })} disabled={Boolean(editingCategory && personalCategories.some(item => item.parent_id === editingCategory.id))}><option value="">Kategori utama</option>{personalCategories.filter(item => !item.parent_id && item.type === categoryForm.type && item.id !== editingCategory?.id).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
          {categoryForm.type === 'expense' && !categoryForm.parent_id && <div className="ft-field"><label htmlFor="category-budget-mode">Budget induk</label><select id="category-budget-mode" className="ft-input" value={categoryForm.budget_mode} onChange={event => setCategoryForm({ ...categoryForm, budget_mode: event.target.value as 'fixed' | 'children' })}><option value="fixed">Isi sendiri</option><option value="children">Jumlah subkategori</option></select></div>}
          {categoryForm.type === 'expense' && (categoryForm.parent_id || categoryForm.budget_mode === 'fixed') && <div className="ft-field"><label htmlFor="category-budget">Budget per periode (Rp)</label><input aria-invalid={Boolean(budgetError)} id="category-budget" className="ft-input" inputMode="numeric" value={formatNominal(categoryForm.budget_amount)} onChange={(event) => setCategoryForm({ ...categoryForm, budget_amount: onlyDigits(event.target.value) })} placeholder="Boleh kosong" /></div>}
          {(budgetError || formError) && <p className="ft-inline-message ft-error" role="alert">{budgetError || formError}</p>}
          <button disabled={Boolean(budgetError) || isBusy('category-write')} className="ft-button ft-button-primary">Simpan</button>
        </form>}
      </div>
      {(['expense', 'income'] as const).map((type) => {
        const list = personalCategories.filter((category) => category.type === type)
        return <section className="ft-section" key={type}>
          <h2>{type === 'expense' ? 'Pengeluaran' : 'Pemasukan'}</h2>
          <p className="ft-muted">{type === 'expense' ? 'Budget boleh kosong' : 'Untuk uang masuk'}</p>
          {list.length === 0 ? <div className="ft-card ft-empty" style={{ marginTop: 10 }}><p>Belum ada kategori.</p></div> : <ul className="ft-card ft-rows" style={{ marginTop: 10 }}>{list.map((category) => {
            const budget = categoryBudget(category, personalCategories)
            return <li key={category.id} data-child={Boolean(category.parent_id)} data-updating={isBusy(`category-${category.id}`)}>
              <span className="ft-emoji" aria-hidden="true">{category.emoji || <Tag size={18} weight="fill" />}</span>
              <span className="ft-row-copy"><strong>{category.name}</strong><span>{budget ? `Budget ${formatRupiah(budget)}${category.budget_mode === 'children' ? ', jumlah subkategori' : ''}` : 'Tanpa budget'}</span></span>
              <button type="button" className="ft-round" aria-label={`Ubah kategori ${category.name}`} onClick={() => openCategoryForm(category)}><PencilSimple size={18} aria-hidden="true" /></button>
              <button type="button" className="ft-round" aria-label={`Arsipkan kategori ${category.name}`} onClick={() => void archiveCategory(category)}><Trash size={18} aria-hidden="true" /></button>
            </li>
          })}</ul>}
        </section>
      })}
    </>}

    <BottomNav />
    {adjusting && <AdjustBalance account={accounts.find(account => account.id === adjusting.id) || adjusting} onClose={() => setAdjusting(null)} />}
    {reminderFor && <RecurringEditor item={null} initial={{ name: `Cicilan ${reminderFor.name}`.slice(0, 60), type: 'transfer', to_account_id: reminderFor.id }} onClose={() => setReminderFor(null)} />}
  </main>
}
