'use client'

import { useState, type FormEvent } from 'react'
import type { Account, Transaction } from '@/types/fintrack'
import { fintrackRequest } from '@/lib/fintrackRequest'
import { useFintrack } from './fintrack-provider'
import { TransactionSheet } from './transaction-sheet'
import { SheetHeader } from './sheet-header'
import { formatRupiah } from './account-card'

const format = (value: string) => value.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/** Sheet that matches the wallet balance in the app to the real one. */
export function AdjustBalance({ account, onClose }: { account: Account; onClose: () => void }) {
  const debt = account.classification === 'liability'
  return <TransactionSheet onClose={onClose}>{close => <>
    <SheetHeader title={debt ? 'Sesuaikan sisa utang' : 'Sesuaikan saldo'} onClose={() => close()} />
    <div className="ft-modal-body"><AdjustForm account={account} onDone={() => close(true)} /></div>
  </>}</TransactionSheet>
}

function AdjustForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const { applyTransactionChange, refreshData, beginTask, endTask, notify } = useFintrack()
  const debt = account.classification === 'liability'
  const current = Math.trunc(Number(account.current_balance))
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const next = value === '' || value === '-' ? null : Number(value)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (next === null) return
    setSaving(true)
    setError('')
    beginTask('balance-adjust', 'Menyesuaikan saldo')
    try {
      const response = await fintrackRequest(`/api/fintrack/accounts/${account.id}/adjust`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ balance: next }) })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'Saldo gagal disesuaikan')
      applyTransactionChange(null, body.data as Transaction)
      void refreshData()
      onDone()
      notify('success', 'Saldo disesuaikan.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Saldo gagal disesuaikan')
    } finally {
      setSaving(false)
      endTask('balance-adjust')
    }
  }

  return <form className="ft-form" onSubmit={submit} data-dirty={value !== ''} data-updating={saving}>
    <p>{account.name}. Di aplikasi: <strong>{formatRupiah(current)}</strong></p>
    <div className="ft-field">
      <label htmlFor="real-balance">{debt ? 'Sisa utang sebenarnya' : 'Saldo sebenarnya'}</label>
      <div className="ft-amount"><span aria-hidden="true">Rp</span><input id="real-balance" data-autofocus inputMode="numeric" autoComplete="off" placeholder="0" required value={format(value)} onChange={event => { const raw = event.target.value; setValue((!debt && raw.trim().startsWith('-') ? '-' : '') + raw.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '')) }} /></div>
      {next !== null && next !== current && <p className="ft-hint">Selisih {next > current ? '+' : '−'}{formatRupiah(Math.abs(next - current))}</p>}
    </div>
    <p className="ft-hint">Tidak dihitung sebagai pemasukan atau pengeluaran.</p>
    <div className="ft-form-footer">
      {error && <p className="ft-inline-message ft-error" role="alert">{error}</p>}
      <button className="ft-button ft-button-primary" disabled={saving || next === null || next === current}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
    </div>
  </form>
}
