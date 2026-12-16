'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { RequireAccount, useOffice } from '@/app/office/ui/shell'
import { EmptyState, Modal, SearchBox, SidePanel, Skeleton, Tabs, Toolbar, ui } from '@/app/office/ui'
import { canEdit, statusLabels, type OfficeRecord } from '@/lib/office/domain'
import { Communications, Message, OfficeEditor, today, useOfficeApi } from '../editors'
import ed from '../editors.module.css'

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
function setParam(id: string | null) {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set('followup', id); else url.searchParams.delete('followup')
  window.history.replaceState(null, '', url)
}

export function FollowupRadar() {
  return <RequireAccount feature="Tindak lanjut"><RadarPage /></RequireAccount>
}

function RadarPage() {
  const tools = useOffice()
  const api = useOfficeApi(tools.workspaceId)
  const qc = useQueryClient()
  const rowsKey = useMemo(() => ['followups', tools.workspaceId], [tools.workspaceId])
  // Board supplies task titles and the viewer's role in one request, in parallel with the list.
  const rows = useQuery({ queryKey: rowsKey, queryFn: () => api<OfficeRecord[]>('/api/office/followups') })
  const board = useQuery({ queryKey: ['board', tools.workspaceId], queryFn: () => api<Board>('/api/office/board') })
  const [tab, setTab] = useState<Tab>('late')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(() => typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('followup'))
  const [editing, setEditing] = useState(false), [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const now = today()
  const open = (id: string | null) => { setSelected(id); setEditing(false); setParam(id) }
  const close = useCallback(() => { setSelected(null); setEditing(false); setParam(null) }, [])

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
  // A ?followup= id that is not in this list just clears itself.
  useEffect(() => { if (rows.data && selected && !current) setParam(null) }, [rows.data, selected, current])
  const actor = { userId: board.data?.context.userId ?? '', workspaceId: tools.workspaceId || board.data?.context.workspaceId || '', role: board.data?.context.role ?? 'viewer' }
  const editable = (row: OfficeRecord) => canEdit(actor, row)
  const taskTitle = (row: OfficeRecord) => (row.task_id && titles.get(row.task_id)) || 'Task terkait'
  const writable = actor.role !== 'viewer'

  return <>
    <Toolbar title="Tindak lanjut">
      <SearchBox label="Cari perihal atau pihak" value={query} onChange={setQuery} />
      {writable && <button type="button" className={ui.button} onClick={() => setAdding(true)}>Tambah tindak lanjut</button>}
    </Toolbar>
    <div className={ed.split}>
      <div className={ed.main}>
        <Tabs tabs={TABS.map(([id, label]) => ({ id, label: `${label} ${counts[id]}` }))} value={tab} onChange={next => setTab(next as Tab)} />
        <div className={ui.page}><Message error={error} /></div>
        {rows.isPending ? <Skeleton rows={6} /> : rows.isError ? <div className={ui.page}><Message error={rows.error.message} /><button className={ui.secondary} onClick={() => void rows.refetch()}>Coba lagi</button></div>
          : visible.length === 0 ? <EmptyState title={all.length === 0 ? 'Belum ada tindak lanjut. Catat pihak yang perlu dihubungi untuk sebuah task.' : 'Tidak ada tindak lanjut pada kelompok ini.'} action={all.length === 0 && writable ? <button type="button" className={ui.button} onClick={() => setAdding(true)}>Tambah tindak lanjut</button> : undefined} />
          : visible.map(row => {
            const due = String(row.data.due_date ?? ''), late = !closed(row.status) && due < now
            return <button key={row.id} type="button" className={`${ui.row} ${ed.listRow}`} aria-current={row.id === selected || undefined} onClick={() => open(row.id)}>
              <span className={ed.rowMain}><strong>{row.title}</strong><small>{String(row.data.contact ?? '')} · {taskTitle(row)}</small></span>
              <span className={ed.chip} data-tone={late ? 'danger' : undefined}>{closed(row.status) ? statusLabels[row.status] ?? row.status : dueText(due, now)}</span>
            </button>
          })}
      </div>
      <SidePanel title={current?.title ?? 'Tindak lanjut'} open={Boolean(current)} onClose={close}>
        {current && (editing ? <OfficeEditor key={current.id} kind="followups" id={current.id} onClose={() => setEditing(false)} /> : <>
          <p className={ui.muted}>{String(current.data.contact)} · diminta {String(current.data.requested_on)} · target {String(current.data.due_date)} · {statusLabels[current.status] ?? current.status}</p>
          {current.task_id && <Link href={`/office/tasks?task=${current.task_id}`}>Buka task: {taskTitle(current)}</Link>}
          {String(current.data.result ?? '') && <p className={ed.plain}>{String(current.data.result)}</p>}
          {editable(current) && <div className={ed.actions}>
            {!closed(current.status) && <button type="button" className={ui.button} disabled={save.isPending} onClick={() => save.mutate({ row: current, data: { status: 'done' } })}>Sudah dibalas</button>}
            {!closed(current.status) && <button type="button" className={ui.secondary} disabled={save.isPending} onClick={() => save.mutate({ row: current, data: { due_date: addDays(String(current.data.due_date) < now ? now : String(current.data.due_date), 3) } })}>Tunda 3 hari</button>}
            {closed(current.status) && <button type="button" className={ui.secondary} disabled={save.isPending} onClick={() => save.mutate({ row: current, data: { status: 'waiting' } })}>Buka kembali</button>}
            <button type="button" className={ui.ghost} onClick={() => setEditing(true)}>Sunting</button>
          </div>}
          <Communications key={current.id} api={api} id={current.id} editable={editable(current)} />
          <p className={ed.caption}>Pengingat otomatis dikirim ke PIC task sehari setelah target respons.</p>
        </>)}
      </SidePanel>
    </div>
    <Modal title="Tambah tindak lanjut" open={adding} onClose={() => setAdding(false)}>
      {adding && <OfficeEditor kind="followups" onClose={saved => { setAdding(false); if (saved?.id) open(saved.id) }} />}
    </Modal>
  </>
}
