'use client'
import { useMemo, useState } from 'react'
import { EmptyState, ui } from '@/app/office/ui'
import { statusNames, time } from '@/lib/operations/client'
import type { Check, Dashboard, Monitor } from '@/lib/operations/types'
import { groupByService } from './model'
import m$ from './monitoring.module.css'

// Slots arrive newest first; draw oldest to newest so the right edge is "now".
export function StatusStrip({ checks, compact = false }: { checks: Check[]; compact?: boolean }) {
  if (!checks.length) return <span className={ui.muted}>Menunggu pemeriksaan pertama</span>
  const ordered = [...checks].slice(0, 30).reverse()
  return <ol className={`${m$.bars} ${compact ? m$.compact : ''}`} aria-label={`${ordered.length} pemeriksaan terakhir, lama ke baru`}>{ordered.map(c => <li key={c.id} data-state={c.outcome || 'unknown'} title={`${time(c.scheduled_at)}: ${statusNames[c.outcome] || 'Belum ada hasil'}${c.response_ms !== null ? `, ${c.response_ms} ms` : ''}`} />)}</ol>
}

const lastMs = (m: Monitor) => m.history.find(c => c.response_ms !== null)?.response_ms ?? null

export function MonitoringBoard({ data, writable, selectedId, onAdd, onOpen }: { data: Dashboard; writable: boolean; selectedId: string | null; onAdd(): void; onOpen(id: string): void }) {
  const [service, setService] = useState(() => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('service') || '')
  const [environment, setEnvironment] = useState(() => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('environment') || '')
  const envName = useMemo(() => new Map(data.environments.map(e => [e.id, e.name])), [data.environments])
  if (!data.monitors.length) return <EmptyState title="Belum ada layanan yang dipantau. Tambahkan monitor untuk mulai memeriksa alamat layanan secara berkala." action={writable ? <button type="button" className={ui.button} onClick={onAdd}>Tambah monitor pertama</button> : undefined} />
  const filtered = data.monitors.filter(m => (!service || m.service_id === service) && (!environment || m.environment_id === environment))
  const counts = data.monitors.reduce<Record<string, number>>((all, m) => ({ ...all, [m.display_state]: (all[m.display_state] || 0) + 1 }), {})
  return <>
    <div className={m$.filters}>
      <p className={m$.summary}>{Object.entries(counts).map(([state, count]) => <span key={state} className={m$.badge} data-state={state}>{count} {statusNames[state] || state}</span>)}</p>
      <select className={ui.input} aria-label="Filter layanan" value={service} onChange={e => { setService(e.target.value); setEnvironment('') }}><option value="">Semua layanan</option>{data.services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <select className={ui.input} aria-label="Filter environment" value={environment} onChange={e => setEnvironment(e.target.value)}><option value="">Semua environment</option>{data.environments.filter(e => !service || e.service_id === service).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
    </div>
    {!filtered.length && <EmptyState title="Tidak ada monitor pada layanan dan environment ini." />}
    {groupByService(filtered, data.services).map(group => <section key={group.service.id} aria-label={group.service.name}>
      <h2 className={m$.group}>{group.service.name}<span>{group.monitors.length}</span></h2>
      {group.monitors.map(m => <button key={m.id} type="button" className={`${ui.row} ${m$.row}`} aria-current={selectedId === m.id || undefined} onClick={() => onOpen(m.id)}>
        <span className={m$.dot} data-state={m.display_state} title={statusNames[m.display_state] || m.display_state} />
        <span className={m$.name}>{m.name}<small>{envName.get(m.environment_id) ?? ''}</small></span>
        <span className={`${ui.muted} ${m$.ms}`}>{lastMs(m) !== null ? `${lastMs(m)} ms` : '—'}</span>
        <StatusStrip checks={m.history} compact />
      </button>)}
    </section>)}
  </>
}

export function MonitorDetail({ monitor: m, data, writable, saving, onEdit, onToggle, onDelete }: { monitor: Monitor; data: Dashboard; writable: boolean; saving: boolean; onEdit(): void; onToggle(): void; onDelete(): void }) {
  const tls = m.history.find(c => c.tls_expires_at)
  const incidents = data.incidents.filter(i => i.monitor_id === m.id)
  return <>
    <p><span className={m$.badge} data-state={m.display_state}>{statusNames[m.display_state] || m.display_state}</span></p>
    <dl className={m$.facts}>
      <dt>URL</dt><dd>{m.url}</dd>
      <dt>Uptime</dt><dd>{m.stats.uptime === null ? 'Belum tersedia' : `${m.stats.uptime}%`} · cakupan {m.stats.coverage}%</dd>
      <dt>Interval</dt><dd>{Math.round(m.interval_seconds / 60)} menit · timeout {m.timeout_ms / 1000} dtk</dd>
      {tls && <><dt>TLS</dt><dd>{tls.tls_valid ? 'Valid' : 'Tidak valid'} · kedaluwarsa {time(tls.tls_expires_at)}</dd></>}
    </dl>
    {m.maintenance && <p className={ui.muted}>Pemeliharaan: {m.maintenance_note}</p>}
    {!m.active && m.disabled_reason && <p className={ui.error}>Target dinonaktifkan karena tidak lolos batas jaringan publik. Perbaiki URL sebelum mengaktifkan lagi.</p>}
    <StatusStrip checks={m.history} />
    {writable && <div className={m$.actions}>
      <button type="button" className={ui.secondary} disabled={saving} onClick={onEdit}>Sunting</button>
      <button type="button" className={ui.secondary} disabled={saving} onClick={onToggle}>{m.active ? 'Jeda' : 'Lanjutkan'}</button>
      <button type="button" className={ui.danger} disabled={saving} onClick={onDelete}>Hapus</button>
    </div>}
    <h3 className={m$.sub}>Pemeriksaan terakhir</h3>
    {!m.history.length ? <p className={ui.muted}>Menunggu pemeriksaan pertama oleh worker terjadwal.</p> : <ul className={m$.history}>{m.history.slice(0, 10).map(c => <li key={c.id}><span className={m$.dot} data-state={c.outcome || 'unknown'} />{time(c.scheduled_at)}<span className={ui.muted}>{c.http_status ?? c.error_code ?? statusNames[c.outcome] ?? '—'}{c.response_ms !== null ? ` · ${c.response_ms} ms` : ''}</span></li>)}</ul>}
    <h3 className={m$.sub}>Insiden</h3>
    {!incidents.length ? <p className={ui.muted}>Belum ada insiden.</p> : <ul className={m$.history}>{incidents.map(i => <li key={i.id}><strong>{i.recovered_at ? 'Pulih' : 'Terbuka'}</strong>{time(i.opened_at)}{i.recovered_at && ` → ${time(i.recovered_at)}`}</li>)}</ul>}
  </>
}
