'use client'

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Camera } from '@phosphor-icons/react'
import type { Account, Category, Transaction, TransactionType } from '@/types/fintrack'
import { fintrackRequest } from '@/lib/fintrackRequest'
import { fintrackGoalsOptions } from '@/lib/fintrackClient'
import { frequentAmounts, frequentNotes, suggestTransactionNotes } from '@/lib/fintrackOrdering'
import { categoryBudget, categoryLabel, sortCategoryTree } from '@/lib/fintrackCategories'
import { jakartaDate } from '@/lib/fintrackPresentation'
import { readReceiptImage } from '@/lib/fintrackReceipt'
import { useFintrack } from './fintrack-provider'
import { formatRupiah } from './account-card'

interface TransactionFormProps {
  initial?: Partial<Transaction>
  accounts: Account[]
  categories: Category[]
  onSaved: (transaction: Transaction) => Promise<void> | void
  editing?: Transaction | null
  onCancelEdit?: () => void
  onDelete?: () => Promise<void> | void
}

const typeLabels: Record<TransactionType, string> = { expense: 'Pengeluaran', income: 'Pemasukan', transfer: 'Transfer' }

function onlyDigits(value: string) {
  return value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '')
}

function formatNominal(value: string) {
  return value.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

export function walletOptionLabel(account: Account) {
  return `${account.name}, ${account.classification === 'liability' ? 'sisa utang ' : ''}${formatRupiah(account.current_balance)}`
}

export default function TransactionForm({ accounts, categories, onSaved, editing, initial, onDelete }: TransactionFormProps) {
  const { beginTask, endTask, transactions, manageCategories, data, ask, focusAccountId } = useFintrack()
  const starting = { ...editing, ...initial }
  const manageable = accounts.filter(account => account.can_manage)
  const isAsset = (id?: string | null) => manageable.some(account => account.id === id && account.classification === 'asset')
  // Prefill the wallet picked on the home screen, otherwise the last one used.
  const usualWallet = [focusAccountId, ...transactions.map(item => item.from_account_id)].find(isAsset) || ''
  const startType = starting.type || 'expense'

  const [type, setType] = useState<TransactionType>(startType)
  const [amount, setAmount] = useState(starting.amount ? onlyDigits(String(Math.trunc(Number(starting.amount)))) : '')
  const [from, setFrom] = useState(starting.from_account_id || (editing || startType === 'income' ? '' : usualWallet))
  const [to, setTo] = useState(starting.to_account_id || (editing || startType !== 'income' ? '' : usualWallet))
  const [goalItem, setGoalItem] = useState(starting.goal_item_id || '')
  const [category, setCategory] = useState(starting.category_id || '')
  const [notesDismissed, setNotesDismissed] = useState(false)
  const [note, setNote] = useState(starting.note || '')
  const [date, setDate] = useState(starting.transaction_date || jakartaDate())
  const [countChoice, setCountChoice] = useState<boolean | null>(starting.debt_payment_expense ?? (editing ? false : null))
  const [baseline] = useState(() => JSON.stringify({ type, amount, from, to, category, goalItem, note, date, countChoice }))
  const dirty = Boolean(initial?.amount || initial?.note || initial?.category_id) || baseline !== JSON.stringify({ type, amount, from, to, category, goalItem, note, date, countChoice })
  const [message, setMessage] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [scanning, setScanning] = useState(false)
  const scanInput = useRef<HTMLInputElement>(null)

  const source = accounts.find(account => account.id === from)
  const target = accounts.find(account => account.id === to)
  const paysDebt = type === 'transfer' && target?.classification === 'liability' && source?.classification !== 'liability'
  const isDebtPayment = paysDebt && source?.classification === 'asset'
  // Purchases already recorded against the debt would be counted twice if the repayment counted too.
  const countPayment = countChoice ?? !target?.has_purchases
  const usesCategory = type !== 'transfer' || (paysDebt && countPayment)
  const owed = target?.classification === 'liability' && type !== 'expense'
    ? Number(target.current_balance) + (editing?.to_account_id === target.id ? Number(editing.amount) : 0)
    : null
  const overpaid = owed !== null && Number(amount) > owed

  const noteSuggestions = notesDismissed ? [] : suggestTransactionNotes(transactions, note)
  const shortcuts = { type, categoryId: usesCategory ? category : '', toAccountId: type === 'transfer' ? to : '' }
  const amountShortcuts = frequentAmounts(transactions, shortcuts)
  const noteShortcuts = noteSuggestions.length ? noteSuggestions : frequentNotes(transactions, shortcuts)

  const goalsQuery = useQuery({ ...fintrackGoalsOptions(), enabled: type === 'expense' && Boolean(from) })
  const selectedGoal = goalsQuery.data?.find(goal => goal.account_id === from)

  const selectedPlanId = accounts.find(account => account.id === (type === 'income' ? to : from))?.plan_id
  const filteredCategories = sortCategoryTree(categories.filter(item => item.type === (paysDebt ? 'expense' : type) && (!selectedPlanId || item.plan_id === selectedPlanId)))
  const budgetHint = (() => {
    const leaf = categories.find(item => item.id === category)
    const parent = categories.find(item => item.id === leaf?.parent_id) || leaf
    if (!parent || parent.type !== 'expense' || !data) return ''
    const budget = categoryBudget(parent, categories)
    if (budget <= 0) return ''
    const used = (data.report.category_expense || [])
      .filter(item => item.category_id === parent.id || categories.some(child => child.id === item.category_id && child.parent_id === parent.id))
      .reduce((sum, item) => sum + item.amount, 0)
    return used > budget ? `Lewat budget ${formatRupiah(used - budget)}` : `Sisa budget: ${formatRupiah(budget - used)}`
  })()

  function changeType(next: TransactionType) {
    setType(next)
    setCategory('')
    setGoalItem('')
    setMessage(null)
    if (next === 'income') { setFrom(''); if (!to || target?.classification === 'liability') setTo(usualWallet) }
    else if (!from) { setFrom(usualWallet); if (to === usualWallet) setTo('') }
    if (next === 'expense') setTo('')
  }

  async function scanReceipt(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setScanning(true)
    setMessage(null)
    beginTask('receipt-scan', 'Membaca struk')
    try {
      const image = await readReceiptImage(file)
      const response = await fintrackRequest('/api/fintrack/receipts/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image }) }, 45000)
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'Struk tidak terbaca. Isi manual.')
      const draft = body.data as { amount: number | null; date: string | null; category_id: string | null; note: string | null }
      setType('expense')
      setTo('')
      if (!from) setFrom(usualWallet)
      if (draft.amount) setAmount(String(Math.trunc(draft.amount)))
      if (draft.date) setDate(draft.date)
      if (draft.note) { setNote(draft.note.slice(0, 100)); setNotesDismissed(true) }
      if (draft.category_id) setCategory(draft.category_id)
      setMessage({ kind: 'success', text: 'Draf dari struk. Periksa dulu sebelum simpan.' })
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Struk tidak terbaca. Isi manual.' })
    } finally {
      setScanning(false)
      endTask('receipt-scan')
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (overpaid) return
    setSaving(true)
    setMessage(null)
    beginTask('transaction-write', editing ? 'Memperbarui transaksi' : 'Menyimpan transaksi')
    try {
      const writeTransaction = async (allowNegative: boolean) => {
        const res = await fintrackRequest(editing ? `/api/fintrack/transactions/${editing.id}` : '/api/fintrack/transactions', {
          method: editing ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type, amount: Number(amount), from_account_id: from || null, to_account_id: to || null, category_id: (usesCategory && category) || null, note: note || null, transaction_date: date, allow_negative: allowNegative, ...((isDebtPayment || editing?.debt_payment_expense) ? { debt_payment_expense: isDebtPayment && countPayment } : {}), ...((goalItem || editing?.goal_item_id) ? { goal_item_id: goalItem || null } : {}) }),
        })
        const body = await res.json().catch(() => ({}))
        return { res, body }
      }
      let result = await writeTransaction(false)
      if (result.res.status === 409 && result.body.code === 'NEGATIVE_BALANCE') {
        if (await ask({ title: `Saldo ${source?.name || 'dompet'} akan minus. Lanjutkan?`, confirm: 'Lanjutkan' }) === null) return
        result = await writeTransaction(true)
      }
      if (!result.res.ok) {
        setMessage({ kind: 'error', text: result.body.error || 'Transaksi gagal disimpan' })
        return
      }
      setAmount('')
      setNote('')
      setCategory('')
      await onSaved(result.body.data as Transaction)
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Transaksi gagal disimpan' })
    } finally {
      setSaving(false)
      endTask('transaction-write')
    }
  }

  if (editing?.is_adjustment) {
    return <div className="ft-form">
      <p>Penyesuaian saldo {formatRupiah(editing.amount)} pada {accounts.find(account => account.id === (editing.from_account_id || editing.to_account_id))?.name || 'dompet'}. Tidak dihitung sebagai pemasukan atau pengeluaran.</p>
      {onDelete && <div className="ft-form-footer"><button type="button" className="ft-button ft-button-danger" onClick={() => void onDelete()}>Hapus penyesuaian</button></div>}
    </div>
  }

  const walletOptions = (list: Account[]) => list.map(account => <option key={account.id} value={account.id}>{walletOptionLabel(account)}</option>)
  const canScan = !editing && type === 'expense' && Boolean(data?.receipt_scan)

  return (
    <form className="ft-form" onSubmit={submit} data-updating={saving || scanning} data-dirty={dirty}>
      <div className="ft-tabs" role="group" aria-label="Jenis transaksi">
        {(['expense', 'income', 'transfer'] as TransactionType[]).map(item => (
          <button key={item} type="button" aria-pressed={type === item} onClick={() => changeType(item)}>{typeLabels[item]}</button>
        ))}
      </div>

      {canScan && <div className="ft-scan">
        <input ref={scanInput} type="file" accept="image/*" className="ft-sr-only" tabIndex={-1} aria-hidden="true" onChange={scanReceipt} />
        <button type="button" className="ft-button ft-button-secondary" disabled={scanning} onClick={() => scanInput.current?.click()}><Camera size={20} aria-hidden="true" />{scanning ? 'Membaca struk...' : 'Pindai struk'}</button>
        <p className="ft-hint">Foto dikirim ke Google. Di paket gratis, Google bisa membaca dan memakainya.</p>
      </div>}

      <div className="ft-field">
        <label htmlFor="amount">Nominal</label>
        <div className="ft-amount"><span aria-hidden="true">Rp</span><input id="amount" data-autofocus={!editing || undefined} inputMode="numeric" autoComplete="off" placeholder="0" value={formatNominal(amount)} onChange={event => setAmount(onlyDigits(event.target.value))} aria-invalid={overpaid || undefined} aria-describedby={owed !== null ? 'debt-left' : undefined} required /></div>
      </div>
      {owed !== null && <div className="ft-debt-left">
        <p id="debt-left" className={overpaid ? 'ft-negative' : 'ft-hint'} role={overpaid ? 'alert' : undefined}>{owed <= 0 ? 'Utang ini sudah lunas.' : overpaid ? `Bayaran melebihi sisa utang ${formatRupiah(owed)}.` : `Sisa utang ${formatRupiah(owed)}`}</p>
        {owed > 0 && <button type="button" className="ft-chip" aria-pressed={Number(amount) === Math.trunc(owed)} onClick={() => setAmount(String(Math.trunc(owed)))}>Bayar lunas</button>}
      </div>}
      {isDebtPayment && <div className="ft-field">
        <label className="ft-check"><input type="checkbox" checked={countPayment} onChange={event => setCountChoice(!editing && event.target.checked === !target?.has_purchases ? null : event.target.checked)} />Masukkan ke pengeluaran</label>
        <p className="ft-hint">Matikan jika belanjanya sudah dicatat.</p>
      </div>}
      {amountShortcuts.length > 0 && <div className="ft-field">
        <span className="ft-field-title" id="amount-shortcuts">Sering dipakai</span>
        <div className="ft-picks" role="group" aria-labelledby="amount-shortcuts">{amountShortcuts.map(value => <button key={value} type="button" className="ft-chip" aria-pressed={Number(amount) === value} onClick={() => setAmount(String(value))}>{formatNominal(String(value))}</button>)}</div>
      </div>}

      {usesCategory && <div className="ft-field">
        <div className="ft-field-label-row"><label htmlFor="category">Kategori</label><Link href="/fintrack/manage?tab=categories" onClick={event => { event.preventDefault(); manageCategories({ type, debt_payment_expense: isDebtPayment && countPayment, amount: Number(amount), from_account_id: from || null, to_account_id: to || null, category_id: category || null, goal_item_id: goalItem || null, note, transaction_date: date }, editing || null) }}>Kelola kategori</Link></div>
        <select id="category" className="ft-input" value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">Tanpa kategori</option>
          {filteredCategories.map(item => <option key={item.id} value={item.id}>{item.emoji ? `${item.emoji} ` : ''}{categoryLabel(item, categories)}</option>)}
        </select>
        {budgetHint && <p className="ft-hint">{budgetHint}</p>}
      </div>}

      <div className="ft-field">
        <div className="ft-field-label-row"><label htmlFor="note">Catatan</label><span>{note.length}/100</span></div>
        <input id="note" autoComplete="off" onKeyDown={event => { if (event.key === 'Escape' && noteSuggestions.length) { event.preventDefault(); setNotesDismissed(true) } }} className="ft-input" placeholder="Boleh kosong" maxLength={100} value={note} onChange={event => { setNote(event.target.value); setNotesDismissed(false) }} />
        {noteShortcuts.length > 0 && <div className="ft-picks" role="group" aria-label={noteSuggestions.length ? 'Saran dari catatan sebelumnya' : 'Catatan yang sering dipakai'}>{noteShortcuts.map(value => <button key={value} type="button" className="ft-chip" aria-pressed={note === value} onClick={() => { setNote(note === value ? '' : value); setNotesDismissed(true) }}>{value}</button>)}</div>}
      </div>

      {type !== 'income' && <div className="ft-field">
        <label htmlFor="from">{type === 'expense' ? 'Bayar dari' : 'Dompet asal'}</label>
        <select id="from" className="ft-input" value={from} onChange={event => { setFrom(event.target.value); setCategory(''); setGoalItem(''); if (event.target.value === to) setTo('') }} required>
          <option value="">Pilih dompet</option>
          {walletOptions(manageable)}
        </select>
      </div>}
      {type !== 'expense' && <div className="ft-field">
        <label htmlFor="to">{type === 'income' ? 'Masuk ke' : 'Dompet tujuan'}</label>
        <select id="to" className="ft-input" value={to} onChange={event => { setTo(event.target.value); setCategory(''); setCountChoice(editing ? countChoice : null) }} required>
          <option value="">Pilih dompet</option>
          {walletOptions(manageable.filter(account => account.id !== from && (type !== 'income' || account.classification === 'asset' || account.id === editing?.to_account_id)))}
        </select>
      </div>}
      {type === 'expense' && source?.classification === 'liability' && <p className="ft-hint">Dicatat sebagai utang baru. Pinjam uang tunai? Pakai Transfer dari {source.name}.</p>}
      {type === 'expense' && selectedGoal && <div className="ft-field"><label htmlFor="goal-item">Item tujuan</label><select id="goal-item" className="ft-input" value={goalItem} onChange={event => setGoalItem(event.target.value)}><option value="">Tanpa item</option>{selectedGoal.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>}
      {type === 'expense' && goalItem && goalsQuery.isError && <p role="alert" className="ft-inline-message ft-error">Item tujuan belum dapat dimuat. Tutup lalu buka formulir lagi.</p>}

      <div className="ft-field">
        <label htmlFor="date">Tanggal</label>
        <input id="date" className="ft-input" type="date" value={date} onChange={event => setDate(event.target.value)} required />
      </div>

      <div className="ft-form-footer">
        {message && <p className={`ft-inline-message ft-${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>{message.text}</p>}
        <button className="ft-button ft-button-primary" disabled={saving || scanning || overpaid}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
        {editing && onDelete && <button type="button" className="ft-button ft-button-danger" onClick={() => void onDelete()}>Hapus transaksi</button>}
      </div>
    </form>
  )
}
