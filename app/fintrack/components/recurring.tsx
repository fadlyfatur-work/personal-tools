'use client'

import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { PencilSimple, Plus, SkipForward, Trash } from '@phosphor-icons/react'
import type { Transaction, TransactionType } from '@/types/fintrack'
import { fintrackRecurringOptions } from '@/lib/fintrackClient'
import { fintrackRequest } from '@/lib/fintrackRequest'
import { daysUntil, dueLabel, type Recurring } from '@/lib/fintrackRecurring'
import { jakartaDate } from '@/lib/fintrackPresentation'
import { categoryLabel, sortCategoryTree } from '@/lib/fintrackCategories'
import { useFintrack } from './fintrack-provider'
import { ActionMenu } from './action-menu'
import { TransactionSheet } from './transaction-sheet'
import { SheetHeader } from './sheet-header'
import { walletOptionLabel } from './transaction-form'
import { formatRupiah } from './account-card'

const REMIND_DAYS = 7
const typeIcon: Record<TransactionType, string> = { income: '💼', expense: '🔁', transfer: '↔️' }

function useRecurring() {
  const { user } = useFintrack()
  return useQuery({ ...fintrackRecurringOptions(), enabled: Boolean(user) })
}

function useRecurringActions() {
  const client = useQueryClient()
  const { ask, notify, beginTask, endTask, applyTransactionChange, refreshData, categories, accounts } = useFintrack()
  const [busy, setBusy] = useState('')

  async function run(item: Recurring, action: 'record' | 'skip') {
    if (busy) return
    if (action === 'skip' && await ask({ title: `Lewati ${item.name}?`, message: 'Tidak dicatat. Jatuh tempo pindah ke bulan depan.', confirm: 'Lewati' }) === null) return
    setBusy(item.id)
    beginTask('recurring', action === 'record' ? 'Mencatat' : 'Melewati jadwal')
    const send = async (allowNegative: boolean) => {
      const response = await fintrackRequest(`/api/fintrack/recurring/${item.id}/record`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ due: item.next_due, action, allow_negative: allowNegative }) })
      return { response, body: await response.json().catch(() => ({})) }
    }
    try {
      let result = await send(false)
      if (result.body.code === 'NEGATIVE_BALANCE') {
        const wallet = accounts.find(account => account.id === item.from_account_id)?.name || 'dompet'
        if (await ask({ title: `Saldo ${wallet} akan minus. Lanjutkan?`, confirm: 'Lanjutkan' }) === null) return
        result = await send(true)
      }
      if (!result.response.ok) throw new Error(result.body.error || 'Jadwal gagal diproses')
      if (action === 'record') applyTransactionChange(null, result.body.data as Transaction)
      notify('success', action === 'record' ? `${item.name} dicatat.` : `${item.name} dilewati.`)
      void refreshData()
    } catch (error) {
      notify('error', error instanceof Error ? error.message : 'Jadwal gagal diproses')
    } finally {
      await client.invalidateQueries({ queryKey: ['fintrack', 'recurring'] })
      setBusy('')
      endTask('recurring')
    }
  }

  const emoji = (item: Recurring) => categories.find(category => category.id === item.category_id)?.emoji || typeIcon[item.type]
  return { run, busy, emoji }
}

/** Home screen reminders for schedules due within a week. Renders nothing when there are none. */
export function RecurringReminders() {
  const query = useRecurring()
  const { run, busy, emoji } = useRecurringActions()
  const [editing, setEditing] = useState<Recurring | null>(null)
  const today = jakartaDate()
  const due = (query.data?.data || []).filter(item => daysUntil(item.next_due, today) <= REMIND_DAYS)
  if (query.isError) return <section className="ft-section"><div className="ft-inline-message ft-error" role="alert"><p>{query.error.message}</p><button type="button" className="ft-button ft-button-secondary" onClick={() => void query.refetch()}>Coba lagi</button></div></section>
  if (!due.length) return null
  return <section className="ft-section" aria-labelledby="due-title">
    <h2 id="due-title">Jatuh tempo</h2>
    <ul className="ft-card ft-rows">{due.map(item => <li key={item.id}>
      <span className="ft-emoji" aria-hidden="true">{emoji(item)}</span>
      <div className="ft-row-copy"><strong>{item.name}</strong><span data-over={daysUntil(item.next_due, today) <= 0}>{dueLabel(item.next_due, today)}</span><span>{formatRupiah(item.amount)}</span></div>
      <button type="button" className="ft-button ft-button-primary ft-button-small" disabled={Boolean(busy)} onClick={() => void run(item, 'record')}>Catat<span className="ft-sr-only"> {item.name}</span></button>
      <ActionMenu label={`Aksi jadwal ${item.name}`}>
        <button type="button" role="menuitem" onClick={() => void run(item, 'skip')}><SkipForward size={16} />Lewati bulan ini</button>
        <button type="button" role="menuitem" onClick={() => setEditing(item)}><PencilSimple size={16} />Ubah jadwal</button>
      </ActionMenu>
    </li>)}</ul>
    {editing && <RecurringEditor item={editing} onClose={() => setEditing(null)} />}
  </section>
}

export function RecurringManager() {
  const query = useRecurring()
  const client = useQueryClient()
  const { ask, notify } = useFintrack()
  const { emoji } = useRecurringActions()
  const [editor, setEditor] = useState<{ item: Recurring | null } | null>(null)
  const today = jakartaDate()

  async function remove(item: Recurring) {
    if (await ask({ title: `Hapus jadwal ${item.name}?`, message: 'Transaksi yang sudah dicatat tetap ada.', confirm: 'Hapus', danger: true }) === null) return
    try {
      const response = await fintrackRequest(`/api/fintrack/recurring/${item.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Jadwal gagal dihapus')
      await client.invalidateQueries({ queryKey: ['fintrack', 'recurring'] })
      notify('success', 'Jadwal dihapus.')
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Jadwal gagal dihapus') }
  }

  if (query.isPending) return <p className="ft-hint" role="status">Memuat jadwal...</p>
  if (query.isError) return <div className="ft-inline-message ft-error" role="alert"><p>{query.error.message}</p><button type="button" className="ft-button ft-button-secondary" onClick={() => void query.refetch()}>Coba lagi</button></div>
  if (!query.data.available) return <p className="ft-card ft-empty">Transaksi rutin belum aktif. Jalankan migrasi 202612130001 di Supabase.</p>
  const items = query.data.data
  return <div className="ft-tab-panel">
    <button type="button" className="ft-button ft-button-primary ft-button-wide" onClick={() => setEditor({ item: null })}><Plus size={18} aria-hidden="true" />Tambah jadwal</button>
    {items.length === 0 ? <div className="ft-card ft-empty"><strong>Belum ada jadwal</strong><p>Tambahkan gaji, listrik, atau cicilan. Kami ingatkan di Beranda.</p></div> : <ul className="ft-card ft-rows">{items.map(item => <li key={item.id}>
      <span className="ft-emoji" aria-hidden="true">{emoji(item)}</span>
      <div className="ft-row-copy"><strong>{item.name}</strong><span>{formatRupiah(item.amount)}, tiap tanggal {item.day_of_month}</span><span>{dueLabel(item.next_due, today)}</span></div>
      <ActionMenu label={`Aksi jadwal ${item.name}`}>
        <button type="button" role="menuitem" onClick={() => setEditor({ item })}><PencilSimple size={16} />Ubah jadwal</button>
        <button type="button" role="menuitem" className="danger" onClick={() => void remove(item)}><Trash size={16} />Hapus</button>
      </ActionMenu>
    </li>)}</ul>}
    {editor && <RecurringEditor item={editor.item} onClose={() => setEditor(null)} />}
  </div>
}

export function RecurringEditor({ item, initial, onClose }: { item: Recurring | null; initial?: Partial<Recurring>; onClose: () => void }) {
  return <TransactionSheet onClose={onClose}>{close => <>
    <SheetHeader title={item ? 'Ubah jadwal' : 'Tambah jadwal'} onClose={() => close()} />
    <div className="ft-modal-body"><RecurringForm item={item} initial={initial} onDone={() => close(true)} /></div>
  </>}</TransactionSheet>
}

function RecurringForm({ item, initial, onDone }: { item: Recurring | null; initial?: Partial<Recurring>; onDone: () => void }) {
  const client = useQueryClient()
  const { accounts, categories, notify } = useFintrack()
  const start = { ...initial, ...item }
  const [form, setForm] = useState({
    name: start.name || '',
    type: (start.type || 'expense') as TransactionType,
    amount: start.amount ? String(Math.trunc(Number(start.amount))) : '',
    from: start.from_account_id || '',
    to: start.to_account_id || '',
    category: start.category_id || '',
    countPayment: start.debt_payment_expense ?? false,
    due: start.next_due || jakartaDate(),
  })
  const [baseline] = useState(() => JSON.stringify(form))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const manageable = accounts.filter(account => account.can_manage)
  const classOf = (id: string) => accounts.find(account => account.id === id)?.classification
  const paysDebt = form.type === 'transfer' && classOf(form.to) === 'liability' && classOf(form.from) === 'asset'
  const usesCategory = form.type !== 'transfer' || (paysDebt && form.countPayment)
  const planId = accounts.find(account => account.id === (form.type === 'income' ? form.to : form.from))?.plan_id
  const options = sortCategoryTree(categories.filter(category => category.type === (form.type === 'income' ? 'income' : 'expense') && (!planId || category.plan_id === planId)))
  const set = (patch: Partial<typeof form>) => setForm(current => ({ ...current, ...patch }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const response = await fintrackRequest(item ? `/api/fintrack/recurring/${item.id}` : '/api/fintrack/recurring', {
        method: item ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name, type: form.type, amount: Number(form.amount), from_account_id: form.type === 'income' ? null : form.from || null, to_account_id: form.type === 'expense' ? null : form.to || null, category_id: (usesCategory && form.category) || null, debt_payment_expense: paysDebt && form.countPayment, next_due: form.due }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'Jadwal gagal disimpan')
      await client.invalidateQueries({ queryKey: ['fintrack', 'recurring'] })
      onDone()
      notify('success', 'Jadwal disimpan.')
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Jadwal gagal disimpan') } finally { setSaving(false) }
  }

  return <form className="ft-form" onSubmit={submit} data-dirty={JSON.stringify(form) !== baseline} data-updating={saving}>
    <div className="ft-tabs" role="group" aria-label="Jenis transaksi">{([['expense', 'Pengeluaran'], ['income', 'Pemasukan'], ['transfer', 'Transfer']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={form.type === value} onClick={() => set({ type: value, category: '' })}>{label}</button>)}</div>
    <div className="ft-field"><label htmlFor="recurring-name">Nama</label><input id="recurring-name" className="ft-input" required maxLength={60} placeholder="Misalnya, Listrik" value={form.name} onChange={event => set({ name: event.target.value })} /></div>
    <div className="ft-field"><label htmlFor="recurring-amount">Nominal (Rp)</label><input id="recurring-amount" className="ft-input" inputMode="numeric" required value={form.amount.replace(/\B(?=(\d{3})+(?!\d))/g, '.')} onChange={event => set({ amount: event.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '') })} /></div>
    {form.type !== 'income' && <div className="ft-field"><label htmlFor="recurring-from">{form.type === 'expense' ? 'Bayar dari' : 'Dompet asal'}</label><select id="recurring-from" className="ft-input" required value={form.from} onChange={event => set({ from: event.target.value })}><option value="">Pilih dompet</option>{manageable.map(account => <option key={account.id} value={account.id}>{walletOptionLabel(account)}</option>)}</select></div>}
    {form.type !== 'expense' && <div className="ft-field"><label htmlFor="recurring-to">{form.type === 'income' ? 'Masuk ke' : 'Dompet tujuan'}</label><select id="recurring-to" className="ft-input" required value={form.to} onChange={event => set({ to: event.target.value })}><option value="">Pilih dompet</option>{manageable.filter(account => account.id !== form.from && (form.type !== 'income' || account.classification === 'asset')).map(account => <option key={account.id} value={account.id}>{walletOptionLabel(account)}</option>)}</select></div>}
    {paysDebt && <label className="ft-check"><input type="checkbox" checked={form.countPayment} onChange={event => set({ countPayment: event.target.checked })} />Masukkan ke pengeluaran</label>}
    {usesCategory && <div className="ft-field"><label htmlFor="recurring-category">Kategori</label><select id="recurring-category" className="ft-input" value={form.category} onChange={event => set({ category: event.target.value })}><option value="">Tanpa kategori</option>{options.map(category => <option key={category.id} value={category.id}>{category.emoji ? `${category.emoji} ` : ''}{categoryLabel(category, categories)}</option>)}</select></div>}
    <div className="ft-field"><label htmlFor="recurring-due">Jatuh tempo berikutnya</label><input id="recurring-due" className="ft-input" type="date" required value={form.due} onChange={event => set({ due: event.target.value })} /><p className="ft-hint">Berulang tiap bulan. Anda tetap menekan Catat.</p></div>
    <div className="ft-form-footer">
      {error && <p className="ft-inline-message ft-error" role="alert">{error}</p>}
      <button className="ft-button ft-button-primary" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
    </div>
  </form>
}
