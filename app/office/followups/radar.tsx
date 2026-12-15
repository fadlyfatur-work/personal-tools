'use client'
import { useMemo, useState } from 'react'
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { ToolsShell } from '@/app/tools/components/tools-shell'
import { useTools } from '@/lib/tools/client'
import { canEdit, statusLabels, type OfficeRecord } from '@/lib/office/domain'
import { Communications, Message, today, useOfficeApi } from '../workspace'
import s from '@/app/tools/tools.module.css'
import r from './radar.module.css'

type Tab = 'late' | 'today' | 'week' | 'open' | 'done'
type Board = { context: { userId: string; role: string; workspaceId: string }; cards: { id: string; title: string }[] }
type Patch = { row: OfficeRecord; data: Record<string, unknown> }
const TABS: [Tab, string][] = [['late', 'Terlambat'], ['today', 'Hari ini'], ['week', '7 hari ke depan'], ['open', 'Semua terbuka'], ['done', 'Selesai']]
const closed = (status: string) => status === 'done' || status === 'cancelled'

function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
function dueText(due: string, now: string) {
  const days = Math.round((Date.parse(due) - Date.parse(now)) / 86400000)
  return days < 0 ? `Lewat ${-days} hari` : days === 0 ? 'Hari ini' : days === 1 ? 'Besok' : `${days} hari lagi`
}
function inTab(row: OfficeRecord, tab: Tab, now: string) {
  const due = String(row.data.due_date ?? '')
  if (tab === 'done') return closed(row.status)
  if (closed(row.status)) return false
  if (tab === 'late') return due < now
  if (tab === 'today') return due === now
  if (tab === 'week') return due >= now && due <= addDays(now, 7)
  return true
}

export function FollowupRadar() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30000, retry: 1 } } }))
  return <QueryClientProvider client={client}><RadarPage /></QueryClientProvider>
}

function RadarPage() {
  const tools = useTools()
  const api = useOfficeApi(tools.workspaceId)
  const qc = useQueryClient()
  const rowsKey = useMemo(() => ['followups', tools.workspaceId], [tools.workspaceId])
  // Board supplies task titles and the viewer's role in one request, in parallel with the list.
  const rows = useQuery({ queryKey: rowsKey, queryFn: () => api<OfficeRecord[]>('/api/office/followups') })
  const board = useQuery({ queryKey: ['board', tools.workspaceId], queryFn: () => api<Board>('/api/office/board') })
  const [tab, setTab] = useState<Tab>('late')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState('')
  const now = today()

  const save = useMutation({
    mutationFn: ({ row, data }: Patch) => api(`/api/office/followups/${row.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'save', revision: row.revision, data: { ...row.data, ...data } }) }),
    onMutate: async ({ row, data }) => {
      setError('')
      await qc.cancelQueries({ queryKey: rowsKey })
      const previous = qc.getQueryData<OfficeRecord[]>(rowsKey)
      qc.setQueryData<OfficeRecord[]>(rowsKey, current => current?.map(item => item.id === row.id ? { ...item, status: String(data.status ?? item.status), data: { ...item.data, ...data } } : item))
      return { previous }
    },
    onError: (e: Error, _patch, context) => { qc.setQueryData(rowsKey, context?.previous); setError(e.message) },
    onSettled: () => { void qc.invalidateQueries({ queryKey: rowsKey }); void qc.invalidateQueries({ queryKey: ['board', tools.workspaceId] }) },
  })

  const titles = useMemo(() => new Map((board.data?.cards ?? []).map(card => [card.id, card.title])), [board.data?.cards])
  const all = useMemo(() => rows.data ?? [], [rows.data])
  const counts = useMemo(() => Object.fromEntries(TABS.map(([key]) => [key, all.filter(row => inTab(row, key, now)).length])) as Record<Tab, number>, [all, now])
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return all
      .filter(row => inTab(row, tab, now) && (!q || `${row.title} ${row.data.contact ?? ''}`.toLowerCase().includes(q)))
      .sort((a, b) => String(a.data.due_date).localeCompare(String(b.data.due_date)))
  }, [all, tab, query, now])
  const current = all.find(row => row.id === selected) ?? null
  const actor = { userId: board.data?.context.userId ?? '', workspaceId: tools.workspaceId || board.data?.context.workspaceId || '', role: board.data?.context.role ?? 'viewer' }
  const editable = (row: OfficeRecord) => canEdit(actor, row)
  const taskTitle = (row: OfficeRecord) => (row.task_id && titles.get(row.task_id)) || 'Task terkait'

  return <ToolsShell title="Tindak lanjut" description="Respons yang sedang Anda tunggu dari pihak lain, diurutkan dari yang paling mendesak." section="office" tools={tools}>
    {rows.isPending ? <p role="status">Memuat tindak lanjut…</p> : rows.isError ? <><Message error={rows.error.message} /><button className={s.secondary} onClick={() => void rows.refetch()}>Coba lagi</button></> : <>
      <div className={r.toolbar}>
        <label className={r.search}><span className={r.sr}>Cari tindak lanjut</span><input className={s.input} type="search" placeholder="Cari perihal atau pihak" value={query} onChange={e => setQuery(e.target.value)} /></label>
        {actor.role !== 'viewer' && <Link className={s.button} href="/office/followups?view=list">Tambah tindak lanjut</Link>}
      </div>
      <div className={r.tabs} role="tablist" aria-label="Kelompok tindak lanjut">
        {TABS.map(([key, label]) => <button key={key} role="tab" aria-selected={tab === key} data-tone={key === 'late' ? 'danger' : undefined} onClick={() => setTab(key)}>{label} <b>{counts[key]}</b></button>)}
      </div>
      <Message error={error} />
      <div className={r.layout}>
        <div className={r.tableWrap}>
          {visible.length === 0 ? <p className={s.empty}>{all.length === 0 ? 'Belum ada tindak lanjut. Tambahkan dari halaman task atau tombol di atas.' : 'Tidak ada tindak lanjut pada kelompok ini.'}</p> : <table className={r.table}>
            <thead><tr><th scope="col" style={{ width: '34%' }}>Perihal</th><th scope="col" style={{ width: '20%' }}>Pihak dihubungi</th><th scope="col" style={{ width: '16%' }}>Target</th><th scope="col" style={{ width: '30%' }}>Status</th></tr></thead>
            <tbody>{visible.map(row => {
              const due = String(row.data.due_date ?? ''), late = !closed(row.status) && due < now
              return <tr key={row.id} data-selected={row.id === selected || undefined}>
                <td><button className={r.rowButton} aria-pressed={row.id === selected} onClick={() => setSelected(row.id)}>{row.title}</button><span className={r.sub}>Task: {taskTitle(row)}</span></td>
                <td>{String(row.data.contact ?? '')}</td>
                <td><span className={r.chip} data-tone={late ? 'danger' : undefined}>{closed(row.status) ? due : dueText(due, now)}</span></td>
                <td><span className={r.chip}>{statusLabels[row.status] ?? row.status}</span></td>
              </tr>
            })}</tbody>
          </table>}
          <p className={r.note}>Pengingat otomatis dikirim ke PIC task sehari setelah target respons.</p>
        </div>

        <aside className={r.panel} aria-label="Tindak lanjut terpilih">
          {!current ? <p className={r.note}>Pilih satu tindak lanjut untuk melihat riwayat komunikasi dan mencatat respons.</p> : <>
            <div><h2>{current.title}</h2><p className={r.note}>Diminta {String(current.data.requested_on)} · target {String(current.data.due_date)} · {String(current.data.contact)}</p><Link href={`/office/tasks?task=${current.task_id}`}>Buka task: {taskTitle(current)}</Link></div>
            {editable(current) && !closed(current.status) && <div className={r.actions}>
              <button className={r.done} disabled={save.isPending} onClick={() => save.mutate({ row: current, data: { status: 'done' } })}>Sudah dibalas</button>
              <button className={s.secondary} disabled={save.isPending} onClick={() => save.mutate({ row: current, data: { due_date: addDays(String(current.data.due_date) < now ? now : String(current.data.due_date), 3) } })}>Tunda 3 hari</button>
            </div>}
            {editable(current) && closed(current.status) && <button className={s.secondary} disabled={save.isPending} onClick={() => save.mutate({ row: current, data: { status: 'waiting' } })}>Buka kembali</button>}
            <Communications key={current.id} api={api as Parameters<typeof Communications>[0]['api']} id={current.id} editable={editable(current)} />
          </>}
        </aside>
      </div>
    </>}
  </ToolsShell>
}
