'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Copy, SignOut, X } from '@phosphor-icons/react'
import { Header } from '../components/header'
import { BottomNav } from '../components/bottom-nav'
import { useFintrack } from '../components/fintrack-provider'
import { fintrackRequest } from '@/lib/fintrackRequest'
import { PwaInstall } from '../components/pwa-install-card'

const palettes = [['forest', 'Rimba', '#062f2a'], ['ocean', 'Laut', '#0a3766'], ['earth', 'Tanah', '#5a2c18']] as const

export default function FintrackSettingsPage() {
  const router = useRouter()
  const { data, user, accounts, palette, setPalette, theme, setTheme, loading, beginTask, endTask, isBusy, updateData, refreshData, clearCache, ask, notify } = useFintrack()
  const [pin, setPin] = useState('')
  const [selectedWallet, setSelectedWallet] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [invite, setInvite] = useState<{ code: string; account: string; expires_at: string } | null>(null)
  const [cutoffDay, setCutoffDay] = useState('')

  /** Runs one write, reporting success or failure in the toast. */
  async function run(key: string, label: string, url: string, init: RequestInit, success: string, done?: (body: Record<string, unknown>) => unknown) {
    beginTask(key, label)
    try {
      const response = await fintrackRequest(url, { ...init, headers: { 'Content-Type': 'application/json', ...init.headers } })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || `${label} gagal`)
      await done?.(body)
      if (success) notify('success', success)
    } catch (error) {
      notify('error', error instanceof Error ? error.message : `${label} gagal`)
    } finally { endTask(key) }
  }

  /** Asks for confirmation (with PIN when set). Returns request headers, or null when cancelled. */
  async function confirmed(title: string, confirm: string, danger = false) {
    const value = await ask({ title, confirm, danger, pin: data?.has_pin })
    if (value === null) return null
    return (value ? { 'x-fintrack-pin': value } : {}) as Record<string, string>
  }

  async function logout() {
    if (isBusy('logout')) return
    await run('logout', 'Keluar', '/api/fintrack/auth/logout', { method: 'POST' }, '', () => {
      clearCache()
      router.replace('/fintrack/login')
      router.refresh()
    })
  }

  async function copyInvite() {
    if (!invite) return
    try { await navigator.clipboard.writeText(invite.code); notify('success', 'Kode tersalin.') }
    catch { notify('error', 'Tidak bisa menyalin otomatis. Salin manual.') }
  }

  async function saveCutoff(value: string) {
    setCutoffDay(value)
    await run('cutoff-save', 'Menyimpan tanggal', '/api/fintrack/preferences', { method: 'PATCH', body: JSON.stringify({ month_cutoff_day: Number(value) }) }, 'Awal bulan diperbarui.', () => refreshData())
  }

  async function savePin(event: React.FormEvent) {
    event.preventDefault()
    await run('pin-save', 'Menyimpan PIN', '/api/fintrack/security/pin', { method: 'POST', body: JSON.stringify({ pin }) }, 'PIN disimpan.', () => { setPin(''); updateData(current => ({ ...current, has_pin: true })) })
  }

  async function generateInvite() {
    const headers = await confirmed('Buat kode undangan?', 'Buat kode')
    if (!headers) return
    await run('invite-create', 'Membuat kode', '/api/fintrack/collaboration/invites', { method: 'POST', headers, body: JSON.stringify({ account_id: selectedWallet }) }, '', body => setInvite(body as unknown as { code: string; account: string; expires_at: string }))
  }

  async function requestJoin(event: React.FormEvent) {
    event.preventDefault()
    await run('join-request', 'Mengirim permintaan', '/api/fintrack/collaboration/join-requests', { method: 'POST', body: JSON.stringify({ code: joinCode }) }, 'Permintaan dikirim ke pemilik.', () => setJoinCode(''))
  }

  async function review(id: string, decision: 'accepted' | 'rejected') {
    const headers = await confirmed(decision === 'accepted' ? 'Terima permintaan ini?' : 'Tolak permintaan ini?', decision === 'accepted' ? 'Terima' : 'Tolak', decision === 'rejected')
    if (!headers) return
    await run('join-review', 'Memproses permintaan', `/api/fintrack/collaboration/join-requests/${id}`, { method: 'PATCH', headers, body: JSON.stringify({ decision }) }, decision === 'accepted' ? 'Akses diberikan.' : 'Permintaan ditolak.', async () => {
      updateData(current => ({ ...current, collaboration: { ...current.collaboration, pending_requests: current.collaboration.pending_requests.filter(request => request.id !== id) } }))
      if (decision === 'accepted') await refreshData()
    })
  }

  async function revoke(accountId: string, userId: string, name: string) {
    const headers = await confirmed(`Cabut akses ${name}?`, 'Cabut', true)
    if (!headers) return
    await run('access-revoke', 'Mencabut akses', `/api/fintrack/collaboration/members/${accountId}/${userId}`, { method: 'DELETE', headers }, 'Akses dicabut.', () => updateData(current => ({ ...current, collaboration: { ...current.collaboration, collaborators: current.collaboration.collaborators.filter(item => item.account_id !== accountId || item.user_id !== userId) } })))
  }

  if (loading) return <div className="ft-skeleton" role="status"><span className="ft-sr-only">Memuat pengaturan</span><div className="ft-skeleton-line" style={{ height: 110 }} /><div className="ft-skeleton-line" style={{ height: 240 }} /></div>
  if (!user || !data) return null
  const collaboration = data.collaboration

  return <main className="ft-container">
    <Header user={user} title="Pengaturan" sub={`${user.name}, ${user.email}`} back />

    <section className="ft-section">
      <div className="ft-card ft-card-pad">
        <div className="ft-switch-row">
          <div><h3>Mode gelap</h3><p className="ft-muted">{theme === 'dark' ? 'Aktif' : 'Nonaktif'}</p></div>
          <button type="button" role="switch" className="ft-switch" aria-checked={theme === 'dark'} aria-label="Mode gelap" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><span /></button>
        </div>
        <h3 style={{ marginTop: 16 }} id="palette-label">Palet sampul</h3>
        <div className="ft-swatches" role="group" aria-labelledby="palette-label">{palettes.map(([value, label, color]) => <button key={value} type="button" aria-pressed={palette === value} onClick={() => setPalette(value)}><i style={{ background: color }} />{label}</button>)}</div>
      </div>
    </section>

    <section className="ft-section">
      <div className="ft-card ft-card-pad ft-stack-gap" data-updating={isBusy('cutoff-save')}>
        <div><h3>Awal bulan</h3><p className="ft-muted">Dipakai untuk ringkasan dan laporan.</p></div>
        <div className="ft-field"><label htmlFor="month-cutoff">Mulai tanggal</label><select id="month-cutoff" className="ft-input" value={cutoffDay || String(data.month_cutoff_day)} disabled={isBusy('cutoff-save')} onChange={event => void saveCutoff(event.target.value)}>{Array.from({ length: 28 }, (_, index) => index + 1).map(day => <option key={day} value={day}>{day}</option>)}</select></div>
      </div>
    </section>

    <section className="ft-section">
      <form className="ft-card ft-card-pad ft-form" onSubmit={savePin} data-updating={isBusy('pin-save')}>
        <div><h3>PIN FinTrack</h3><p className="ft-muted">{data.has_pin ? 'PIN aktif untuk masuk dan aksi penting.' : 'Buat PIN untuk masuk tanpa Google.'}</p></div>
        <div className="ft-field"><label htmlFor="security-pin">PIN baru, 6 digit</label><input id="security-pin" className="ft-input" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} pattern="[0-9]{6}" value={pin} onChange={event => setPin(event.target.value.replace(/[^0-9]/g, ''))} required /></div>
        <button className="ft-button" disabled={isBusy('pin-save')}>{data.has_pin ? 'Ganti PIN' : 'Aktifkan PIN'}</button>
      </form>
    </section>

    <section className="ft-section">
      <div className="ft-card ft-card-pad ft-stack-gap">
        <h3>Dompet bersama</h3>
        <div className="ft-field"><label htmlFor="share-wallet">Bagikan</label><select id="share-wallet" className="ft-input" value={selectedWallet} onChange={event => { setSelectedWallet(event.target.value); setInvite(null) }}><option value="">Pilih dompet</option>{accounts.filter(wallet => wallet.access_role === 'owner').map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}</select></div>
        <button type="button" className="ft-button ft-button-primary" disabled={!selectedWallet || isBusy('invite-create')} onClick={() => void generateInvite()}>Buat kode undangan</button>
        {invite && <div className="ft-code"><div><span>{invite.account}</span><strong>{invite.code}</strong></div><button type="button" className="ft-icon-button" aria-label="Salin kode" onClick={() => void copyInvite()}><Copy size={18} aria-hidden="true" /></button></div>}
        <form className="ft-stack-gap" onSubmit={requestJoin}>
          <div className="ft-field"><label htmlFor="join-code">Gabung</label><input id="join-code" className="ft-input" placeholder="Kode undangan" value={joinCode} maxLength={10} onChange={event => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} required /></div>
          <button className="ft-button" disabled={isBusy('join-request')}>Kirim permintaan</button>
        </form>
        {collaboration.pending_requests.length > 0 && <div data-updating={isBusy('join-review')}><h3>Permintaan bergabung</h3>{collaboration.pending_requests.map(request => <div className="ft-request" key={request.id}>
          <div><strong>{request.requester?.name || 'Pengguna'}</strong><span>{request.requester?.email}</span><span>Minta akses ke {request.account?.name}</span></div>
          <div className="ft-request-actions">
            <button type="button" className="ft-icon-button" aria-label={`Tolak ${request.requester?.name || 'pengguna'}`} onClick={() => void review(request.id, 'rejected')}><X size={18} aria-hidden="true" /></button>
            <button type="button" className="ft-icon-button" aria-label={`Terima ${request.requester?.name || 'pengguna'}`} onClick={() => void review(request.id, 'accepted')}><Check size={18} aria-hidden="true" /></button>
          </div>
        </div>)}</div>}
        {collaboration.collaborators.length > 0 && <div data-updating={isBusy('access-revoke')}><h3>Yang punya akses</h3>{collaboration.collaborators.map(item => <div className="ft-request" key={`${item.account_id}:${item.user_id}`}>
          <div><strong>{item.user?.name || 'Pengguna'}</strong><span>{item.user?.email}</span><span>Akses ke {item.account?.name}</span></div>
          <button type="button" className="ft-button ft-button-small ft-button-danger" onClick={() => void revoke(item.account_id, item.user_id, item.user?.name || 'pengguna')}>Cabut</button>
        </div>)}</div>}
      </div>
    </section>

    <section className="ft-section">
      <div className="ft-card ft-card-pad ft-stack-gap">
        <h3>Akun</h3>
        <PwaInstall />
        <button type="button" className="ft-button ft-button-wide ft-button-danger" disabled={isBusy('logout')} onClick={() => void logout()}><SignOut size={18} aria-hidden="true" />{isBusy('logout') ? 'Keluar...' : 'Keluar'}</button>
      </div>
    </section>
    <BottomNav />
  </main>
}
