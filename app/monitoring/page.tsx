'use client'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ToolsShell } from '@/app/tools/components/tools-shell'
import { Field, InventoryForms, PairFields, statusNames, styles, time, useOperations } from '@/lib/operations/client'
import type { Check, Dashboard, Inventory, Monitor } from '@/lib/operations/types'
import m$ from './monitoring.module.css'

export default function MonitoringPage() {
  const ops = useOperations<Dashboard>('/api/monitoring', 60000)
  return <ToolsShell title="Health Dashboard" description="Hasil pemeriksaan layanan, riwayat insiden, dan cakupan pengamatan." section="monitoring" tools={ops.tools}>
    <div className={styles.actions}><Link className={styles.secondary} href="/deployments">Buka Change Tracker</Link><button className={styles.secondary} onClick={ops.refresh} disabled={ops.loading}>Muat ulang hasil</button></div>
    {ops.error && <p className={styles.error} role="alert">{ops.error}</p>}{ops.notice && <p className={styles.notice} role="status">{ops.notice}</p>}{ops.loading && <p role="status">Memuat pemeriksaan…</p>}
    {ops.data && <MonitoringWorkspace key={ops.identity} ops={ops} data={ops.data}/>}
  </ToolsShell>
}
function MonitoringWorkspace({ ops, data }: { ops: ReturnType<typeof useOperations<Dashboard>>; data: Dashboard }) {
  const [edit, setEdit] = useState<Monitor | null>(null), [service, setService] = useState(() => new URLSearchParams(window.location.search).get('service') || ''), [environment, setEnvironment] = useState(() => new URLSearchParams(window.location.search).get('environment') || '')
  const monitors = data.monitors.filter(m => (!service || m.service_id === service) && (!environment || m.environment_id === environment))
  return <>
    <p className={styles.notice}>Pemeriksaan dilakukan worker terjadwal, termasuk saat browser ditutup. Data yang belum tersedia atau kedaluwarsa tidak menunjukkan layanan sehat. Notifikasi tersedia di aplikasi.</p>
    {ops.writable && <><InventoryForms data={data} save={ops.write} saving={ops.saving}/><details className={styles.panel} open={!!edit || undefined}><summary>{edit ? 'Sunting monitor' : 'Tambah monitor'}</summary>{!data.environments.length ? <p className={styles.empty}>Tambahkan layanan dan environment terlebih dahulu.</p> : <MonitorForm key={edit?.id || 'new'} edit={edit} data={data} save={ops.write} saving={ops.saving} done={() => setEdit(null)}/>}</details></>}
    <section className={styles.panel}><h2>Kondisi layanan</h2>{data.monitors.length > 0 && <Summary monitors={data.monitors}/>}<PairFields data={data} service={service} setService={setService} environment={environment} setEnvironment={setEnvironment}/><p className={styles.muted}>Rentang estimasi: {time(data.range.from)} sampai {time(data.range.to)}. Untuk monitor baru, perhitungan dimulai sejak dibuat. Uptime berbasis sampling; cakupan menunjukkan durasi slot yang mempunyai hasil. Pemeliharaan dan jeda yang tercatat dikecualikan.</p>
    {!monitors.length ? <p className={styles.empty}>{data.monitors.length ? 'Tidak ada monitor pada pasangan layanan dan environment ini.' : 'Belum ada monitor. Tambahkan target publik untuk mulai menyimpan hasil pemeriksaan.'}</p> : <ul className={styles.list}>{monitors.map(m => <li key={m.id}><div className={styles.row}><h3>{m.name}</h3><strong className={m$.badge} data-state={m.display_state}>{statusNames[m.display_state] || m.display_state}</strong></div><StatusStrip checks={m.history}/><p>{data.services.find(s => s.id === m.service_id)?.name} / {data.environments.find(e => e.id === m.environment_id)?.name}<br/>{m.url}</p><p className={styles.muted}>Terakhir: {time(m.last_checked_at)} · Interval {m.interval_seconds / 60} menit · Timeout {m.timeout_ms / 1000} detik</p>
    {m.maintenance && <p className={styles.notice}>Pemeliharaan: {m.maintenance_note}</p>}{!m.active && m.disabled_reason && <p className={styles.error}>Target dinonaktifkan karena tidak lolos batas jaringan publik. Perbaiki target sebelum mengaktifkan kembali.</p>}
    <p><strong>Uptime {m.stats.uptime === null ? 'belum tersedia' : `${m.stats.uptime}%`}</strong> · Cakupan {m.stats.coverage}% · Belum diketahui {Math.round(m.stats.unknownSeconds / 60)} menit · Dikecualikan {Math.round(m.stats.excludedSeconds / 60)} menit</p>
    {m.history.find(c => c.tls_expires_at) && <p>Sertifikat TLS terakhir: kedaluwarsa {time(m.history.find(c => c.tls_expires_at)?.tls_expires_at || null)} · {m.history.find(c => c.tls_expires_at)?.tls_valid ? 'Valid saat pemeriksaan' : 'Tidak valid saat pemeriksaan'}</p>}
    {ops.writable && <div className={styles.actions}><button className={styles.secondary} disabled={ops.saving} onClick={() => { setEdit(m); window.scrollTo({ top: 0, behavior: 'instant' }) }}>Sunting / jeda / pemeliharaan</button><button className={styles.danger} disabled={ops.saving} onClick={() => { if (window.confirm(`Hapus monitor ${m.name} beserta hasil dan insidennya?`)) void ops.write({ action: 'delete', id: m.id, revision: m.revision }) }}>Hapus monitor</button></div>}
    <details><summary>Hasil pemeriksaan terakhir</summary>{!m.history.length ? <p className={styles.empty}>Menunggu pemeriksaan pertama. Pastikan jadwal worker telah diaktifkan.</p> : <table className={styles.table}><caption>30 slot terbaru dalam rentang data yang dimuat. Slot tanpa hasil tetap belum diketahui.</caption><thead><tr><th>Jadwal</th><th>Diperiksa</th><th>Hasil</th><th>HTTP / respons</th><th>TLS</th></tr></thead><tbody>{m.history.map(c => <tr key={c.id}><td>{time(c.scheduled_at)}</td><td>{time(c.checked_at)}</td><td>{statusNames[c.outcome] || 'Belum ada hasil'}{c.error_code && <><br/>{c.error_code}</>}</td><td>{c.http_status ?? 'Tidak tersedia'} / {c.response_ms === null ? 'Tidak tersedia' : `${c.response_ms} ms`}</td><td>{c.tls_expires_at ? `${c.tls_valid ? 'Valid' : 'Tidak valid'}, ${time(c.tls_expires_at)}` : 'Tidak tersedia'}</td></tr>)}</tbody></table>}</details>
    <details><summary>Insiden dan penanda deployment</summary>{data.incidents.filter(i => i.monitor_id === m.id).map(i => <p key={i.id}><strong>{i.recovered_at ? 'Pulih' : 'Insiden terbuka'}</strong> · {time(i.opened_at)}{i.recovered_at && ` → ${time(i.recovered_at)}`}{!i.recovered_at && m.maintenance && ' · Insiden dimulai sebelum/selama periode pemeliharaan; periksa riwayat.'}</p>)}<p className={styles.muted}>Penanda deployment pada layanan dan environment yang sama. Kedekatan waktu tidak membuktikan penyebab insiden.</p>{data.deployments.filter(d => d.service_id === m.service_id && d.environment_id === m.environment_id).slice(0,20).map(d => <p key={d.id}><Link href={`/deployments#release-${d.id}`}>{d.version} · {statusNames[d.status]}</Link> · {time(d.deployed_at)}</p>)}</details>
    </li>)}</ul>}
    </section>
    <section className={styles.panel}><h2>Notifikasi dalam aplikasi</h2>{!data.notifications.length ? <p className={styles.empty}>Belum ada notifikasi insiden atau pemulihan.</p> : <ul className={styles.list}>{data.notifications.map(n => { const incident = data.incidents.find(i => i.id === n.incident_id), monitor = data.monitors.find(m => m.id === incident?.monitor_id); return <li key={n.id}><strong>{statusNames[n.kind]} · {monitor?.name || 'Layanan pada workspace ini'}</strong><p className={styles.muted}>{time(n.created_at)}</p>{n.read_at ? <span className={styles.muted}>Sudah dibaca</span> : <button className={styles.secondary} disabled={ops.saving} onClick={() => void ops.write({ action: 'read', id: n.id })}>Tandai dibaca</button>}</li> })}</ul>}</section>
  </>
}
function MonitorForm({ data, edit, save, saving, done }: { data: Inventory; edit: Monitor | null; save: (v: unknown) => Promise<boolean>; saving: boolean; done: () => void }) {
  const [service, setService] = useState(edit?.service_id || ''), [environment, setEnvironment] = useState(edit?.environment_id || '')
  const [validation, setValidation] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, fields = new FormData(form), statuses = String(fields.get('expected_statuses')).split(',').map(v => Number(v.trim()))
    if (statuses.some(s => !Number.isInteger(s) || s < 100 || s > 599) || !statuses.length || statuses.length > 10) { setValidation('Isi 1 sampai 10 status HTTP, dipisahkan koma.'); return }
    setValidation('')
    const success = await save({ action: edit ? 'update' : 'create', ...(edit ? { id: edit.id, revision: edit.revision } : {}), data: { service_id: service, environment_id: environment, name: fields.get('name'), url: fields.get('url'), expected_statuses: statuses, interval_seconds: Number(fields.get('interval_seconds')), timeout_ms: Number(fields.get('timeout_ms')), failure_threshold: Number(fields.get('failure_threshold')), recovery_threshold: Number(fields.get('recovery_threshold')), active: fields.has('active'), maintenance: fields.has('maintenance'), maintenance_note: fields.get('maintenance_note') } })
    if (success) { form.reset(); setService(''); setEnvironment(''); done() }
  }
  return <form onSubmit={submit}><p className={styles.muted}>Hanya HTTP/HTTPS publik, port standar, tanpa query atau kredensial. Target internal dan endpoint bersecret belum didukung. Maksimal 50 monitor per workspace. Isian hilang ketika tab ditutup.</p>{validation && <p className={styles.error} role="alert">{validation}</p>}<PairFields data={data} service={service} setService={setService} environment={environment} setEnvironment={setEnvironment}/><div className={styles.grid}>
    <Field label="Nama monitor"><input className={styles.input} name="name" required maxLength={120} defaultValue={edit?.name}/></Field><Field label="URL pemeriksaan"><input className={styles.input} name="url" type="url" required maxLength={2000} placeholder="https://layanan.anda.id/health" defaultValue={edit?.url}/></Field>
    <Field label="Status HTTP yang diharapkan (pisahkan koma)"><input className={styles.input} name="expected_statuses" required defaultValue={edit?.expected_statuses.join(', ') || '200'}/></Field><Field label="Interval (detik, minimum 300)"><input className={styles.input} name="interval_seconds" type="number" min={300} max={86400} required defaultValue={edit?.interval_seconds || 300}/></Field>
    <Field label="Timeout (milidetik)"><input className={styles.input} name="timeout_ms" type="number" min={1000} max={10000} required defaultValue={edit?.timeout_ms || 10000}/></Field><Field label="Kegagalan berturut-turut membuka insiden"><input className={styles.input} name="failure_threshold" type="number" min={1} max={10} required defaultValue={edit?.failure_threshold || 3}/></Field><Field label="Keberhasilan berturut-turut memulihkan"><input className={styles.input} name="recovery_threshold" type="number" min={1} max={10} required defaultValue={edit?.recovery_threshold || 2}/></Field>
    </div><div className={styles.actions}><label className={styles.row}><input type="checkbox" name="active" defaultChecked={edit?.active ?? true}/>Aktif</label><label className={styles.row}><input type="checkbox" name="maintenance" defaultChecked={edit?.maintenance || false}/>Dalam pemeliharaan</label></div><Field label="Penjelasan pemeliharaan (wajib saat pemeliharaan)"><textarea className={styles.input} name="maintenance_note" maxLength={1000} defaultValue={edit?.maintenance_note}/></Field><div className={styles.actions}><button className={styles.button} disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan monitor'}</button>{edit && <button className={styles.secondary} type="button" onClick={done}>Batal menyunting</button>}</div></form>
}

function Summary({ monitors }: { monitors: Monitor[] }) {
  const counts = monitors.reduce<Record<string, number>>((all, m) => ({ ...all, [m.display_state]: (all[m.display_state] || 0) + 1 }), {})
  return <p className={m$.summary}>{Object.entries(counts).map(([state, count]) => <span key={state} className={m$.badge} data-state={state}>{count} {statusNames[state] || state}</span>)}</p>
}
// Slots arrive newest first; draw oldest to newest so the right edge is "now".
function StatusStrip({ checks }: { checks: Check[] }) {
  if (!checks.length) return null
  const ordered = [...checks].reverse()
  const times = ordered.map(c => c.response_ms).filter((v): v is number => v !== null)
  const max = Math.max(1, ...times), width = 240, height = 32
  const points = ordered.map((c, i) => c.response_ms === null ? null : `${(i / Math.max(1, ordered.length - 1)) * width},${height - (c.response_ms / max) * (height - 4) - 2}`).filter(Boolean).join(' ')
  const avg = times.length ? Math.round(times.reduce((a, v) => a + v, 0) / times.length) : null
  return <div className={m$.strip}>
    <ol className={m$.bars} aria-label={`${ordered.length} pemeriksaan terakhir, lama ke baru`}>{ordered.map(c => <li key={c.id} data-state={c.outcome || 'unknown'} title={`${time(c.scheduled_at)}: ${statusNames[c.outcome] || 'Belum ada hasil'}${c.response_ms !== null ? `, ${c.response_ms} ms` : ''}`}/>)}</ol>
    {points && <svg className={m$.spark} viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={`Waktu respons, rata-rata ${avg} ms, tertinggi ${max} ms`}><polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg>}
    {avg !== null && <span className={m$.avg}>rata-rata {avg} ms</span>}
  </div>
}
