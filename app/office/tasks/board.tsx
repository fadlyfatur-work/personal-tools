'use client'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RequireAccount, useOffice } from '@/app/office/ui/shell'
import { Modal, SidePanel, Skeleton, Spinner, Tabs, Toolbar, ui } from '@/app/office/ui'
import { createSaveQueue, flushBeforeClose, type SaveState } from './save-queue'

import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseBrowser } from '@/lib/supabaseBrowser'
import { canEdit, isOverdue, statusLabels } from '@/lib/office/domain'
import type { BoardCard } from '@/lib/office/server'
import { ActivityReport, Activities, Attachments, Editor, Followups, Message, displayTime, initial, today, useOfficeApi, type Api, type Detail, type Draft, type Member } from '../editors'
import s from '@/app/tools/tools.module.css'
import b from './board.module.css'

const STATUSES = ['todo', 'doing', 'waiting', 'done', 'cancelled'] as const
type Status = typeof STATUSES[number]
type Board = { context: { userId: string; name: string; role: string; workspaceId: string }; members: Member[]; cards: BoardCard[]; topic: string }
type Move = { id: string; status?: Status; assignee_id?: string; order?: string[]; confirm_incomplete?: boolean }
type Filters = { q: string; person: string; priority: string; overdue: boolean; cancelled: boolean; view: 'status' | 'person' }
type RequestError = Error & { code?: string }
const PAGE = 30
const priorityLabels: Record<string, string> = { high: 'Prioritas tinggi', normal: 'Normal', low: 'Prioritas rendah' }

export function TaskBoard() {
  return <BoardPage />
}

function readFilters(): Filters {
  const p = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
  return { q: p.get('q') ?? '', person: p.get('person') ?? '', priority: p.get('priority') ?? '', overdue: p.get('overdue') === '1', cancelled: p.get('cancelled') === '1', view: p.get('view') === 'person' ? 'person' : 'status' }
}
function writeUrl(filters: Filters, task: string | null) {
  const p = new URLSearchParams()
  if (filters.q) p.set('q', filters.q)
  if (filters.person) p.set('person', filters.person)
  if (filters.priority) p.set('priority', filters.priority)
  if (filters.overdue) p.set('overdue', '1')
  if (filters.cancelled) p.set('cancelled', '1')
  if (filters.view === 'person') p.set('view', 'person')
  if (task) p.set('task', task)
  const workspace = new URLSearchParams(window.location.search).get('workspace')
  if (workspace) p.set('workspace', workspace)
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${p.size ? `?${p}` : ''}`)
}
function sortCards(a: BoardCard, c: BoardCard) {
  return (a.position ?? Infinity) - (c.position ?? Infinity) || c.updated_at.localeCompare(a.updated_at)
}
// Stable avatar tint per person (6 slots in the stylesheet).
function hue(id: string | null) {
  let h = 0
  for (const ch of id ?? '') h = (h * 31 + ch.charCodeAt(0)) % 6
  return id ? h : undefined
}
function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || '?'
}
function dueInfo(card: BoardCard): { text: string; tone: 'danger' | 'warn' | 'muted' } | null {
  if (!card.due_date) return null
  const days = Math.round((Date.parse(card.due_date) - Date.parse(today())) / 86400000)
  const closed = card.status === 'done' || card.status === 'cancelled'
  const text = days < 0 ? `Lewat ${-days} hari` : days === 0 ? 'Hari ini' : days === 1 ? 'Besok' : days < 7 ? `${days} hari lagi` : new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(new Date(`${card.due_date}T00:00:00+07:00`))
  return { text, tone: closed ? 'muted' : days < 0 ? 'danger' : days <= 1 ? 'warn' : 'muted' }
}

function BoardPage() {
  const tools = useOffice()
  const api = useOfficeApi(tools.workspaceId)
  const qc = useQueryClient()
  const key = useMemo(() => ['board', tools.workspaceId], [tools.workspaceId])
  // Starts in parallel with the session bootstrap instead of waiting for it.
  const board = useQuery({ queryKey: key, queryFn: () => api<Board>('/api/office/board') })
  const [filters, setFilters] = useState<Filters>(readFilters)
  const [selected, setSelected] = useState<string | null>(() => typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('task'))
  const closePanel = useCallback(() => setSelected(null), [])
  const [reporting, setReporting] = useState(false)
  const [error, setError] = useState('')
  const [online, setOnline] = useState<{ id: string; name: string }[]>([])
  useEffect(() => { writeUrl(filters, selected) }, [filters, selected])

  const data = board.data
  const userId = data?.context.userId ?? ''
  const topic = data?.topic
  const userName = data?.context.name ?? ''
  useEffect(() => {
    if (!topic || !userId) return
    let supabase: SupabaseClient
    try { supabase = getSupabaseBrowser() as SupabaseClient } catch { return }
    const channel: RealtimeChannel = supabase.channel(topic, { config: { presence: { key: userId } } })
    channel
      .on('broadcast', { event: 'changed' }, ({ payload }: { payload?: { id?: string | null } }) => {
        void qc.invalidateQueries({ queryKey: key })
        if (payload?.id) void qc.invalidateQueries({ queryKey: ['task', tools.workspaceId, payload.id] })
      })
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<{ id: string; name: string }>()
        setOnline(Object.values(state).map(entries => entries[0]).filter(Boolean))
      })
      .subscribe((status: string) => { if (status === 'SUBSCRIBED') void channel.track({ id: userId, name: userName }) })
    return () => { void supabase.removeChannel(channel) }
  }, [topic, userId, userName, qc, key, tools.workspaceId])

  const move = useMutation({
    mutationFn: (m: Move) => api('/api/office/board', { method: 'POST', body: JSON.stringify(m) }),
    onMutate: async m => {
      setError('')
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<Board>(key)
      qc.setQueryData<Board>(key, current => current && {
        ...current,
        cards: current.cards.map(card => {
          const position = m.order ? m.order.indexOf(card.id) : -1
          if (card.id !== m.id && position < 0) return card
          return { ...card, ...(card.id === m.id && m.status ? { status: m.status } : {}), ...(card.id === m.id && m.assignee_id !== undefined ? { assignee_id: m.assignee_id || null } : {}), ...(position >= 0 ? { position: position + 1 } : {}) }
        }),
      })
      return { previous }
    },
    onError: (e: Error, m, context) => {
      qc.setQueryData(key, context?.previous)
      if ((e as RequestError).code === 'OFFICE_CHECKLIST_CONFIRM' && window.confirm('Checklist task ini belum selesai semua. Tetap tandai selesai? Keputusan ini dicatat di riwayat.')) move.mutate({ ...m, confirm_incomplete: true })
      else setError(e.message)
    },
    onSettled: (_data, _error, m) => {
      void qc.invalidateQueries({ queryKey: key })
      void qc.invalidateQueries({ queryKey: ['task', tools.workspaceId, m.id] })
    },
  })

  const create = useMutation({
    mutationFn: (input: { title: string; status: Status; assignee_id: string | null }) => api<{ id: string }>('/api/office/tasks', { method: 'POST', body: JSON.stringify({ action: 'save', data: { ...initial('tasks', userId), title: input.title, status: input.status, assignee_id: input.assignee_id, visibility: 'workspace' } }) }),
    onMutate: async input => {
      setError('')
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<Board>(key)
      const draft: BoardCard = { id: `tmp-${crypto.randomUUID()}`, owner_id: userId, visibility: 'workspace', title: input.title, status: input.status, revision: 1, updated_at: new Date().toISOString(), position: null, assignee_id: input.assignee_id, priority: 'normal', category: '', due_date: null, checklist_total: 0, checklist_done: 0, followups_open: 0 }
      qc.setQueryData<Board>(key, current => current && { ...current, cards: [draft, ...current.cards] })
      return { previous }
    },
    onError: (e: Error, _input, context) => { qc.setQueryData(key, context?.previous); setError(e.message) },
    onSettled: () => { void qc.invalidateQueries({ queryKey: key }) },
  })

  const prefetch = (id: string) => { void qc.prefetchQuery({ queryKey: ['task', tools.workspaceId, id], queryFn: () => api<Detail>(`/api/office/tasks/${id}?history=skip`) }) }

  const members = useMemo(() => data?.members ?? [], [data?.members])
  const nameOf = useMemo(() => new Map(members.map(m => [m.id, m.name])), [members])
  const cards = useMemo(() => [...(data?.cards ?? [])].sort(sortCards), [data?.cards])
  const visible = useMemo(() => {
    const q = filters.q.trim().toLowerCase()
    const person = filters.person === 'me' ? userId : filters.person
    return cards.filter(card =>
      (!q || `${card.title} ${card.category}`.toLowerCase().includes(q)) &&
      (!person || (person === 'none' ? !card.assignee_id : card.assignee_id === person)) &&
      (!filters.priority || card.priority === filters.priority) &&
      (!filters.overdue || isOverdue(card)))
  }, [cards, filters, userId])
  const workload = useMemo(() => members.map(member => {
    const own = cards.filter(card => card.assignee_id === member.id)
    return { ...member, doing: own.filter(c => c.status === 'doing').length, waiting: own.filter(c => c.status === 'waiting').length, todo: own.filter(c => c.status === 'todo').length, late: own.filter(c => isOverdue(c)).length }
  }), [cards, members])

  const role = data?.context.role ?? 'viewer'
  const writable = role !== 'viewer'
  const editable = (card: BoardCard) => !card.id.startsWith('tmp-') && canEdit({ userId, workspaceId: tools.workspaceId || data?.context.workspaceId || '', role }, { workspace_id: tools.workspaceId || data?.context.workspaceId || '', owner_id: card.owner_id, visibility: card.visibility })
  const statuses = STATUSES.filter(status => status !== 'cancelled' || filters.cancelled)
  const set = (patch: Partial<Filters>) => setFilters(previous => ({ ...previous, ...patch }))

  function drop(id: string, status: Status, assignee: string | null | undefined, beforeId: string | null) {
    const card = cards.find(c => c.id === id)
    if (!card || !editable(card) || beforeId === id) return
    const cell = visible.filter(c => c.id !== id && c.status === status && (assignee === undefined || (c.assignee_id ?? null) === assignee)).map(c => c.id)
    const at = beforeId ? cell.indexOf(beforeId) : -1
    cell.splice(at < 0 ? cell.length : at, 0, id)
    const changed = card.status !== status || (assignee !== undefined && (card.assignee_id ?? null) !== assignee)
    const reordered = cell.join() !== visible.filter(c => c.status === status && (assignee === undefined || (c.assignee_id ?? null) === assignee)).map(c => c.id).join()
    if (!changed && !reordered) return
    move.mutate({ id, ...(card.status !== status ? { status } : {}), ...(assignee !== undefined && (card.assignee_id ?? null) !== assignee ? { assignee_id: assignee ?? '' } : {}), order: cell.filter(x => !x.startsWith('tmp-')) })
  }

  const cellProps = { writable, editable, nameOf, onOpen: setSelected, onPrefetch: prefetch, onDrop: drop, onMove: (id: string, status: Status) => move.mutate({ id, status }), onCreate: (title: string, status: Status, assignee: string | null | undefined) => create.mutate({ title, status, assignee_id: assignee === undefined ? userId : assignee }) }

  return <RequireAccount feature="Papan tugas"><Toolbar title="Papan tugas"/><div className={b.split}><div className={`${ui.page} ${b.area}`}>
    {board.isPending ? <p role="status" className={b.loading}>Memuat papan…</p> : board.isError ? <><Message error={board.error.message} /><button className={s.secondary} onClick={() => void board.refetch()}>Coba lagi</button></> : <>
      <div className={b.toolbar}>
        <label className={b.search}><span className={b.sr}>Cari task</span><input className={s.input} type="search" placeholder="Cari judul atau kategori" value={filters.q} onChange={e => set({ q: e.target.value })} /></label>
        <select className={s.input} aria-label="Filter prioritas" value={filters.priority} onChange={e => set({ priority: e.target.value })}><option value="">Semua prioritas</option><option value="high">Tinggi</option><option value="normal">Normal</option><option value="low">Rendah</option></select>
        <label className={b.toggle}><input type="checkbox" checked={filters.overdue} onChange={e => set({ overdue: e.target.checked })} />Terlambat</label>
        <label className={b.toggle}><input type="checkbox" checked={filters.cancelled} onChange={e => set({ cancelled: e.target.checked })} />Kolom dibatalkan</label>
        <div className={b.segmented} role="group" aria-label="Tampilan papan">
          <button aria-pressed={filters.view === 'status'} onClick={() => set({ view: 'status' })}>Per status</button>
          <button aria-pressed={filters.view === 'person'} onClick={() => set({ view: 'person' })}>Per personil</button>
        </div>
        <button type="button" className={ui.ghost} onClick={() => setReporting(true)}>Laporan</button>
        {writable && <button className={s.button} onClick={() => setSelected('new')}>Buat task lengkap</button>}
      </div>

      <div className={b.people} role="group" aria-label="Filter per personil dan beban kerja">
        <button className={b.person} aria-pressed={!filters.person} onClick={() => set({ person: '' })}>Semua</button>
        <button className={b.person} aria-pressed={filters.person === 'me'} onClick={() => set({ person: filters.person === 'me' ? '' : 'me' })}>Tugas saya</button>
        {workload.map(member => <button key={member.id} className={b.person} aria-pressed={filters.person === member.id} onClick={() => set({ person: filters.person === member.id ? '' : member.id })} title={`${member.name}: ${member.todo} belum mulai, ${member.doing} berjalan, ${member.waiting} menunggu, ${member.late} terlambat`}>
          <span className={b.avatar} data-hue={hue(member.id)} aria-hidden="true">{initials(member.name)}{online.some(o => o.id === member.id) && <span className={b.dot} />}</span>
          <span>{member.name}</span>
          <span className={b.counts}>{member.doing} jalan · {member.waiting} tunggu{member.late > 0 && <strong className={b.late}> · {member.late} telat</strong>}</span>
        </button>)}
        <button className={b.person} aria-pressed={filters.person === 'none'} onClick={() => set({ person: filters.person === 'none' ? '' : 'none' })}>Tanpa PIC</button>
        {online.length > 0 && <span className={b.online}>{online.length} online sekarang</span>}
      </div>

      <Message error={error} />
      {visible.length === 0 && cards.length > 0 && <p className={s.empty}>Tidak ada task yang cocok dengan filter. <button className={b.linkButton} onClick={() => setFilters({ ...filters, q: '', person: '', priority: '', overdue: false })}>Hapus filter</button></p>}

      {filters.view === 'status'
        ? <div className={b.columns} style={{ '--cols': statuses.length } as CSSProperties}>
            {statuses.map(status => <Cell key={status} {...cellProps} status={status} cards={visible.filter(c => c.status === status)} heading={statusLabels[status]} />)}
          </div>
        : <div className={b.lanes}>
            {[...members.map(m => ({ id: m.id as string | null, name: m.name })), { id: null, name: 'Belum ditetapkan' }].map(lane => {
              const laneCards = visible.filter(c => (c.assignee_id ?? null) === lane.id)
              if (lane.id === null && laneCards.length === 0) return null
              return <section key={lane.id ?? 'none'} className={b.lane} aria-label={`Task ${lane.name}`}>
                <h2 className={b.laneTitle}><span className={b.avatar} data-hue={hue(lane.id)} aria-hidden="true">{initials(lane.name)}</span>{lane.name}<span className={b.count}>{laneCards.length}</span></h2>
                <div className={b.columns} style={{ '--cols': statuses.length } as CSSProperties}>
                  {statuses.map(status => <Cell key={status} {...cellProps} status={status} assignee={lane.id} cards={laneCards.filter(c => c.status === status)} heading={statusLabels[status]} compact />)}
                </div>
              </section>
            })}
          </div>}
    </>}
  </div>{selected && data && <TaskDrawer key={selected} id={selected} api={api} workspaceId={tools.workspaceId} board={data} onSelect={setSelected} onClose={closePanel} />}</div><Modal title="Laporan aktivitas" open={reporting} wide onClose={() => setReporting(false)}>{reporting && <ActivityReport />}</Modal></RequireAccount>
}

type CellProps = {
  status: Status; assignee?: string | null; cards: BoardCard[]; heading: string; compact?: boolean; writable: boolean
  editable: (card: BoardCard) => boolean; nameOf: Map<string, string>
  onOpen: (id: string) => void; onPrefetch: (id: string) => void; onMove: (id: string, status: Status) => void
  onDrop: (id: string, status: Status, assignee: string | null | undefined, beforeId: string | null) => void
  onCreate: (title: string, status: Status, assignee: string | null | undefined) => void
}
function Cell({ status, assignee, cards, heading, compact, writable, editable, nameOf, onOpen, onPrefetch, onMove, onDrop, onCreate }: CellProps) {
  const [limit, setLimit] = useState(PAGE), [over, setOver] = useState(false), [title, setTitle] = useState('')
  function handleDrop(event: DragEvent, beforeId: string | null) {
    event.preventDefault(); event.stopPropagation(); setOver(false)
    const id = event.dataTransfer.getData('text/x-office-task')
    if (id) onDrop(id, status, assignee, beforeId)
  }
  function add(event: FormEvent) {
    event.preventDefault()
    const value = title.trim()
    if (!value) return
    onCreate(value.slice(0, 200), status, assignee)
    setTitle('')
  }
  return <section className={`${b.column} ${over ? b.over : ''}`} aria-label={`${heading}, ${cards.length} task`}
    onDragOver={e => { if (e.dataTransfer.types.includes('text/x-office-task')) { e.preventDefault(); setOver(true) } }}
    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }}
    onDrop={e => handleDrop(e, null)}>
    <h3 className={b.columnTitle} data-status={status}>{heading}<span className={b.count}>{cards.length}</span></h3>
    {writable && status !== 'cancelled' && <form onSubmit={add} className={b.quickAdd}>
      <input className={b.quickInput} value={title} maxLength={200} onChange={e => setTitle(e.target.value)} placeholder="+ Tambah task" aria-label={`Tambah task ke ${heading}${assignee ? ` untuk ${nameOf.get(assignee) ?? 'anggota'}` : ''}. Terlihat seluruh workspace.`} />
    </form>}
    <ol className={b.cards}>
      {cards.slice(0, limit).map(card => <CardItem key={card.id} card={card} compact={compact} editable={editable(card)} assigneeName={card.assignee_id ? nameOf.get(card.assignee_id) ?? 'Anggota' : null} onOpen={onOpen} onPrefetch={onPrefetch} onMove={onMove} onDropBefore={e => handleDrop(e, card.id)} />)}
    </ol>
    {cards.length > limit && <button className={b.more} onClick={() => setLimit(limit + PAGE)}>Tampilkan {Math.min(PAGE, cards.length - limit)} lagi</button>}
  </section>
}

function CardItem({ card, compact, editable, assigneeName, onOpen, onPrefetch, onMove, onDropBefore }: { card: BoardCard; compact?: boolean; editable: boolean; assigneeName: string | null; onOpen: (id: string) => void; onPrefetch: (id: string) => void; onMove: (id: string, status: Status) => void; onDropBefore: (event: DragEvent) => void }) {
  const pending = card.id.startsWith('tmp-')
  const due = dueInfo(card)
  return <li className={`${b.card} ${pending ? b.pending : ''}`} data-priority={card.priority} draggable={editable}
    onDragStart={e => { e.dataTransfer.setData('text/x-office-task', card.id); e.dataTransfer.effectAllowed = 'move' }}
    onDragOver={e => { if (e.dataTransfer.types.includes('text/x-office-task')) e.preventDefault() }}
    onDrop={onDropBefore}
    onPointerEnter={() => { if (!pending) onPrefetch(card.id) }}>
    <button className={b.cardTitle} disabled={pending} onClick={() => onOpen(card.id)} onFocus={() => { if (!pending) onPrefetch(card.id) }}>{card.title}</button>
    <div className={b.chips}>
      {card.priority !== 'normal' && <span className={b.chip} data-tone={card.priority === 'high' ? 'danger' : 'muted'}>{priorityLabels[card.priority]}</span>}
      {due && <span className={b.chip} data-tone={due.tone}>{due.text}</span>}
      {card.checklist_total > 0 && <span className={b.chip} data-tone={card.checklist_done === card.checklist_total ? 'success' : 'muted'}>Checklist {card.checklist_done}/{card.checklist_total}</span>}
      {card.followups_open > 0 && <span className={b.chip} data-tone="warn">{card.followups_open} tindak lanjut</span>}
      {!compact && card.category && <span className={b.chip}>{card.category}</span>}
      {card.visibility === 'private' && <span className={b.chip}>Pribadi</span>}
    </div>
    {card.checklist_total > 0 && <div className={b.bar} aria-hidden="true"><div style={{ width: `${Math.round(card.checklist_done / card.checklist_total * 100)}%` }} data-complete={card.checklist_done === card.checklist_total || undefined} /></div>}
    <div className={b.cardFooter}>
      {!compact && (assigneeName ? <span className={b.assignee}><span className={b.avatar} data-hue={hue(card.assignee_id)} aria-hidden="true">{initials(assigneeName)}</span>{assigneeName}</span> : <span className={b.assignee}>Tanpa PIC</span>)}
      {editable && <select className={b.moveSelect} aria-label={`Pindahkan ${card.title}`} value={card.status} onChange={e => onMove(card.id, e.target.value as Status)}>
        {STATUSES.map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}
      </select>}
    </div>
  </li>
}

type Tab = 'detail' | 'activities' | 'followups' | 'attachments' | 'history'
function TaskDrawer({ id, api, workspaceId, board, onSelect, onClose }: { id: string; api: Api; workspaceId: string; board: Board; onSelect: (id: string) => void; onClose: () => void }) {
  const qc = useQueryClient()
  const isNew = id === 'new'
  const taskKey = ['task', workspaceId, id]
  const detail = useQuery({ queryKey: taskKey, queryFn: () => api<Detail>(`/api/office/tasks/${id}?history=skip`), enabled: !isNew, retry: false })
  const [tab, setTab] = useState<Tab>('detail')
  const [closeError, setCloseError] = useState('')
  const flush = useRef<() => Promise<void>>(async () => {})
  // An unknown or inaccessible ?task= id closes the panel instead of showing an error.
  useEffect(() => { if (detail.isError && (detail.error as RequestError).code !== 'OFFICE_CONFLICT') onClose() }, [detail.isError, detail.error, onClose])
  const refresh = async () => {
    await qc.refetchQueries({ queryKey: taskKey })
    void qc.invalidateQueries({ queryKey: ['board', workspaceId] })
  }
  async function close() {
    setCloseError('')
    try { await flush.current(); onClose() }
    catch (e) { setCloseError(`${(e as Error).message} Perubahan belum tersimpan; panel tetap terbuka.`) }
  }
  const record = detail.data?.record
  const editable = isNew ? board.context.role !== 'viewer' : detail.data?.can_edit ?? false
  const tabs = [
    { id: 'detail', label: 'Detail' },
    { id: 'activities', label: `Aktivitas${detail.data ? ` (${detail.data.activities.length})` : ''}` },
    { id: 'followups', label: `Tindak lanjut${detail.data ? ` (${detail.data.followups.length})` : ''}` },
    { id: 'attachments', label: `Lampiran${detail.data ? ` (${detail.data.attachments.length})` : ''}` },
    { id: 'history', label: 'Riwayat' },
  ]
  return <SidePanel title={isNew ? 'Task baru' : record?.title ?? 'Memuat task…'} open onClose={() => void close()}>
    {record && <p className={ui.muted}>{statusLabels[record.status]} · Diperbarui {displayTime(record.updated_at)}{!editable && ' · Hanya dapat dibaca'}</p>}
    {closeError && <p className={ui.error} role="alert">{closeError}</p>}
    {!isNew && <Tabs tabs={tabs} value={tab} onChange={next => setTab(next as Tab)} />}
    {!isNew && !detail.data && <Skeleton rows={5} />}
    {(isNew || (detail.data && tab === 'detail')) && <DetailForm key={id} api={api} board={board} detail={isNew ? null : detail.data!} editable={editable} flushRef={flush} onSaved={async saved => {
      qc.setQueryData(['task', workspaceId, saved.record.id], saved)
      void qc.invalidateQueries({ queryKey: ['board', workspaceId] })
      if (isNew) onSelect(saved.record.id)
    }} onReload={refresh} />}
    {detail.data && record && tab === 'activities' && <Activities api={api} workspaceId={workspaceId} task={record} rows={detail.data.activities} editable={editable} refresh={refresh} />}
    {detail.data && record && tab === 'followups' && <Followups api={api} task={record} rows={detail.data.followups} editable={editable} refresh={refresh} />}
    {detail.data && tab === 'attachments' && <Attachments api={api} workspaceId={workspaceId} kind="tasks" id={id} rows={detail.data.attachments} editable={editable} refresh={refresh} />}
    {detail.data && tab === 'history' && <History api={api} workspaceId={workspaceId} id={id} />}
  </SidePanel>
}

const savedLabel = (at: Date) => `Tersimpan otomatis · ${at.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`

function DetailForm({ api, board, detail, editable, flushRef, onSaved, onReload }: { api: Api; board: Board; detail: Detail | null; editable: boolean; flushRef: { current: () => Promise<void> }; onSaved: (saved: Detail) => Promise<void>; onReload: () => Promise<void> }) {
  const [draft, setDraft] = useState<Draft>(() => detail ? { ...detail.record.data } : { ...initial('tasks', board.context.userId), visibility: 'workspace' })
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [saveState, setSaveState] = useState<SaveState>('idle'), [savedAt, setSavedAt] = useState<Date | null>(null)
  const record = detail?.record
  const [committedStatus, setCommittedStatus] = useState(record?.status)
  // Text and simple fields autosave as one patch on blur or close; status stays an explicit action.
  const [queue] = useState(() => record ? createSaveQueue(async (patch, revision) => {
    const saved = await api<{ revision: number }>(`/api/office/tasks/${record.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'save', revision, data: patch.data as Draft }) })
    return { revision: saved.revision }
  }, record.revision) : null)
  useEffect(() => queue?.onState(state => { setSaveState(state); if (state === 'saved') { setSavedAt(new Date()); void onReload() } }), [queue, onReload])
  const statusChanged = Boolean(record) && draft.status !== committedStatus
  useEffect(() => { flushRef.current = () => flushBeforeClose(queue, statusChanged, () => window.confirm('Perubahan status dan isian sesudahnya belum disimpan. Tutup dan buang perubahan itu?')) }, [flushRef, queue, statusChanged])
  function change(next: Draft) { setDraft(next); if (next.status === committedStatus) queue?.set('data', next) }
  function autosave() { if (queue && !statusChanged && queue.pending()) void queue.flush().catch(e => setError((e as Error).message)) }
  async function run(body: object) {
    setBusy(true); setError('')
    try {
      const saved = await api<{ id: string }>(`/api/office/tasks${record ? `/${record.id}` : ''}`, { method: record ? 'PATCH' : 'POST', body: JSON.stringify(body) })
      const next = await api<Detail>(`/api/office/tasks/${saved.id}?history=skip`)
      queue?.reset(next.record.revision); setCommittedStatus(next.record.status); setDraft({ ...next.record.data })
      await onSaved(next)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const checklist = (draft.checklist ?? []) as { done: boolean }[]
  return <form className={b.panelForm} onBlur={autosave} onSubmit={e => { e.preventDefault(); void run({ action: 'save', revision: queue?.revision() ?? record?.revision, data: draft }) }}>
    {record && editable && <p className={ui.muted} role="status" aria-live="polite">{saveState === 'saving' ? <><Spinner label="Menyimpan" /> Menyimpan…</> : saveState === 'saved' && savedAt ? savedLabel(savedAt) : saveState === 'error' ? 'Belum tersimpan.' : ' '}</p>}
    <Message error={error} />
    {saveState === 'conflict' && record && <div className={b.conflict}>
      <p className={ui.error} role="alert">Task ini baru diubah orang lain. Isian Anda belum tersimpan.</p>
      <button type="button" className={ui.secondary} onClick={() => void api<Detail>(`/api/office/tasks/${record.id}?history=skip`).then(latest => { queue?.reset(latest.record.revision); setDraft({ ...latest.record.data }); setSaveState('idle'); void onSaved(latest) }).catch(e => setError((e as Error).message))}>Pakai versi terbaru</button>
      <button type="button" className={ui.button} onClick={() => void api<Detail>(`/api/office/tasks/${record.id}?history=skip`).then(latest => { queue?.reset(latest.record.revision); queue?.set('data', draft); return queue?.flush() }).catch(e => setError((e as Error).message))}>Simpan isian saya</button>
    </div>}
    {editable && record && ['done', 'cancelled'].includes(record.status) && <button type="button" className={ui.secondary} disabled={busy} onClick={() => void run({ action: 'reopen', revision: queue?.revision() ?? record.revision, data: {} })}>Buka kembali task</button>}
    <fieldset className={b.fieldset} disabled={busy || !editable}>
      <Editor kind="tasks" data={draft} setData={change} members={board.members} />
      {draft.status === 'done' && checklist.some(item => !item.done) && <label className={b.toggle}><input type="checkbox" checked={draft.confirm_incomplete === true} onChange={e => setDraft({ ...draft, confirm_incomplete: e.target.checked })} />Saya menyelesaikan task meski masih ada checklist terbuka. Keputusan ini dicatat.</label>}
      {editable && !record && <button className={ui.button} type="submit">{busy ? 'Menyimpan…' : 'Simpan task'}</button>}
      {editable && statusChanged && <button className={ui.button} type="submit">{busy ? 'Menyimpan…' : `Simpan status: ${statusLabels[String(draft.status)] ?? draft.status}`}</button>}
    </fieldset>
  </form>
}

function History({ api, workspaceId, id }: { api: Api; workspaceId: string; id: string }) {
  const [offset, setOffset] = useState(0)
  const history = useQuery({ queryKey: ['task-history', workspaceId, id, offset], queryFn: async () => (await api<Detail>(`/api/office/tasks/${id}?offset=${offset}`)).history })
  if (history.isError) return <Message error={history.error.message} />
  if (!history.data) return <p role="status">Memuat riwayat…</p>
  return <section>
    <ol className={b.history}>{history.data.map(event => <li key={event.id}><strong>Revisi {event.revision}</strong> <span className={b.meta}>{displayTime(event.created_at)}</span><p>{event.snapshot.title}: {statusLabels[event.snapshot.status] ?? event.snapshot.status}</p></li>)}</ol>
    <div className={b.pager}>
      <button className={s.secondary} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 100))}>Versi lebih baru</button>
      <button className={s.secondary} disabled={history.data.length < 100} onClick={() => setOffset(offset + 100)}>Versi lebih lama</button>
    </div>
  </section>
}
