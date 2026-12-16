'use client'
import { useCallback, useEffect, useState } from 'react'
import { RequireAccount } from '@/app/office/ui/shell'
import { SidePanel, Skeleton, Toolbar, ui } from '@/app/office/ui'
import { time, useOperations } from '@/lib/operations/client'
import type { Dashboard } from '@/lib/operations/types'
import { monitorPayload } from './model'
import { MonitorDetail, MonitoringBoard } from './monitor-view'
import { MonitorWizard } from './monitor-wizard'
import m$ from './monitoring.module.css'

function setMonitorParam(id: string | null) {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set('monitor', id); else url.searchParams.delete('monitor')
  window.history.replaceState(null, '', url)
}

function Monitoring() {
  const ops = useOperations<Dashboard>('/api/monitoring', 60000)
  const [selected, setSelected] = useState<string | null>(() => typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('monitor'))
  const [wizard, setWizard] = useState<'new' | 'edit' | null>(null)
  const open = (id: string | null) => { setSelected(id); setMonitorParam(id) }
  const close = useCallback(() => { setSelected(null); setMonitorParam(null) }, [])
  const data = ops.data
  const monitor = data?.monitors.find(m => m.id === selected) ?? null
  // A ?monitor= id that is not in this workspace just clears itself.
  useEffect(() => { if (data && selected && !monitor) setMonitorParam(null) }, [data, selected, monitor])
  const unread = data?.notifications.filter(n => !n.read_at) ?? []
  return <>
    <Toolbar title="Monitoring">
      <button type="button" className={ui.ghost} onClick={ops.refresh} disabled={ops.loading}>Muat ulang</button>
      {ops.writable && !!data?.monitors.length && <button type="button" className={ui.button} onClick={() => setWizard('new')}>Tambah monitor</button>}
    </Toolbar>
    <div className={m$.split}>
      <div className={m$.main}>
        {ops.error && <div className={ui.page}><p className={ui.error} role="alert">{ops.error}</p></div>}
        {!!unread.length && data && <details className={m$.notices}><summary>{unread.length} notifikasi insiden belum dibaca</summary><ul className={m$.history}>{unread.map(n => { const incident = data.incidents.find(i => i.id === n.incident_id), target = data.monitors.find(m => m.id === incident?.monitor_id); return <li key={n.id}><strong>{n.kind === 'recovery' ? 'Pulih' : 'Insiden'}</strong>{target?.name ?? 'Monitor dihapus'} · {time(n.created_at)}<button type="button" className={ui.ghost} disabled={ops.saving} onClick={() => void ops.write({ action: 'read', id: n.id })}>Tandai dibaca</button></li> })}</ul></details>}
        {!data && !ops.error ? <Skeleton rows={8} /> : data && <MonitoringBoard key={ops.identity} data={data} writable={ops.writable} selectedId={selected} onAdd={() => setWizard('new')} onOpen={open} />}
      </div>
      <SidePanel title={monitor?.name ?? 'Monitor'} open={Boolean(monitor)} onClose={close}>
        {monitor && data && <MonitorDetail monitor={monitor} data={data} writable={ops.writable} saving={ops.saving} onEdit={() => setWizard('edit')} onToggle={() => void ops.write(monitorPayload(monitor, { active: !monitor.active }))} onDelete={() => { if (window.confirm(`Hapus monitor ${monitor.name} beserta hasil dan insidennya?`)) void ops.write({ action: 'delete', id: monitor.id, revision: monitor.revision }).then(ok => { if (ok) close() }) }} />}
      </SidePanel>
    </div>
    {wizard && data && <MonitorWizard data={data} edit={wizard === 'edit' ? monitor ?? undefined : undefined} onClose={() => setWizard(null)} onInventory={ops.refresh} onSaved={() => { setWizard(null); ops.refresh() }} />}
  </>
}

export default function MonitoringPage() {
  return <RequireAccount feature="Monitoring"><Monitoring /></RequireAccount>
}
