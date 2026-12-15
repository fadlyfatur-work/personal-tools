'use client'
import { useMemo, useState } from 'react'
import { QueryClient, QueryClientProvider, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { ToolsShell } from '@/app/tools/components/tools-shell'
import { useTools } from '@/lib/tools/client'
import type { OfficeRecord } from '@/lib/office/domain'
import { Message, displayTime, type Detail, type Member, useOfficeApi } from '../workspace'
import { useDebounced } from '../use-debounced'
import s from '@/app/tools/tools.module.css'
import m from './meetings.module.css'

type ActionItem = { id: string; title: string; assignee_id: string | null; due_date: string | null }
const PAGE = 50
const field = (data: Record<string, unknown>, key: string) => String(data[key] ?? '').trim()
const monthLabel = (iso: string) => new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date(iso))
const shortDate = (iso: string) => new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(iso))
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || '?'

export function MeetingNotes() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30000, retry: 1 } } }))
  return <QueryClientProvider client={client}><MeetingsPage /></QueryClientProvider>
}

function MeetingsPage() {
  const tools = useTools()
  const api = useOfficeApi(tools.workspaceId)
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const search = useDebounced(q.trim(), 300)
  const [selected, setSelected] = useState<string | null>(() => typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('meeting'))
  const [error, setError] = useState('')
  const ws = tools.workspaceId

  const list = useInfiniteQuery({
    queryKey: ['meetings', ws, search],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api<OfficeRecord[]>(`/api/office/meetings?offset=${pageParam}&q=${encodeURIComponent(search)}`),
    getNextPageParam: (last, all) => last.length >= PAGE ? all.length * PAGE : undefined,
  })
  const members = useQuery({ queryKey: ['members', ws], queryFn: () => api<Member[]>('/api/office/members') })
  const detail = useQuery({ queryKey: ['meeting', ws, selected], queryFn: () => api<Detail>(`/api/office/meetings/${selected}?history=skip`), enabled: !!selected })

  const groups = useMemo(() => {
    const rows = [...(list.data?.pages.flat() ?? [])].sort((a, b) => field(b.data, 'held_at').localeCompare(field(a.data, 'held_at')))
    const map = new Map<string, OfficeRecord[]>()
    for (const row of rows) { const key = field(row.data, 'held_at') ? monthLabel(field(row.data, 'held_at')) : 'Tanpa tanggal'; map.set(key, [...(map.get(key) ?? []), row]) }
    return [...map.entries()]
  }, [list.data])
  const names = useMemo(() => new Map((members.data ?? []).map(person => [person.id, person.name])), [members.data])

  const run = useMutation({
    mutationFn: (body: { action: string; revision: number; data: Record<string, unknown> }) => api(`/api/office/meetings/${selected}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onMutate: () => setError(''),
    onError: (e: Error) => setError(e.message),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['meeting', ws, selected] })
      void qc.invalidateQueries({ queryKey: ['meetings', ws] })
      void qc.invalidateQueries({ queryKey: ['board', ws] })
    },
  })
  async function download(id: string) {
    setError('')
    try {
      const response = await fetch(`/api/office/export?meeting=${id}`, { headers: { 'x-tools-workspace': ws }, cache: 'no-store' })
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? 'Unduhan gagal.')
      const url = URL.createObjectURL(await response.blob())
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'notulensi.docx'; anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) { setError((e as Error).message) }
  }
  function choose(id: string) {
    setSelected(id)
    const p = new URLSearchParams(window.location.search); p.set('meeting', id)
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?${p}`)
  }

  const writable = tools.context?.role !== 'viewer'
  const record = detail.data?.record
  const data = record?.data ?? {}
  const final = record?.status === 'final'
  const editable = detail.data?.can_edit ?? false
  const items = ((data.action_items ?? []) as ActionItem[])
  const taskOf = (id: string) => detail.data?.action_items.find(row => row.id === id)?.task_id

  return <ToolsShell title="Rapat" description="Simpan keputusan rapat dan ubah action item menjadi task di papan." section="office" tools={tools}>
    <div className={m.layout}>
      <section className={m.list} aria-label="Daftar rapat">
        <div className={m.listHead}>
          <label className={m.search}><span className={m.sr}>Cari rapat</span><input className={s.input} type="search" placeholder="Cari agenda atau peserta" value={q} onChange={e => setQ(e.target.value)} /></label>
          {writable && <Link className={s.button} href="/office/meetings?view=list">Notulensi baru</Link>}
        </div>
        {list.isPending ? <p role="status">Memuat rapat…</p> : list.isError ? <><Message error={list.error.message} /><button className={s.secondary} onClick={() => void list.refetch()}>Coba lagi</button></> : groups.length === 0 ? <p className={s.empty}>{search ? 'Tidak ada rapat yang cocok.' : 'Belum ada notulensi. Buat yang pertama.'}</p> : groups.map(([month, rows]) => <div key={month}>
          <h2 className={m.month}>{month}</h2>
          <ul className={m.items}>{rows.map(row => <li key={row.id}><button className={m.item} aria-pressed={row.id === selected} onClick={() => choose(row.id)}>
            <strong>{row.title}</strong>
            <span>{field(row.data, 'held_at') ? shortDate(field(row.data, 'held_at')) : '-'} · <span data-draft={row.status !== 'final' || undefined}>{row.status === 'final' ? 'Final' : 'Draft'}</span>{((row.data.action_items as unknown[] | undefined)?.length ?? 0) > 0 && ` · ${(row.data.action_items as unknown[]).length} action item`}</span>
          </button></li>)}</ul>
        </div>)}
        {list.hasNextPage && <button className={s.secondary} disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{list.isFetchingNextPage ? 'Memuat…' : 'Tampilkan lebih banyak'}</button>}
      </section>

      <article className={m.doc} aria-label="Notulensi">
        <Message error={error} />
        {!selected ? <p className={m.hint}>Pilih rapat dari daftar untuk membaca notulensinya.</p> : detail.isError ? <><Message error={detail.error.message} /><button className={s.secondary} onClick={() => void detail.refetch()}>Coba lagi</button></> : !record ? <p role="status">Memuat notulensi…</p> : <>
          <header className={m.docHead}>
            <div>
              <div className={m.badges}><span className={m.badge} data-tone={final ? 'success' : 'warn'}>{final ? 'Final' : 'Draft'}</span><span className={m.badge}>{record.visibility === 'private' ? 'Pribadi' : 'Workspace'}</span></div>
              <h2>{record.title}</h2>
              <p className={m.when}>{displayTime(field(data, 'held_at'))}{field(data, 'location') && ` · ${field(data, 'location')}`}</p>
            </div>
            <div className={m.docActions}>
              <button className={s.secondary} onClick={() => void download(record.id)}>Ekspor DOCX</button>
              {editable && !final && <Link className={s.secondary} href={`/office/meetings?view=list&meeting=${record.id}`}>Sunting</Link>}
              {editable && !final && <button className={s.button} disabled={run.isPending} onClick={() => { if (window.confirm('Finalkan notulensi? Setelah final, perubahan perlu membuka revisi rapat.')) run.mutate({ action: 'save', revision: record.revision, data: { ...data, status: 'final' } }) }}>Finalkan</button>}
              {editable && final && <button className={s.secondary} disabled={run.isPending} onClick={() => run.mutate({ action: 'reopen', revision: record.revision, data: {} })}>Buat revisi rapat</button>}
            </div>
          </header>

          <dl className={m.meta}>
            <div><dt>Pimpinan</dt><dd>{field(data, 'chair') || '-'}</dd></div>
            <div><dt>Notulis</dt><dd>{field(data, 'note_taker') || '-'}</dd></div>
            <div><dt>Peserta</dt><dd className={m.plain}>{field(data, 'participants') || '-'}</dd></div>
          </dl>

          {(['agenda', 'discussion', 'decisions', 'summary'] as const).map(key => field(data, key) && <section key={key} className={m.section}><h3>{({ agenda: 'Agenda', discussion: 'Pembahasan', decisions: 'Keputusan', summary: 'Ringkasan' })[key]}</h3><p className={m.plain}>{field(data, key)}</p></section>)}

          <section className={m.section}>
            <h3>Action item</h3>
            {items.length === 0 ? <p className={m.hint}>Tidak ada action item pada rapat ini.</p> : <div className={m.tableWrap}><table className={m.table}>
              <thead><tr><th scope="col">Pekerjaan</th><th scope="col">PIC</th><th scope="col">Tenggat</th><th scope="col">Di papan</th></tr></thead>
              <tbody>{items.map(item => { const taskId = taskOf(item.id); return <tr key={item.id}>
                <td>{item.title}</td>
                <td>{item.assignee_id ? <span className={m.pic}><span className={m.avatar} aria-hidden="true">{initials(names.get(item.assignee_id) ?? '?')}</span>{names.get(item.assignee_id) ?? 'Anggota'}</span> : <span className={m.hint}>Belum ditetapkan</span>}</td>
                <td>{item.due_date ?? '-'}</td>
                <td>{taskId ? <Link href={`/office/tasks?task=${taskId}`}>Buka task</Link> : editable ? <button className={s.secondary} disabled={run.isPending} onClick={() => run.mutate({ action: 'convert', revision: record.revision, data: { action_item_id: item.id } })}>Jadikan task</button> : <span className={m.hint}>Belum jadi task</span>}</td>
              </tr> })}</tbody>
            </table></div>}
            <p className={m.hint}>Mengubah action item menjadi task bersifat satu kali: mengulang akan membuka task yang sama.</p>
          </section>
        </>}
      </article>
    </div>
  </ToolsShell>
}
