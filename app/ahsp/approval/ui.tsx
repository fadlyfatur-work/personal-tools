'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { AhspComponent } from '@/lib/ahsp'
import { useAhspAppearance } from '../appearance'
import swiss from '../swiss-red.module.css'
import styles from './ui.module.css'
import { requestAhsp } from '@/lib/ahspRequest'

type Submission = { id: string; item_id: string; components: AhspComponent[]; source_reference: string; submitted_at: string; items: { code: string; name: string; unit: string; field: string; regulation: string } | null }
export default function ApprovalPage() {
  const appearance = useAhspAppearance()
  const [authenticated, setAuthenticated] = useState(false), [pin, setPin] = useState(''), [queue, setQueue] = useState<Submission[]>([])
  const [checked, setChecked] = useState(false), [rowErrors, setRowErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [success, setSuccess] = useState(''), [confirm, setConfirm] = useState<Record<string, boolean>>({}), [notes, setNotes] = useState<Record<string, string>>({})
  const load = useCallback(async () => {
    const { response, body } = await requestAhsp('/api/ahsp/approval/submissions', { cache: 'no-store' }, 'Antrean gagal dimuat.')
    if (!response.ok) throw new Error(body.error || 'Antrean gagal dimuat.')
    setQueue(body.submissions)
  }, [])
  useEffect(() => {
    requestAhsp('/api/ahsp/approval/session', undefined, 'Sesi admin gagal diperiksa.')
      .then(async ({ body }) => { if (body.authenticated) { setAuthenticated(true); await load() } })
      .catch(e => setError(e instanceof Error ? e.message : 'Sesi admin gagal diperiksa.'))
      .finally(() => setChecked(true))
  }, [load])
  useEffect(() => {
    if (!success) return
    const timer = setTimeout(() => setSuccess(''), 6000)
    return () => clearTimeout(timer)
  }, [success])
  async function login(event: React.FormEvent) { event.preventDefault(); setError(''); setBusy('login')
    try { const { response, body } = await requestAhsp('/api/ahsp/approval/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) }, 'PIN gagal diverifikasi.'); if (!response.ok) throw new Error(body.error || 'PIN gagal diverifikasi.'); setAuthenticated(true); setPin(''); await load() }
    catch (e) { setError(e instanceof Error ? e.message : 'PIN gagal diverifikasi.') } finally { setBusy('') }
  }
  async function review(item: Submission, action: 'approve'|'reject') {
    if (action === 'reject' && !window.confirm(`Tolak usulan untuk ${item.items?.code || item.items?.name || 'pekerjaan ini'}? Keputusan ini langsung disimpan.`)) return
    setBusy(item.id); setError(''); setSuccess(''); setRowErrors(v => ({ ...v, [item.id]: '' }))
    try { const { response, body } = await requestAhsp(`/api/ahsp/approval/submissions/${item.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, note: notes[item.id] ?? '', confirmIdentity: confirm[item.id] ?? false }) }, 'Keputusan gagal disimpan.'); if (!response.ok) throw new Error(body.error || 'Keputusan gagal disimpan.'); setSuccess(action === 'approve' ? 'Analisis disetujui dan katalog diperbarui.' : 'Usulan ditolak.'); await load() }
    catch (e) { setRowErrors(v => ({ ...v, [item.id]: e instanceof Error ? e.message : 'Keputusan gagal disimpan.' })) } finally { setBusy('') }
  }
  async function logout() {
    setError('')
    try { const { response, body } = await requestAhsp('/api/ahsp/approval/session', { method: 'DELETE' }, 'Gagal keluar dari sesi admin.'); if (!response.ok) throw new Error(body.error || 'Gagal keluar dari sesi admin.'); setAuthenticated(false); setQueue([]) }
    catch (e) { setError(e instanceof Error ? e.message : 'Gagal keluar dari sesi admin.') }
  }
  return <main className={`${swiss.page} ${styles.page}`} data-theme={appearance.mode} data-palette={appearance.palette}>
    <header><Link href="/ahsp">‹ Kembali ke Katalog AHSP</Link><div><h1>Approval analisis AHSP</h1><p>Periksa identitas pekerjaan, regulasi, sumber, dan rincian sebelum mengesahkan.</p></div>{authenticated && <button onClick={logout}>Keluar</button>}</header>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <div className={styles.toast} role="status">{success && <p className={styles.success}>{success}</p>}</div>
    {!checked ? <p role="status">Memeriksa akses…</p> : !authenticated ? <form className={styles.login} onSubmit={login}><label>PIN admin<input autoComplete="current-password" inputMode="numeric" type="password" pattern="[0-9]{6,12}" minLength={6} maxLength={12} required value={pin} onChange={e => setPin(e.target.value)} /></label><button disabled={busy === 'login'}>{busy === 'login' ? 'Memeriksa…' : 'Buka antrean'}</button><p>PIN tidak disimpan di browser. Sesi berakhir otomatis setelah 20 menit.</p></form> : <section className={styles.queue} aria-label="Usulan menunggu approval"><h2>Menunggu approval <span>{queue.length}</span></h2>{!queue.length ? <p>Belum ada usulan yang menunggu.</p> : queue.map(row => <article key={row.id}>
      <header><h3>{row.items?.code || 'Tanpa kode'} · {row.items?.name}</h3><p>{row.items?.field} / {row.items?.regulation} / Satuan {row.items?.unit}</p></header>
      <p><strong>Sumber:</strong> {row.source_reference}</p><p><strong>Dikirim:</strong> {new Date(row.submitted_at).toLocaleString('id-ID')}</p>
      <div className={styles.components}>{row.components.map((c, i) => <div key={`${c.id}-${i}`}><strong>{c.group}: {c.name}</strong><span>{c.code || 'Tanpa kode'} · {c.unit} · Koefisien: {c.coefficient === null ? '—' : c.coefficient}{c.expression ? ` · Rumus: ${c.expression}` : ''}</span></div>)}</div>
      <label className={styles.confirm}><input type="checkbox" checked={confirm[row.id] ?? false} onChange={e => setConfirm(v => ({ ...v, [row.id]: e.target.checked }))} /> Saya sudah mencocokkan identitas, regulasi yang berlaku, sumber, dan rincian analisis.</label>
      <label>Catatan admin (wajib jika menolak)<textarea maxLength={1000} value={notes[row.id] ?? ''} onChange={e => setNotes(v => ({ ...v, [row.id]: e.target.value }))} /></label>
      <div className={styles.actions}><button disabled={busy === row.id || !confirm[row.id]} onClick={() => review(row, 'approve')}>Setujui dan perbarui katalog</button><button disabled={busy === row.id || (notes[row.id] ?? '').trim().length < 3} onClick={() => review(row, 'reject')}>Tolak usulan</button></div>
      {busy === row.id && <p role="status">Menyimpan keputusan…</p>}
      {rowErrors[row.id] && <p role="alert" className={styles.error}>{rowErrors[row.id]}</p>}
    </article>)}</section>}
  </main>
}
