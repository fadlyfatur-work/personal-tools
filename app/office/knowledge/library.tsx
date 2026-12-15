'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { QueryClient, QueryClientProvider, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { ToolsShell } from '@/app/tools/components/tools-shell'
import { useTools } from '@/lib/tools/client'
import type { OfficeRecord } from '@/lib/office/domain'
import { Message, displayTime, useOfficeApi, type Detail } from '../workspace'
import { useDebounced } from '../use-debounced'
import s from '@/app/tools/tools.module.css'
import k from './knowledge.module.css'

type Reference = { kind: 'task' | 'meeting' | 'template'; id?: string; code?: string }
type Status = 'published' | 'draft' | 'archived'
const PAGE = 50
const STATUSES: [Status, string][] = [['published', 'Terbit'], ['draft', 'Draft'], ['archived', 'Arsip']]
const text = (value: unknown) => String(value ?? '')
const excerpt = (row: OfficeRecord) => text(row.data.content).replace(/\s+/g, ' ').trim().slice(0, 150)
const linkHref = (link: Reference) => link.kind === 'template' ? `/documents/${encodeURIComponent(link.code ?? '')}` : link.kind === 'task' ? `/office/tasks?task=${link.id}` : `/office/meetings?meeting=${link.id}`
const linkLabel = (link: Reference) => link.kind === 'template' ? 'Template terkait' : link.kind === 'task' ? 'Task terkait' : 'Rapat terkait'

export function KnowledgeLibrary() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30000, retry: 1 } } }))
  return <QueryClientProvider client={client}><LibraryPage /></QueryClientProvider>
}

function LibraryPage() {
  const tools = useTools()
  const api = useOfficeApi(tools.workspaceId)
  const ws = tools.workspaceId
  const [q, setQ] = useState('')
  const search = useDebounced(q.trim(), 300)
  const [status, setStatus] = useState<Status>('published')
  const [category, setCategory] = useState('')
  const [selected, setSelected] = useState<string | null>(() => typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('article'))
  const [seen, setSeen] = useState<string[]>([])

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

  return <ToolsShell title="Pengetahuan" description="Prosedur, catatan teknis, dan snippet yang bisa ditemukan lagi oleh tim." section="office" tools={tools}>
    <div className={k.layout}>
      <aside className={k.side} aria-label="Kategori">
        <h2>Kategori</h2>
        <button className={k.cat} aria-pressed={!category} onClick={() => setCategory('')}>Semua kategori</button>
        {seen.map(name => <button key={name} className={k.cat} aria-pressed={category === name} onClick={() => setCategory(category === name ? '' : name)}>{name}</button>)}
      </aside>

      <section className={k.main}>
        <div className={k.top}>
          <label className={k.search}><span className={k.sr}>Cari artikel</span><input className={s.input} type="search" placeholder="Cari judul, isi, atau tag. Contoh: SPPD, kurva S" value={q} onChange={e => setQ(e.target.value)} /></label>
          {writable && <Link className={s.button} href="/office/knowledge?view=list">Tulis artikel</Link>}
        </div>
        <div className={k.pills} role="group" aria-label="Status artikel">
          {STATUSES.map(([key, label]) => <button key={key} aria-pressed={status === key} onClick={() => setStatus(key)}>{label}</button>)}
        </div>

        {list.isPending ? <p role="status">Memuat artikel…</p> : list.isError ? <><Message error={list.error.message} /><button className={s.secondary} onClick={() => void list.refetch()}>Coba lagi</button></> : rows.length === 0 ? <p className={s.empty}>{search || category ? 'Tidak ada artikel yang cocok.' : status === 'published' ? 'Belum ada artikel terbit.' : 'Tidak ada artikel pada status ini.'}</p> : <ul className={k.grid}>
          {rows.map(row => <li key={row.id}><button className={k.card} data-draft={row.status === 'draft' || undefined} onClick={() => setSelected(row.id)}>
            {text(row.data.category) && <span className={k.chip}>{text(row.data.category)}</span>}
            <strong>{row.title}</strong>
            <span className={k.excerpt}>{excerpt(row) || 'Belum ada isi.'}</span>
            {((row.data.tags as string[] | undefined) ?? []).length > 0 && <span className={k.tags}>{(row.data.tags as string[]).slice(0, 4).map(tag => <span key={tag} className={k.chip} data-tone="soft">#{tag}</span>)}</span>}
            <span className={k.meta}>{row.visibility === 'private' ? 'Pribadi' : 'Workspace'} · diperbarui {displayTime(row.updated_at)}</span>
          </button></li>)}
        </ul>}
        {list.hasNextPage && <button className={s.secondary} disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{list.isFetchingNextPage ? 'Memuat…' : 'Tampilkan lebih banyak'}</button>}
      </section>
    </div>
    {selected && <Reader key={selected} id={selected} api={api} workspaceId={ws} onClose={() => setSelected(null)} />}
  </ToolsShell>
}

function Reader({ id, api, workspaceId, onClose }: { id: string; api: ReturnType<typeof useOfficeApi>; workspaceId: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const dialog = ref.current; if (dialog && !dialog.open) dialog.showModal() }, [])
  const detail = useQuery({ queryKey: ['article', workspaceId, id], queryFn: () => api<Detail>(`/api/office/knowledge/${id}?history=skip`) })
  const record = detail.data?.record
  const links = (record?.data.links ?? []) as Reference[]
  return <dialog ref={ref} className={k.reader} aria-labelledby="article-title" onClose={onClose} onClick={e => { if (e.target === e.currentTarget) ref.current?.close() }}>
    <div className={k.readerInner}>
      <header className={k.readerHead}>
        <div>
          {record && <p className={k.meta}>{text(record.data.category) || 'Tanpa kategori'} · revisi {record.revision} · {displayTime(record.updated_at)}</p>}
          <h2 id="article-title">{record?.title ?? 'Memuat artikel…'}</h2>
        </div>
        <button className={s.secondary} onClick={() => ref.current?.close()}>Tutup</button>
      </header>
      {detail.isError && <Message error={detail.error.message} />}
      {record && <>
        {((record.data.tags as string[] | undefined) ?? []).length > 0 && <p className={k.tags}>{(record.data.tags as string[]).map(tag => <span key={tag} className={k.chip} data-tone="soft">#{tag}</span>)}</p>}
        <div className={k.body}>{text(record.data.content) || 'Belum ada isi.'}</div>
        {links.length > 0 && <section><h3>Tautan terkait</h3><ul className={k.links}>{links.map((link, index) => <li key={index}><Link href={linkHref(link)}>{linkLabel(link)}</Link><span className={k.meta}> · akses tujuan diperiksa saat dibuka</span></li>)}</ul></section>}
        {detail.data?.can_edit && <div className={k.readerActions}><Link className={s.button} href={`/office/knowledge?view=list&article=${record.id}`}>Sunting artikel</Link></div>}
      </>}
    </div>
  </dialog>
}
