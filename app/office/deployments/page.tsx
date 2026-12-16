'use client'
import Link from 'next/link'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { RequireAccount } from '@/app/office/ui/shell'
import { EmptyState, Modal, SearchBox, SidePanel, Skeleton, Toolbar, ui } from '@/app/office/ui'
import { Field, InventoryForms, PairFields, localTime, statusNames, styles, time, useOperations } from '@/lib/operations/client'
import type { Deployment, Inventory } from '@/lib/operations/types'
import m$ from '../monitoring/monitoring.module.css'

const STATUSES = ['planned', 'in_progress', 'succeeded', 'failed', 'cancelled']
const tone: Record<string, string> = { succeeded: 'healthy', failed: 'failed', in_progress: 'recovering', planned: 'unknown', cancelled: 'unknown' }
function setParam(id: string | null) {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set('deployment', id); else url.searchParams.delete('deployment')
  window.history.replaceState(null, '', url)
}

export default function DeploymentsPage() {
  return <RequireAccount feature="Change Tracker"><Deployments /></RequireAccount>
}

function Deployments() {
  const [cursor, setCursor] = useState('')
  const ops = useOperations<Inventory>('/api/deployments' + cursor)
  const [query, setQuery] = useState(''), [service, setService] = useState(''), [status, setStatus] = useState('')
  const [selected, setSelected] = useState<string | null>(() => typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('deployment'))
  const [form, setForm] = useState<'new' | 'edit' | null>(null)
  const open = (id: string | null) => { setSelected(id); setParam(id) }
  const close = useCallback(() => { setSelected(null); setParam(null) }, [])
  const data = ops.data
  const current = data?.deployments.find(d => d.id === selected) ?? null
  useEffect(() => { if (data && selected && !current) setParam(null) }, [data, selected, current])
  const q = query.trim().toLocaleLowerCase('id')
  const rows = (data?.deployments ?? []).filter(d => (!service || d.service_id === service) && (!status || d.status === status) && (!q || `${d.version} ${d.performer} ${d.changelog}`.toLocaleLowerCase('id').includes(q)))
  const label = (d: Deployment) => `${data?.services.find(s => s.id === d.service_id)?.name || 'Layanan'} / ${data?.environments.find(e => e.id === d.environment_id)?.name || 'Environment'}`
  return <>
    <Toolbar title="Change Tracker">
      <SearchBox label="Cari versi, PIC, atau perubahan" value={query} onChange={setQuery} />
      {!!data?.services.length && <select className={ui.input} aria-label="Filter layanan" value={service} onChange={e => setService(e.target.value)}><option value="">Semua layanan</option>{data.services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
      <select className={ui.input} aria-label="Filter status" value={status} onChange={e => setStatus(e.target.value)}><option value="">Semua status</option>{STATUSES.map(s => <option key={s} value={s}>{statusNames[s]}</option>)}</select>
      {ops.writable && <button type="button" className={ui.button} onClick={() => setForm('new')}>Catat deployment</button>}
    </Toolbar>
    <div className={m$.split}>
      <div className={m$.main}>
        {ops.error && <div className={ui.page}><p className={ui.error} role="alert">{ops.error}</p></div>}
        {ops.notice && <div className={ui.page}><p className={ui.success} role="status">{ops.notice}</p></div>}
        {!data && !ops.error ? <Skeleton rows={8} /> : data && (!rows.length ? <EmptyState title={data.deployments.length ? 'Tidak ada catatan yang sesuai filter.' : 'Belum ada deployment. Catat release pertama agar riwayat perubahan bisa ditelusuri.'} action={!data.deployments.length && ops.writable ? <button type="button" className={ui.button} onClick={() => setForm('new')}>Catat deployment</button> : undefined} />
          : rows.map(d => <button key={d.id} type="button" className={`${ui.row} ${m$.row}`} aria-current={d.id === selected || undefined} onClick={() => open(d.id)}>
            <span className={m$.dot} data-state={tone[d.status]} title={statusNames[d.status]} />
            <span className={m$.name}>{d.version}<small>{label(d)} · {d.performer}</small></span>
            <span className={ui.muted}>{time(d.deployed_at)}</span>
          </button>))}
        {data && (cursor || data.nextCursor) && <div className={ui.page}>{cursor && <button className={ui.secondary} disabled={ops.loading} onClick={() => setCursor('')}>Kembali ke catatan terbaru</button>} {data.nextCursor && <button className={ui.secondary} disabled={ops.loading} onClick={() => setCursor(data.nextCursor!)}>Lihat catatan lebih lama</button>}</div>}
      </div>
      <SidePanel title={current ? `${current.version} · ${statusNames[current.status]}` : 'Deployment'} open={Boolean(current)} onClose={close}>
        {current && data && <>
          <p className={ui.muted}>{label(current)} · {time(current.deployed_at)} · PIC {current.performer}</p>
          <dl className={m$.facts}>
            <dt>Perubahan</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{current.changelog || 'Tidak dicatat.'}</dd>
            <dt>Konfigurasi</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{current.configuration_notes || 'Tidak dicatat.'}</dd>
            <dt>Rollback</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{current.rollback_plan || 'Belum dicatat.'}</dd>
          </dl>
          <div className={m$.actions}>
            {ops.writable && <button type="button" className={ui.secondary} onClick={() => setForm('edit')}>Sunting</button>}
            {current.evidence_url && <a className={ui.ghost} href={current.evidence_url} target="_blank" rel="noreferrer">Buka bukti</a>}
            <Link className={ui.ghost} href={`/office/monitoring?service=${current.service_id}&environment=${current.environment_id}`}>Lihat monitoring</Link>
          </div>
          <h3 className={m$.sub}>Riwayat rollback</h3>
          {(() => { const list = data.rollbacks.filter(r => r.deployment_id === current.id); return !list.length ? <p className={ui.muted}>Belum ada rollback.</p> : <ul className={m$.history}>{list.map(r => <li key={r.id}><strong>{r.target_version}</strong>{statusNames[r.status]} · {time(r.performed_at)} · {r.performer}<span className={ui.muted} style={{ whiteSpace: 'pre-wrap', flexBasis: '100%' }}>{r.result}</span></li>)}</ul> })()}
          {ops.writable && <details><summary className={ui.label}>Catat rollback</summary><RollbackForm key={current.id} deployment={current.id} save={ops.write} saving={ops.saving} /></details>}
        </>}
      </SidePanel>
    </div>
    <Modal title={form === 'edit' ? 'Sunting catatan deployment' : 'Catat deployment'} open={Boolean(form) && Boolean(data)} wide busy={ops.saving} onClose={() => setForm(null)}>
      {form && data && <>
        {ops.writable && <InventoryForms data={data} save={ops.write} saving={ops.saving} />}
        {data.environments.length ? <ReleaseForm key={form === 'edit' ? current?.id : 'new'} data={data} edit={form === 'edit' ? current : null} save={ops.write} saving={ops.saving} done={() => setForm(null)} /> : <p className={ui.muted}>Tambahkan layanan dan environment di atas terlebih dahulu.</p>}
      </>}
    </Modal>
  </>
}
function ReleaseForm({ data, edit, save, saving, done }: { data: Inventory; edit: Deployment | null; save: (v: unknown) => Promise<boolean>; saving: boolean; done: () => void }) {
  const [service, setService] = useState(edit?.service_id || ''), [environment, setEnvironment] = useState(edit?.environment_id || '')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, fields = Object.fromEntries(new FormData(form))
    const success = await save({ action: edit ? 'update' : 'create', ...(edit ? { id: edit.id, revision: edit.revision } : {}), data: { ...fields, service_id: service, environment_id: environment, deployed_at: new Date(String(fields.deployed_at)).toISOString() } })
    if (success) { form.reset(); setService(''); setEnvironment(''); done() }
  }
  return <form onSubmit={submit}><p className={styles.muted}>Isian belum tersimpan hilang ketika tab ditutup. Jangan mencatat kata sandi, token, atau secret konfigurasi.</p><PairFields data={data} service={service} setService={setService} environment={environment} setEnvironment={setEnvironment}/><div className={styles.grid}>
    <Field label="Versi"><input className={styles.input} name="version" required maxLength={120} defaultValue={edit?.version}/></Field><Field label="Waktu deployment (zona perangkat)"><input className={styles.input} name="deployed_at" type="datetime-local" required defaultValue={localTime(edit?.deployed_at || new Date().toISOString())}/></Field>
    <Field label="Pelaksana / PIC"><input className={styles.input} name="performer" required maxLength={160} defaultValue={edit?.performer}/></Field><Field label="Status aktual"><select className={styles.input} name="status" defaultValue={edit?.status || 'planned'}>{['planned','in_progress','succeeded','failed','cancelled'].map(s => <option key={s} value={s}>{statusNames[s]}</option>)}</select></Field></div>
    <Field label="Perubahan / changelog"><textarea className={styles.input} name="changelog" maxLength={12000} defaultValue={edit?.changelog}/></Field><Field label="Konfigurasi tanpa secret"><textarea className={styles.input} name="configuration_notes" maxLength={6000} defaultValue={edit?.configuration_notes}/></Field><Field label="URL bukti (opsional)"><input className={styles.input} name="evidence_url" type="url" maxLength={2000} defaultValue={edit?.evidence_url}/></Field><Field label="Rencana rollback"><textarea className={styles.input} name="rollback_plan" maxLength={6000} defaultValue={edit?.rollback_plan}/></Field>
    <div className={styles.actions}><button className={styles.button} disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan catatan'}</button>{edit && <button type="button" className={styles.secondary} onClick={done}>Batal menyunting</button>}</div>
  </form>
}
function RollbackForm({ deployment, save, saving }: { deployment: string; save: (v: unknown) => Promise<boolean>; saving: boolean }) {
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = event.currentTarget, fields = Object.fromEntries(new FormData(form)); if (await save({ action: 'rollback', deployment_id: deployment, ...fields, performed_at: new Date(String(fields.performed_at)).toISOString() })) form.reset() }
  return <form onSubmit={submit}><h3>Catat rollback</h3><div className={styles.grid}><Field label="Target versi"><input className={styles.input} name="target_version" required maxLength={120}/></Field><Field label="Waktu (zona perangkat)"><input className={styles.input} name="performed_at" type="datetime-local" required defaultValue={localTime(new Date().toISOString())}/></Field><Field label="Pelaksana"><input className={styles.input} name="performer" required maxLength={160}/></Field><Field label="Status rollback"><select className={styles.input} name="status">{['planned','succeeded','failed'].map(s => <option key={s} value={s}>{statusNames[s]}</option>)}</select></Field></div><Field label="Rencana / hasil pelaksanaan"><textarea className={styles.input} name="result" required maxLength={6000}/></Field><button className={styles.secondary} disabled={saving}>Simpan catatan rollback</button></form>
}
