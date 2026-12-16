'use client'
import { useCallback, useMemo, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { RequireAccount, useOffice } from '@/app/office/ui/shell'
import { EmptyState, Modal, SearchBox, Skeleton, Tabs, Toolbar, ui } from '@/app/office/ui'
import type { OfficeRecord } from '@/lib/office/domain'
import { Message, OfficeEditor, displayTime, useOfficeApi, type Detail } from '../editors'
import { useDebounced } from '../use-debounced'
import ed from '../editors.module.css'

type Reference = { kind: 'task' | 'meeting' | 'template'; id?: string; code?: string }
type Status = 'published' | 'draft' | 'archived'
const PAGE = 50
const STATUSES: { id: Status; label: string }[] = [{ id: 'published', label: 'Terbit' }, { id: 'draft', label: 'Draft' }, { id: 'archived', label: 'Arsip' }]
const text = (value: unknown) => String(value ?? '')
const excerpt = (row: OfficeRecord) => text(row.data.content).replace(/\s+/g, ' ').trim().slice(0, 150)
const linkHref = (link: Reference) => link.kind === 'template' ? `/office/letters?surat=${encodeURIComponent(link.code ?? '')}` : link.kind === 'task' ? `/office/tasks?task=${link.id}` : `/office/meetings?meeting=${link.id}`
const linkLabel = (link: Reference) => link.kind === 'template' ? 'Template terkait' : link.kind === 'task' ? 'Task terkait' : 'Rapat terkait'
function setParam(id: string | null) {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set('article', id); else url.searchParams.delete('article')
  window.history.replaceState(null, '', url)
}

export function KnowledgeLibrary() {
  return <RequireAccount feature="Pengetahuan"><LibraryPage /></RequireAccount>
}

function LibraryPage() {
  const tools = useOffice()
  const api = useOfficeApi(tools.workspaceId)
  const ws = tools.workspaceId
  const [q, setQ] = useState('')
  const search = useDebounced(q.trim(), 300)
  const [status, setStatus] = useState<Status>('published')
  const [category, setCategory] = useState('')
  const [selected, setSelected] = useState<string | null>(() => typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('article'))
  const [adding, setAdding] = useState(false)
  const [seen, setSeen] = useState<string[]>([])
  const open = (id: string | null) => { setSelected(id); setParam(id) }
  const close = useCallback(() => { setSelected(null); setParam(null) }, [])

  const list = useInfiniteQuery({
    queryKey: ['articles', ws, search, status, category],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api<OfficeRecord[]>(`/api/office/knowledge?offset=${pageParam}&q=${encodeURIComponent(search)}&status=${status}&category=${encodeURIComponent(category)}`),
    getNextPageParam: (last, all) => last.length >= PAGE ? all.length * PAGE : undefined,
  })
  const rows = useMemo(() => list.data?.pages.flat() ?? [], [list.data])
  // The server has no category list; remember categories from every page seen so far.
  const found = useMemo(() => rows.map(row => text(row.data.category).trim()).filter(Boolean), [rows])
  if (found.some(name => !seen.includes(name))) setSeen([...new Set([...seen, ...found])].sort())
  const writable = tools.context?.role !== 'viewer'

  return <>
    <Toolbar title="Pengetahuan">
      <SearchBox label="Cari judul, isi, atau tag" value={q} onChange={setQ} />
      {seen.length > 0 && <select className={ui.input} aria-label="Kategori" value={category} onChange={e => setCategory(e.target.value)}><option value="">Semua kategori</option>{seen.map(name => <option key={name} value={name}>{name}</option>)}</select>}
      {writable && <button type="button" className={ui.button} onClick={() => setAdding(true)}>Tulis artikel</button>}
    </Toolbar>
    <Tabs tabs={STATUSES} value={status} onChange={next => setStatus(next as Status)} />
    {list.isPending ? <Skeleton rows={6} /> : list.isError ? <div className={ui.page}><Message error={list.error.message} /><button className={ui.secondary} onClick={() => void list.refetch()}>Coba lagi</button></div>
      : rows.length === 0 ? <EmptyState title={search || category ? 'Tidak ada artikel yang cocok. Ubah kata kunci atau kategori.' : status === 'published' ? 'Belum ada artikel terbit. Tulis catatan atau panduan pertama untuk tim.' : 'Tidak ada artikel pada status ini.'} action={!search && !category && status === 'published' && writable ? <button type="button" className={ui.button} onClick={() => setAdding(true)}>Tulis artikel</button> : undefined} />
      : rows.map(row => <button key={row.id} type="button" className={`${ui.row} ${ed.listRow}`} aria-current={row.id === selected || undefined} onClick={() => open(row.id)}>
        <span className={ed.rowMain}><strong>{row.title}</strong><small>{excerpt(row) || 'Belum ada isi.'}</small></span>
        {text(row.data.category) && <span className={ed.chip}>{text(row.data.category)}</span>}
        <span className={ed.caption}>{row.visibility === 'private' ? 'Pribadi' : 'Workspace'} · {displayTime(row.updated_at)}</span>
      </button>)}
    {list.hasNextPage && <div className={ui.page}><button className={ui.secondary} disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{list.isFetchingNextPage ? 'Memuat…' : 'Tampilkan lebih banyak'}</button></div>}
    {selected && <Reader key={selected} id={selected} onClose={close} />}
    <Modal title="Tulis artikel" open={adding} wide onClose={() => setAdding(false)}>
      {adding && <OfficeEditor kind="knowledge" onClose={saved => { setAdding(false); if (saved?.id) open(saved.id) }} />}
    </Modal>
  </>
}

function Reader({ id, onClose }: { id: string; onClose: () => void }) {
  const tools = useOffice()
  const api = useOfficeApi(tools.workspaceId)
  const [editing, setEditing] = useState(false)
  const detail = useQuery({ queryKey: ['article', tools.workspaceId, id], queryFn: () => api<Detail>(`/api/office/knowledge/${id}?history=skip`), retry: false })
  const record = detail.data?.record
  const links = (record?.data.links ?? []) as Reference[]
  const tags = (record?.data.tags as string[] | undefined) ?? []
  return <Modal title={editing ? `Sunting ${record?.title ?? 'artikel'}` : record?.title ?? 'Memuat artikel…'} open wide onClose={onClose}>
    {detail.isError && <Message error={detail.error.message} />}
    {editing ? <OfficeEditor kind="knowledge" id={id} onClose={() => setEditing(false)} /> : record && <div className={ed.form}>
      <p className={ed.caption}>{text(record.data.category) || 'Tanpa kategori'} · revisi {record.revision} · {displayTime(record.updated_at)}{tags.length > 0 && ` · ${tags.map(tag => `#${tag}`).join(' ')}`}</p>
      <div className={ed.plain}>{text(record.data.content) || 'Belum ada isi.'}</div>
      {links.length > 0 && <section className={ed.section}><h3>Tautan terkait</h3><ul className={ed.list}>{links.map((link, index) => <li key={index}><Link href={linkHref(link)}>{linkLabel(link)}</Link></li>)}</ul></section>}
      {detail.data?.can_edit && <div className={ed.actions}><button type="button" className={ui.button} onClick={() => setEditing(true)}>Sunting artikel</button></div>}
    </div>}
  </Modal>
}
