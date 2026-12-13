'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, CaretDown, Check, PencilSimple, Plus, Trash } from '@phosphor-icons/react'
import { Header } from '../components/header'
import { BottomNav } from '../components/bottom-nav'
import { ActionMenu } from '../components/action-menu'
import { TransactionSheet } from '../components/transaction-sheet'
import { SheetHeader } from '../components/sheet-header'
import TransactionForm from '../components/transaction-form'
import { formatRupiah } from '../components/account-card'
import { useFintrack } from '../components/fintrack-provider'
import { fintrackRequest } from '@/lib/fintrackRequest'
import { fintrackGoalsOptions } from '@/lib/fintrackClient'
import { goalProgress } from '@/lib/fintrackGoals'
import type { Goal, GoalItem, Transaction } from '@/types/fintrack'

const emptyGoal = { name: '', emoji: '🎯', kind: 'purchase', target_amount: '', target_date: '' }
const digits = (value: string) => value.replace(/[^0-9]/g, '')
const nominal = (value: string) => value.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const statusLabels = { active: 'Aktif', completed: 'Selesai', archived: 'Arsip' } as const
type Panel = { type: 'goal'; goal?: Goal } | { type: 'item'; goal: Goal; item?: GoalItem } | { type: 'transaction'; goal: Goal; title: string; initial: Partial<Transaction> }

export default function GoalsPage() {
  const router = useRouter()
  const { user, loading, accounts, categories, refreshData, applyTransactionChange, ask, notify } = useFintrack()
  const client = useQueryClient()
  const [filter, setFilter] = useState<Goal['status']>('active')
  const [panel, setPanel] = useState<Panel | null>(null)
  const [busy, setBusy] = useState(false)
  const query = useQuery({ ...fintrackGoalsOptions(), enabled: Boolean(user) })

  async function write(url: string, method: string, payload: unknown) {
    const response = await fintrackRequest(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    const body = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(body.error || 'Perubahan gagal disimpan')
    return body.data
  }

  async function action(operation: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    try { await operation(); await client.invalidateQueries({ queryKey: ['fintrack', 'goals'] }) }
    catch (error) { notify('error', error instanceof Error ? error.message : 'Perubahan gagal disimpan') }
    finally { setBusy(false) }
  }

  function transact(goal: Goal, type: 'deposit' | 'withdraw' | 'expense', item?: GoalItem) {
    const title = type === 'deposit' ? 'Tambah dana' : type === 'withdraw' ? 'Tarik dana' : 'Catat belanja'
    setPanel({ type: 'transaction', goal, title, initial: type === 'deposit' ? { type: 'transfer', to_account_id: goal.account_id } : { type: type === 'withdraw' ? 'transfer' : 'expense', from_account_id: goal.account_id, goal_item_id: item?.id } })
  }

  async function archive(goal: Goal) {
    if (await ask({ title: `Arsipkan tujuan ${goal.name}?`, message: 'Dompet dan riwayat transaksi tetap tersimpan.', confirm: 'Arsipkan', danger: true }) === null) return
    await action(() => write(`/api/fintrack/goals/${goal.id}`, 'PATCH', { status: 'archived' }))
  }

  async function removeItem(goal: Goal, item: GoalItem) {
    if (await ask({ title: `Hapus item ${item.name}?`, message: 'Transaksi dan saldo tetap tersimpan.', confirm: 'Hapus', danger: true }) === null) return
    await action(() => write(`/api/fintrack/goals/${goal.id}/items`, 'DELETE', { id: item.id }))
  }

  if (loading) return <div className="ft-skeleton" role="status"><span className="ft-sr-only">Memuat tujuan</span><div className="ft-skeleton-line" style={{ height: 160 }} /><div className="ft-skeleton-line" style={{ height: 240 }} /></div>
  if (!user) return null
  const goals = query.data || []
  const displayed = goals.filter(goal => goal.status === filter)
  const active = goals.filter(goal => goal.status === 'active')
  const collected = active.reduce((sum, goal) => sum + Number(goal.current_balance), 0)
  const remaining = active.reduce((sum, goal) => sum + goalProgress(goal).remaining, 0)

  return <main className="ft-container">
    <Header user={user} title="Tujuan" sub="Tabungan untuk rencana Anda">
      <div className="ft-split">
        <div><span>Terkumpul</span><b>{query.data ? formatRupiah(collected) : '...'}</b></div>
        <div><span>Masih kurang</span><b>{query.data ? formatRupiah(remaining) : '...'}</b></div>
      </div>
    </Header>

    <section className="ft-section ft-stack-gap">
      <button type="button" className="ft-button ft-button-primary ft-button-wide" onClick={() => setPanel({ type: 'goal' })} disabled={query.isError || query.isPending}><Plus size={18} aria-hidden="true" />Buat tujuan</button>
      <div className="ft-tabs" role="group" aria-label="Status tujuan">{(['active', 'completed', 'archived'] as const).map(status => <button type="button" key={status} aria-pressed={filter === status} onClick={() => setFilter(status)}>{statusLabels[status]} ({goals.filter(goal => goal.status === status).length})</button>)}</div>
    </section>

    <section className="ft-section" style={{ marginTop: 0 }}>
      {query.isError ? <div className="ft-inline-message ft-error" role="alert" style={{ marginTop: 16 }}><p>{query.error.message}</p><button type="button" className="ft-button" onClick={() => void query.refetch()}>Coba lagi</button></div>
        : query.isPending ? <p className="ft-muted" role="status" style={{ marginTop: 16 }}>Memuat tujuan...</p>
          : displayed.length === 0 && <div className="ft-card ft-empty" style={{ marginTop: 12 }}><strong>Belum ada tujuan di sini</strong><p>{filter === 'active' ? 'Buat tujuan untuk liburan, barang, atau investasi.' : 'Tujuan selesai atau arsip muncul di sini.'}</p></div>}
      {displayed.map(goal => {
        const progress = goalProgress(goal)
        const estimated = goal.items.reduce((sum, item) => sum + Number(item.estimated_amount), 0)
        const open = goal.status !== 'archived'
        return <details key={goal.id} className="ft-card ft-goal ft-disclosure">
          <summary>
            <span className="ft-emoji" aria-hidden="true">{goal.emoji}</span>
            <span className="ft-row-copy">
              <strong>{goal.name}</strong>
              <span>{goal.kind === 'investment' ? 'Investasi' : 'Tabungan tujuan'}{goal.target_date ? `, ${new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${goal.target_date}T12:00:00`))}` : ''}</span>
              <span className="ft-goal-progress"><b className="ft-left">{formatRupiah(progress.funded)}</b><span className="ft-muted">{progress.percentage}%</span></span>
              <span className="ft-track" role="progressbar" aria-label={`Progres ${goal.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(progress.percentage, 100)}><i style={{ width: `${Math.min(progress.percentage, 100)}%` }} /></span>
              <span>Target {formatRupiah(goal.target_amount)}</span>
            </span>
            <CaretDown className="ft-caret" size={18} aria-hidden="true" />
          </summary>
          <div className="ft-goal-inner">
            <dl className="ft-stats"><div><dt>Saldo</dt><dd>{formatRupiah(goal.current_balance)}</dd></div><div><dt>Terpakai</dt><dd>{formatRupiah(goal.spent)}</dd></div><div><dt>Kurang</dt><dd>{formatRupiah(progress.remaining)}</dd></div></dl>
            <div className="ft-actions-row">
              {open && <><button type="button" className="ft-button ft-button-primary" onClick={() => transact(goal, 'deposit')}>Tambah dana</button><button type="button" className="ft-button" onClick={() => transact(goal, 'expense')}>Catat belanja</button></>}
              {!open && accounts.some(account => account.id === goal.account_id) && <button type="button" className="ft-button" disabled={busy} onClick={() => void action(() => write(`/api/fintrack/goals/${goal.id}`, 'PATCH', { status: 'active' }))}>Pulihkan tujuan</button>}
              <ActionMenu label={`Aksi tujuan ${goal.name}`}>
                {open && <>
                  <button type="button" role="menuitem" onClick={() => transact(goal, 'withdraw')}><ArrowUpRight size={16} />Tarik dana</button>
                  <button type="button" role="menuitem" onClick={() => setPanel({ type: 'goal', goal })}><PencilSimple size={16} />Ubah tujuan</button>
                  <button type="button" role="menuitem" disabled={busy} onClick={() => void action(() => write(`/api/fintrack/goals/${goal.id}`, 'PATCH', { status: goal.status === 'active' ? 'completed' : 'active' }))}><Check size={16} />{goal.status === 'active' ? 'Tandai selesai' : 'Aktifkan lagi'}</button>
                </>}
                <button type="button" role="menuitem" onClick={() => router.push(`/fintrack/activity?account_id=${goal.account_id}`)}><ArrowUpRight size={16} />Lihat aktivitas</button>
                {open && <button type="button" role="menuitem" className="danger" disabled={busy} onClick={() => void archive(goal)}><Trash size={16} />Arsipkan</button>}
              </ActionMenu>
            </div>
            <div className="ft-head" style={{ marginTop: 10 }}><h3>Rincian ({goal.items.length})</h3>{open && <button type="button" className="ft-link" onClick={() => setPanel({ type: 'item', goal })}><Plus size={16} aria-hidden="true" />Tambah item</button>}</div>
            {goal.items.length === 0 && <p className="ft-muted">Belum ada rincian.</p>}
            <ul>{goal.items.map(item => <li key={item.id} className="ft-sub">
              <span>{item.name}<small>Perkiraan {formatRupiah(item.estimated_amount)}</small></span>
              <span className="ft-actions-row"><span className="ft-row-amount"><span>Terpakai</span><strong className={Number(item.spent) > Number(item.estimated_amount) ? 'ft-negative' : undefined}>{formatRupiah(item.spent)}</strong></span>
                {open && <ActionMenu label={`Aksi item ${item.name}`}><button type="button" role="menuitem" onClick={() => transact(goal, 'expense', item)}><Plus size={16} />Catat belanja</button><button type="button" role="menuitem" onClick={() => setPanel({ type: 'item', goal, item })}><PencilSimple size={16} />Ubah item</button><button type="button" role="menuitem" className="danger" disabled={busy} onClick={() => void removeItem(goal, item)}><Trash size={16} />Hapus item</button></ActionMenu>}
              </span>
            </li>)}</ul>
            {estimated > Number(goal.target_amount) && <p className="ft-muted" style={{ marginTop: 8 }}>Total perkiraan {formatRupiah(estimated)}, melebihi target.</p>}
          </div>
        </details>
      })}
      <p className="ft-muted" style={{ marginTop: 14 }}>Dana tujuan masuk aset.</p>
    </section>

    <BottomNav />
    {panel && <TransactionSheet onClose={() => setPanel(null)}>{close => <>
      <SheetHeader title={panel.type === 'goal' ? panel.goal ? 'Ubah tujuan' : 'Buat tujuan' : panel.type === 'item' ? panel.item ? 'Ubah item' : 'Tambah item' : panel.title} onClose={() => close()} />
      <div className="ft-modal-body">{panel.type === 'transaction' ? <TransactionForm accounts={accounts} categories={categories} initial={panel.initial} onSaved={transaction => { applyTransactionChange(null, transaction); void refreshData(); close(true); notify('success', 'Tersimpan.') }} /> : <GoalEditor panel={panel} save={async payload => {
        await write(panel.type === 'goal' ? panel.goal ? `/api/fintrack/goals/${panel.goal.id}` : '/api/fintrack/goals' : `/api/fintrack/goals/${panel.goal.id}/items`, panel.type === 'goal' ? panel.goal ? 'PATCH' : 'POST' : panel.item ? 'PATCH' : 'POST', payload)
        await refreshData()
        close(true)
      }} />}</div>
    </>}</TransactionSheet>}
  </main>
}

function GoalEditor({ panel, save }: { panel: Exclude<Panel, { type: 'transaction' }>; save: (payload: unknown) => Promise<void> }) {
  const [form, setForm] = useState(panel.type === 'goal' ? panel.goal ? { name: panel.goal.name, emoji: panel.goal.emoji, kind: panel.goal.kind, target_amount: String(panel.goal.target_amount), target_date: panel.goal.target_date || '' } : emptyGoal : { ...emptyGoal, name: panel.item?.name || '', target_amount: panel.item ? String(panel.item.estimated_amount) : '' })
  const [baseline] = useState(() => JSON.stringify(form))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try { await save(panel.type === 'goal' ? { name: form.name, emoji: form.emoji, ...(!panel.goal ? { kind: form.kind } : {}), target_amount: Number(form.target_amount), target_date: form.target_date || null } : { ...(panel.item ? { id: panel.item.id } : {}), name: form.name, estimated_amount: Number(form.target_amount) }) }
    catch (err) { setError(err instanceof Error ? err.message : 'Gagal menyimpan') }
    finally { setSaving(false) }
  }
  return <form className="ft-form" onSubmit={submit} data-dirty={JSON.stringify(form) !== baseline} data-updating={saving}>
    <div className="ft-field"><label htmlFor="goal-name">{panel.type === 'goal' ? 'Nama tujuan' : 'Nama item'}</label><input id="goal-name" className="ft-input" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} required maxLength={60} placeholder={panel.type === 'goal' ? 'Misalnya, liburan Jepang' : 'Misalnya, tiket pesawat'} /></div>
    {panel.type === 'goal' && <><div className="ft-field"><label htmlFor="goal-emoji">Ikon</label><input id="goal-emoji" className="ft-input" value={form.emoji} onChange={event => setForm({ ...form, emoji: event.target.value })} required maxLength={16} /></div>{!panel.goal && <div className="ft-field"><label htmlFor="goal-kind">Jenis tujuan</label><select id="goal-kind" className="ft-input" value={form.kind} onChange={event => setForm({ ...form, kind: event.target.value })}><option value="purchase">Tabungan tujuan</option><option value="investment">Investasi</option></select></div>}</>}
    <div className="ft-field"><label htmlFor="goal-amount">{panel.type === 'goal' ? 'Target dana (Rp)' : 'Perkiraan biaya (Rp)'}</label><input id="goal-amount" className="ft-input" inputMode="numeric" value={nominal(form.target_amount)} onChange={event => setForm({ ...form, target_amount: digits(event.target.value) })} required maxLength={16} /><p className="ft-hint">{panel.type === 'item' ? 'Tidak mengubah target tujuan.' : 'Dompet tujuan mulai dari Rp 0. Isi lewat Tambah dana.'}</p></div>
    {panel.type === 'goal' && <div className="ft-field"><label htmlFor="goal-date">Tenggat (boleh kosong)</label><input id="goal-date" className="ft-input" type="date" value={form.target_date} onChange={event => setForm({ ...form, target_date: event.target.value })} /></div>}
    <div className="ft-form-footer">
      {error && <p role="alert" className="ft-inline-message ft-error">{error}</p>}
      <button className="ft-button ft-button-primary" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
    </div>
  </form>
}
