'use client'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import dynamic from 'next/dynamic'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useOffice } from '@/app/office/ui/shell'
import { EmptyState, SearchBox, Skeleton, Spinner, Toolbar, ui } from '@/app/office/ui'
import type { OfficeRecord } from '@/lib/office/domain'
import { meetingDate, meetingDirty, meetingDraft, toEditorHtml, toMeetingRecord, type MeetingDraft } from '@/lib/office/meeting-note'
import { today, useOfficeApi, type Detail } from '../editors'
import { useDebounced } from '../use-debounced'
import m from './meetings.module.css'

const RichNote = dynamic(() => import('./rich-note'), { ssr: false })

const PAGE = 50
const fullDate = (iso: string) => new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date(iso))
const heldAt = (row: OfficeRecord) => String(row.data.held_at ?? '')

function setMeetingParam(id: string | null) {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set('meeting', id); else url.searchParams.delete('meeting')
  window.history.replaceState(null, '', url)
}

export function MeetingNotes() {
  const { context, workspaceId } = useOffice()
  const api = useOfficeApi(workspaceId)
  const [q, setQ] = useState('')
  const search = useDebounced(q.trim(), 300)
  const [open, setOpen] = useState<string | null>(() => typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('meeting'))
  const writable = context?.role !== 'viewer'

  const list = useInfiniteQuery({
    queryKey: ['meetings', workspaceId, search],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api<OfficeRecord[]>(`/api/office/meetings?offset=${pageParam}&q=${encodeURIComponent(search)}`),
    getNextPageParam: (last, all) => last.length >= PAGE ? all.length * PAGE : undefined,
  })
  const rows = useMemo(() => [...(list.data?.pages.flat() ?? [])].sort((a, b) => heldAt(b).localeCompare(heldAt(a))), [list.data])

  function show(id: string | null) { setOpen(id); setMeetingParam(id === 'new' ? null : id) }
  const add = writable ? <button type="button" className={ui.button} onClick={() => show('new')}>Tambah catatan</button> : null

  return <>
    <Toolbar title="Rapat"><SearchBox value={q} onChange={setQ} label="Cari nama rapat" />{add}</Toolbar>
    {open && <MeetingEditor key={open} id={open === 'new' ? null : open} writable={writable} onClose={() => show(null)} />}
    {list.error && <p className={ui.error} role="alert">{list.error.message}</p>}
    {list.isPending ? <Skeleton rows={8} /> : !rows.length
      ? <EmptyState title={search ? `Tidak ada rapat bernama "${search}".` : 'Belum ada catatan rapat. Tambahkan catatan pertama setelah rapat selesai.'} action={search ? undefined : add ?? undefined} />
      : <div role="list" aria-label="Catatan rapat">
          {rows.map(row => <button key={row.id} type="button" role="listitem" className={`${ui.row} ${m.row}`} onClick={() => show(row.id)}>
            <span className={m.title}>{row.title || String(row.data.title ?? '')}</span>
            <span className={ui.muted}>{heldAt(row) ? fullDate(heldAt(row)) : 'Tanpa tanggal'}</span>
          </button>)}
          {list.hasNextPage && <div className={ui.page}><button type="button" className={ui.secondary} disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>{list.isFetchingNextPage ? 'Memuat…' : 'Muat lagi'}</button></div>}
        </div>}
  </>
}

function MeetingEditor({ id, writable, onClose }: { id: string | null; writable: boolean; onClose(): void }) {
  const { workspaceId } = useOffice()
  const api = useOfficeApi(workspaceId)
  const qc = useQueryClient()
  const detail = useQuery({ queryKey: ['meeting', workspaceId, id], queryFn: () => api<Detail>(`/api/office/meetings/${id}?history=skip`), enabled: !!id, retry: false })
  const ai = useQuery({ queryKey: ['ai-tidy'], queryFn: () => api<{ enabled: boolean }>('/api/office/ai/tidy'), staleTime: Infinity, retry: false })
  const [busy, setBusy] = useState(false)
  // An unknown or inaccessible ?meeting= id just closes the editor and clears the query.
  useEffect(() => { if (id && detail.isError) onClose() }, [id, detail.isError, onClose])
  const record = detail.data?.record
  const editable = id ? Boolean(detail.data?.can_edit) : writable
  const dirty = useRef(false)
  const headingId = useId()
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); ref.current?.focus({ preventScroll: true }) }, [])
  function close() { if (!dirty.current || window.confirm('Catatan rapat belum disimpan. Tutup dan buang perubahan?')) onClose() }
  return <section className={m.editor} ref={ref} tabIndex={-1} aria-labelledby={headingId} onKeyDown={event => { if (event.key === 'Escape' && !busy) close() }}>
    <header className={m.editorHead}><h2 id={headingId}>{id ? (record?.title || 'Catatan rapat') : 'Catatan rapat baru'}</h2><button type="button" className={ui.ghost} onClick={close} disabled={busy}>Tutup</button></header>
    {id && detail.isError ? null : id && !record ? <Skeleton rows={6} /> : <MeetingForm
      initial={record ? { title: record.title || String(record.data.title ?? ''), date: record.data.held_at ? meetingDate(String(record.data.held_at)) : today(), description: toEditorHtml(String(record.data.discussion ?? '')) } : meetingDraft(today())}
      editable={editable}
      aiEnabled={Boolean(ai.data?.enabled) && editable}
      onBusy={setBusy}
      onDirty={value => { dirty.current = value }}
      onTidy={text => api<{ text: string }>('/api/office/ai/tidy', { method: 'POST', body: JSON.stringify({ text }) }).then(result => result.text)}
      onSave={async draft => {
        await api<OfficeRecord>(`/api/office/meetings${record ? `/${record.id}` : ''}`, { method: record ? 'PATCH' : 'POST', body: JSON.stringify({ action: 'save', revision: record?.revision, data: toMeetingRecord(draft, record?.data) }) })
        await qc.invalidateQueries({ queryKey: ['meetings', workspaceId] })
        if (record) await qc.invalidateQueries({ queryKey: ['meeting', workspaceId, id] })
        onClose()
      }} />}
  </section>
}

export function MeetingForm({ initial, editable, aiEnabled, onBusy, onDirty, onTidy, onSave }: { initial: MeetingDraft; editable: boolean; aiEnabled: boolean; onBusy(busy: boolean): void; onDirty?(dirty: boolean): void; onTidy(text: string): Promise<string>; onSave(draft: MeetingDraft): Promise<void> }) {
  const [draft, setDraft] = useState(initial)
  const descriptionId = useId()
  useEffect(() => { onDirty?.(meetingDirty(initial, draft)) }, [initial, draft, onDirty])
  const [before, setBefore] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'saving' | 'tidying'>('idle')
  const [error, setError] = useState('')
  const busy = state !== 'idle'
  function run(next: 'saving' | 'tidying', work: () => Promise<void>) {
    setState(next); setError(''); onBusy(true)
    work().catch((e: Error) => setError(e.message)).finally(() => { setState('idle'); onBusy(false) })
  }
  function submit(event: FormEvent) { event.preventDefault(); run('saving', () => onSave(draft)) }
  function tidy() { run('tidying', async () => { const text = await onTidy(draft.description); setBefore(draft.description); setDraft(value => ({ ...value, description: text })) }) }
  return <form className={m.form} onSubmit={submit}>
    <div className={m.meta}>
      <label className={ui.label}>Nama rapat<input className={ui.input} required maxLength={200} value={draft.title} readOnly={!editable} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
      <label className={ui.label}>Tanggal rapat<input className={ui.input} type="date" required value={draft.date} readOnly={!editable} onChange={event => setDraft({ ...draft, date: event.target.value })} /></label>
    </div>
    <div className={m.field}><span id={descriptionId} className={ui.label}>Deskripsi</span>
      <div className={m.notepad}><RichNote labelId={descriptionId} value={draft.description} readOnly={!editable || state === 'tidying'} onChange={html => { setBefore(null); setDraft(value => ({ ...value, description: html })) }} /></div></div>
    {error && <p className={ui.error} role="alert">{error}</p>}
    {before !== null && <p className={ui.success} role="status">Deskripsi sudah dirapikan AI. Periksa lagi sebelum menyimpan.</p>}
    {editable && <div className={m.actions}>
      {aiEnabled && <button type="button" className={ui.secondary} disabled={busy || !draft.description.trim()} onClick={tidy}>{state === 'tidying' ? <><Spinner label="Merapikan" />Merapikan…</> : 'Rapihkan dengan AI'}</button>}
      {before !== null && <button type="button" className={ui.ghost} disabled={busy} onClick={() => { setDraft({ ...draft, description: before }); setBefore(null) }}>Batalkan rapihkan</button>}
      <button type="submit" className={ui.button} disabled={busy}>{state === 'saving' ? 'Menyimpan…' : 'Simpan'}</button>
    </div>}
  </form>
}
