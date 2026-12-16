'use client'
import { useState } from 'react'
import { toolsRequest } from '@/lib/tools/client'
import { useOffice } from '@/app/office/ui/shell'
import { Modal, Wizard, ui } from '@/app/office/ui'
import type { Inventory, Monitor } from '@/lib/operations/types'
import { MONITOR_DEFAULTS, monitorWizardCanNext, nameFromUrl } from './model'
import m$ from './monitoring.module.css'

const STEPS = ['Layanan', 'Environment', 'Alamat']
const NEW = '__new__'

function Choices({ legend, name, options, value, onChange, newValue, onNewValue, newLabel }: { legend: string; name: string; options: { id: string; name: string }[]; value: string; onChange(v: string): void; newValue: string; onNewValue(v: string): void; newLabel: string }) {
  return <fieldset className={m$.choices}>
    <legend className={ui.label}>{legend}</legend>
    {options.map(option => <label key={option.id}><input type="radio" name={name} checked={value === option.id} onChange={() => onChange(option.id)} />{option.name}</label>)}
    <label><input type="radio" name={name} checked={value === NEW} onChange={() => onChange(NEW)} />{newLabel}</label>
    {value === NEW && <input className={ui.input} aria-label={newLabel} autoFocus maxLength={120} value={newValue} onChange={e => onNewValue(e.target.value)} />}
  </fieldset>
}

export function MonitorWizard({ data, edit, onClose, onSaved, onInventory }: { data: Inventory; edit?: Monitor; onClose(): void; onSaved(): void; onInventory(): void }) {
  const { workspaceId } = useOffice()
  const post = <T,>(url: string, body: unknown) => toolsRequest<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-tools-workspace': workspaceId }, body: JSON.stringify(body) })
  const [step, setStep] = useState<0 | 1 | 2>(edit ? 2 : 0)
  const [service, setService] = useState(edit?.service_id ?? ''), [newService, setNewService] = useState('')
  const [environment, setEnvironment] = useState(edit?.environment_id ?? ''), [newEnvironment, setNewEnvironment] = useState('')
  // Created here before the inventory refetch lands, so they show once and are never created twice.
  const [created, setCreated] = useState<{ services: Inventory['services']; environments: Inventory['environments'] }>({ services: [], environments: [] })
  const [form, setForm] = useState({ url: edit?.url ?? '', name: edit?.name ?? '', statuses: (edit?.expected_statuses ?? MONITOR_DEFAULTS.expected_statuses).join(', '), interval: edit?.interval_seconds ?? MONITOR_DEFAULTS.interval_seconds, timeout: edit?.timeout_ms ?? MONITOR_DEFAULTS.timeout_ms, failure: edit?.failure_threshold ?? MONITOR_DEFAULTS.failure_threshold, recovery: edit?.recovery_threshold ?? MONITOR_DEFAULTS.recovery_threshold, active: edit?.active ?? true, maintenance: edit?.maintenance ?? false, note: edit?.maintenance_note ?? '' })
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const services = [...data.services, ...created.services.filter(s => !data.services.some(d => d.id === s.id))]
  const environments = [...data.environments, ...created.environments.filter(e => !data.environments.some(d => d.id === e.id))].filter(e => e.service_id === service)
  const serviceId = service === NEW ? (newService.trim() ? NEW : '') : service
  const environmentId = environment === NEW ? (newEnvironment.trim() ? NEW : '') : environment
  async function run(work: () => Promise<void>) { setBusy(true); setError(''); try { await work() } catch (e) { setError((e as Error).message) } finally { setBusy(false) } }
  function next() {
    if (step === 0) return void run(async () => {
      if (service === NEW) { const { id } = await post<{ id: string }>('/api/deployments', { action: 'service', name: newService.trim() }); setCreated(c => ({ ...c, services: [...c.services, { id, name: newService.trim() }] })); setService(id); setNewService(''); onInventory() }
      setStep(1)
    })
    if (step === 1) return void run(async () => {
      if (environment === NEW) { const { id } = await post<{ id: string }>('/api/deployments', { action: 'environment', service_id: service, name: newEnvironment.trim() }); setCreated(c => ({ ...c, environments: [...c.environments, { id, name: newEnvironment.trim(), service_id: service }] })); setEnvironment(id); setNewEnvironment(''); onInventory() }
      setStep(2)
    })
    void run(async () => {
      const statuses = form.statuses.split(',').map(v => Number(v.trim()))
      if (!statuses.length || statuses.length > 10 || statuses.some(s => !Number.isInteger(s) || s < 100 || s > 599)) throw new Error('Isi 1 sampai 10 status HTTP, dipisahkan koma.')
      if (form.maintenance && !form.note.trim()) throw new Error('Isi penjelasan pemeliharaan.')
      await post('/api/monitoring', { action: edit ? 'update' : 'create', ...(edit ? { id: edit.id, revision: edit.revision } : {}), data: { service_id: service, environment_id: environment, name: form.name.trim(), url: form.url.trim(), expected_statuses: statuses, interval_seconds: Number(form.interval), timeout_ms: Number(form.timeout), failure_threshold: Number(form.failure), recovery_threshold: Number(form.recovery), active: form.active, maintenance: form.maintenance, maintenance_note: form.note } })
      onSaved()
    })
  }
  return <Modal title={edit ? `Sunting ${edit.name}` : 'Tambah monitor'} open onClose={onClose} busy={busy}>
    <Wizard steps={STEPS} step={step} busy={busy} canNext={monitorWizardCanNext(step, { serviceId, environmentId, url: form.url, name: form.name })} onBack={() => setStep(step === 2 ? 1 : 0)} onNext={next} nextLabel={edit ? 'Simpan perubahan' : 'Simpan & cek sekarang'}>
      {step === 0 && <Choices legend="Layanan yang dipantau" name="service" options={services} value={service} onChange={v => { setService(v); setEnvironment('') }} newValue={newService} onNewValue={setNewService} newLabel="Layanan baru" />}
      {step === 1 && <Choices legend="Environment" name="environment" options={environments} value={environment} onChange={setEnvironment} newValue={newEnvironment} onNewValue={setNewEnvironment} newLabel="Environment baru (mis. Produksi)" />}
      {step === 2 && <>
        <label className={ui.label}>URL pemeriksaan<input className={ui.input} type="url" required maxLength={2000} autoFocus placeholder="https://layanan.anda.id/health" value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} onBlur={() => { if (!form.name.trim()) setForm(f => ({ ...f, name: nameFromUrl(f.url) })) }} /></label>
        <label className={ui.label}>Nama monitor<input className={ui.input} required maxLength={120} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
        <p className={ui.muted}>Hanya HTTP/HTTPS publik tanpa query atau kredensial.</p>
        <details><summary className={ui.label}>Pengaturan lanjutan</summary><div className={m$.grid}>
          <label className={ui.label}>Status HTTP diharapkan<input className={ui.input} value={form.statuses} onChange={e => setForm({ ...form, statuses: e.target.value })} /></label>
          <label className={ui.label}>Interval (detik, min 300)<input className={ui.input} type="number" min={300} max={86400} value={form.interval} onChange={e => setForm({ ...form, interval: Number(e.target.value) })} /></label>
          <label className={ui.label}>Timeout (ms)<input className={ui.input} type="number" min={1000} max={10000} value={form.timeout} onChange={e => setForm({ ...form, timeout: Number(e.target.value) })} /></label>
          <label className={ui.label}>Gagal berturut membuka insiden<input className={ui.input} type="number" min={1} max={10} value={form.failure} onChange={e => setForm({ ...form, failure: Number(e.target.value) })} /></label>
          <label className={ui.label}>Pulih berturut menutup insiden<input className={ui.input} type="number" min={1} max={10} value={form.recovery} onChange={e => setForm({ ...form, recovery: Number(e.target.value) })} /></label>
          {edit && <label className={ui.label}><span><input type="checkbox" checked={form.maintenance} onChange={e => setForm({ ...form, maintenance: e.target.checked })} /> Dalam pemeliharaan</span></label>}
        </div>{edit && form.maintenance && <label className={ui.label}>Penjelasan pemeliharaan<textarea className={ui.input} maxLength={500} value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></label>}</details>
      </>}
      {error && <p className={ui.error} role="alert">{error}</p>}
    </Wizard>
  </Modal>
}
