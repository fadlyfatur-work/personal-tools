'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CaretDown, Check, ClockCounterClockwise, DownloadSimple, Question, Robot, X } from '@phosphor-icons/react'
import { ahspPhraseSearchError } from '@/lib/ahsp'
import { RAB_FIELDS as fields, RAB_MAX_BYTES, RAB_MAX_ROWS, RAB_MAX_SHEETS, rabRowLimitError, rabMappingConflict, extractRabRows, matchAhspRow, includeRabRows, type AhspMatchMode, confirmRabNoMatch, groupRabRows, updateRabGroup, rabRowKey, rabPercent, rabMoney, rabRecap, rabPrimary, rabDifferences, rabSuggestions, rabText, rabUnit, rabAmountWarning, rabStatusLine, rabDifferenceTags, type RabSheet, type RabMapping, type RabRow, type RabCandidate } from '@/lib/ahspRab'
import { readRabWorkbook, exportRabWorkbook } from '@/lib/ahspRabExcel'
import base from '../catalog.module.css'
import styles from './reconciliation.module.css'
import swiss from '../swiss-red.module.css'
import AppearancePicker, { useAhspAppearance } from '../appearance'
import BusyOverlay, { type BusyState } from './busy-overlay'
import SidePanel from './side-panel'
import HelpDialog from './help-dialog'
import UsageConfirm from './usage-confirm'
import SheetMapping from './sheet-mapping'
import ComponentUsage from './component-usage'
import type { RabUsageReport } from '@/lib/ahspRabUsage'
import ItemComponents, { useRabComponents } from './item-components'
import SavedSessions from './saved-sessions'
import AiImport, { type AiSourceFile } from './ai-import'
import { AiAccessDialog, useAiAccess } from './ai-access'
import type { RabSavedSession } from '@/lib/ahspRabStorage'

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 5 })
const value = (n: number | null) => n === null ? 'Kosong' : number.format(n)
const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0))
const paint = () => new Promise<void>(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)))
const codeKey = (value: string) => value.toLocaleLowerCase('id-ID').replace(/[^\p{L}\p{N}]/gu, '')
const compareRows = (row: RabRow, candidate: RabCandidate): { label: string; excel: string; ahsp: string; match?: 'same' | 'different' }[] => [
  { label: 'Uraian', excel: row.name, ahsp: candidate.name, match: rabText(row.name) === rabText(candidate.name) ? 'same' : 'different' },
  { label: 'Kode', excel: row.code, ahsp: candidate.code, match: row.code && candidate.code ? codeKey(row.code) === codeKey(candidate.code) ? 'same' : 'different' : undefined },
  { label: 'Satuan', excel: row.unit, ahsp: candidate.unit, match: row.unit && candidate.unit && rabUnit(row.unit) === rabUnit(candidate.unit) ? 'same' : 'different' },
  { label: 'Regulasi', excel: '', ahsp: candidate.regulation },
  { label: 'Bidang', excel: '', ahsp: candidate.field ?? '' },
]
const label = (row: RabRow) => row.noMatch ? 'Tidak ada kecocokan · sudah diperiksa' : ({ pending: 'Belum dicocokkan', review: 'Perlu ditinjau', missing: 'Belum ditemukan', matched: row.manual ? 'Cocok · manual' : 'Cocok · otomatis' })[row.status]
const rowGroup = (row: RabRow) => row.excluded ? 'Dikecualikan' : row.status === 'matched' ? row.candidate && rabPrimary(row.candidate) ? 'Cocok regulasi utama' : 'Cocok regulasi tambahan' : 'Tidak cocok'
type EditDraft = { name: string; code: string; unit: string; volume: string; price: string; total: string; excluded: boolean; exclusion: string; acknowledged: boolean }

export default function RabReconciliation() {
  const appearance = useAhspAppearance()
  const [filename, setFilename] = useState('')
  const [sheets, setSheets] = useState<RabSheet[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [rows, setRows] = useState<RabRow[]>([])
  const [phase, setPhase] = useState<'empty' | 'reading' | 'config' | 'matching' | 'results'>('empty')
  const [savedOpen, setSavedOpen] = useState(false)
  const [moreCandidates, setMoreCandidates] = useState<string[]>([])
  const [searchFormOpen, setSearchFormOpen] = useState(true)
  const [resultMethod, setResultMethod] = useState<'like' | 'phrases'>('phrases')
  const [matchMode, setMatchMode] = useState<AhspMatchMode>('umum')
  const priced = matchMode === 'rab'
  const [legacyLimit, setLegacyLimit] = useState<number | undefined>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [toast, setToast] = useState<{ text: string } | null>(null)
  const [duplicatesAccepted, setDuplicatesAccepted] = useState(false)
  const [catalog, setCatalog] = useState<RabCandidate[]>([])
  const [catalogAt, setCatalogAt] = useState('')
  const [tab, setTab] = useState<'matched' | 'unmatched' | 'excluded'>('unmatched')
  const [page, setPage] = useState(1)
  const [excludedSelection, setExcludedSelection] = useState<string[]>([])
  const [hideChecked, setHideChecked] = useState(false)
  const [editing, setEditing] = useState<RabRow | null>(null)
  const [draft, setDraft] = useState<EditDraft | null>(null)
  const [editError, setEditError] = useState('')
  const [searching, setSearching] = useState<RabRow | null>(null)
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<'like' | 'phrases'>('phrases')
  const [suggestions, setSuggestions] = useState<RabCandidate[]>([])
  const [searchError, setSearchError] = useState('')
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchUnit, setSearchUnit] = useState('')
  const [suggestionPage, setSuggestionPage] = useState(1)
  const [pending, setPending] = useState<{ row: RabRow; candidate: RabCandidate } | null>(null)
  const [resolution, setResolution] = useState('')
  const [exporting, setExporting] = useState(false)
  const [showUsage, setShowUsage] = useState(false)
  const [usageConfirm, setUsageConfirm] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [usageReport, setUsageReport] = useState<RabUsageReport | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [occurrences, setOccurrences] = useState<RabRow | null>(null)
  const [occurrencePage, setOccurrencePage] = useState(1)
  const [applyReadingGroup, setApplyReadingGroup] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [aiSource, setAiSource] = useState<AiSourceFile | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const ai = useAiAccess(setAiBusy)
  const occurrenceDialog = useRef<HTMLDialogElement>(null)
  const editDialog = useRef<HTMLDialogElement>(null)
  const confirmDialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController | null>(null)
  const generation = useRef(0)
  const searchGeneration = useRef(0)
  const dirty = useRef(false)
  const usageLoaded = useCallback((report: RabUsageReport | null) => { setUsageReport(report); if (report) dirty.current = true }, [])
  const chosen = sheets.filter(sheet => selected.includes(sheet.name))
  const previewRows = useMemo(() => sheets.filter(sheet => selected.includes(sheet.name)).flatMap(sheet => extractRabRows(sheet, sheet.mapping, matchMode)), [sheets, selected, matchMode])
  const recap = rabRecap(phase === 'config' ? previewRows : rows)
  const limited = chosen.filter(sheet => rabRowLimitError(sheet))
  const complete = phase === 'results' && recap.pending === 0 && recap.issues === 0 && recap.excludedReview === 0
  const statusLine = rabStatusLine(recap)
  const groups = useMemo(() => groupRabRows(rows), [rows])
  const groupMap = new Map(groups.map(group => [group.key, group]))
  const members = (row: RabRow) => groupMap.get(rabRowKey(row))?.members ?? [row]
  const groupReviewed = (row: RabRow) => members(row).every(item => item.reviewed)
  const openOccurrences = (row: RabRow) => { setOccurrencePage(1); setOccurrences(row) }
  const closeOccurrences = () => { occurrenceDialog.current?.close(); setOccurrences(null) }
  const view = tab === 'excluded' && !rows.some(row => row.excluded) ? 'unmatched' : tab
  const filtered = groups.filter(group => view === 'matched' ? group.matched : !group.matched && (!hideChecked || !group.members.every(row => row.noMatch))).map(group => group.row).sort((a, b) => Number(!!a.noMatch) - Number(!!b.noMatch))
  const pages = Math.max(1, Math.ceil(filtered.length / 25))
  const currentPage = Math.min(page, pages)
  const visible = filtered.slice((currentPage - 1) * 25, currentPage * 25)
  const excludedRows = rows.filter(row => row.excluded)
  const selectedExcluded = excludedRows.filter(row => excludedSelection.includes(row.id))
  const inspectedItem = editing?.candidate ?? editing?.candidates[0]
  const componentIds = phase === 'results' && !showUsage ? visible.flatMap(row => row.candidate ? [row.candidate.id] : row.noMatch ? [] : row.candidates.slice(0, moreCandidates.includes(row.id) ? 8 : 2).map(item => item.id)) : []
  const componentInfo = useRabComponents([...componentIds, ...(inspectedItem ? [inspectedItem.id] : []), ...(pending ? [pending.candidate.id] : [])])
  const itemComponents = (item: RabCandidate, compact = false) => <ItemComponents item={item} data={componentInfo.data[item.id]} loading={componentInfo.loading} error={componentInfo.error} reload={componentInfo.reload} compact={compact} />
  const suggestionUnits = useMemo(() => [...new Set(catalog.map(item => rabUnit(item.unit)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id', { numeric: true })), [catalog])
  const filteredSuggestions = suggestions.filter(item => !searchUnit || rabUnit(item.unit) === searchUnit)
  const duplicates = chosen.flatMap((sheet, i) => chosen.slice(i + 1).flatMap(other => {
    const a = new Set(extractRabRows(sheet, sheet.mapping, matchMode).filter(r => !r.excluded).map(r => rabText(r.name)))
    const b = new Set(extractRabRows(other, other.mapping, matchMode).filter(r => !r.excluded).map(r => rabText(r.name)))
    const overlap = [...a].filter(name => b.has(name)).length
    return overlap >= 2 && overlap / Math.max(1, Math.min(a.size, b.size)) > .5 ? [`${sheet.name} dan ${other.name}: ${overlap} uraian sama.`] : []
  }))

  useEffect(() => {
    const before = (event: BeforeUnloadEvent) => { if (dirty.current) { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener('beforeunload', before)
    const activeRequest = request
    return () => { activeRequest.current?.abort(); window.removeEventListener('beforeunload', before) }
  }, [])
  useEffect(() => { if (editing && !editDialog.current?.open) editDialog.current?.showModal() }, [editing])
  useEffect(() => { if (pending && !confirmDialog.current?.open) confirmDialog.current?.showModal() }, [pending])
  useEffect(() => { if (occurrences && !occurrenceDialog.current?.open) occurrenceDialog.current?.showModal() }, [occurrences])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => () => { searchGeneration.current++ }, [])

  const closeEdit = () => { editDialog.current?.close(); setEditing(null); setDraft(null) }
  const closeSearch = () => { searchGeneration.current++; setSearching(null); setSearchLoading(false) }
  const closeConfirm = () => { confirmDialog.current?.close(); setPending(null); setResolution('') }
  const replaceRow = (row: RabRow) => {
    const previous = rows.find(item => item.id === row.id)
    setRows(current => current.map(item => item.id === row.id ? row : item)); dirty.current = true
    setUsageReport(null)
    if (previous && rowGroup(previous) !== rowGroup(row)) setToast({ text: `${row.name} dipindahkan ke ${rowGroup(row)}.` })
  }
  const replaceGroup = (row: RabRow, change: (item: RabRow) => RabRow, message: string) => {
    const count = members(row).length
    setRows(current => updateRabGroup(current, row, change)); dirty.current = true; setUsageReport(null)
    setToast({ text: `${message} Diterapkan ke ${count} kemunculan ${row.name}.` })
  }
  const restoreSession = (session: RabSavedSession) => {
    if (dirty.current && !window.confirm('Ada perubahan yang belum disimpan. Buka simpanan dan ganti hasil saat ini?')) return
    generation.current++; searchGeneration.current++; request.current?.abort()
    setSessionId(session.id); setMatchMode(session.mode ?? 'rab'); setLegacyLimit(session.limitedAccepted ? 1000 : undefined); setFilename(session.filename); setSheets(session.sheets); setSelected(session.selected); setRows(session.rows); setCatalogAt(session.catalogAt); setUsageReport(session.usageReport); setShowUsage(false)
    setDuplicatesAccepted(session.duplicatesAccepted); setPhase('results'); setError(''); setNotice(`Perhitungan “${session.name}” dibuka dari simpanan ${new Date(session.savedAt).toLocaleString('id-ID')}.`); setPage(1); setTab('unmatched'); setHideChecked(false); setExcludedSelection([]); dirty.current = false
    const id = generation.current
    setRestoring(true)
    const controller = new AbortController()
    request.current = controller
    const timeout = setTimeout(() => controller.abort(), 20000)
    void fetch('/api/ahsp/rab', { signal: controller.signal }).then(async response => { const body = await response.json(); if (!response.ok || !Array.isArray(body.items)) throw new Error(); if (id !== generation.current) return
      const reference: RabCandidate[] = body.items; setCatalog(reference); setCatalogAt(body.loadedAt)
      const lookup = new Map(reference.map(item => [item.id, item])); let changed = false
      const restored = session.rows.map(row => {
        const candidates = row.candidates.flatMap(candidate => {
          const fresh = lookup.get(candidate.id)
          return fresh && ['code', 'name', 'unit', 'regulation'].every(key => fresh[key as keyof RabCandidate] === candidate[key as keyof RabCandidate]) ? [fresh] : []
        })
        if (!row.candidate) return { ...row, candidates }
        const fresh = lookup.get(row.candidate.id)
        if (fresh && ['code', 'name', 'unit', 'regulation'].every(key => fresh[key as keyof RabCandidate] === row.candidate![key as keyof RabCandidate])) return { ...row, candidate: fresh, candidates }
        changed = true
        return { ...row, candidate: null, candidates: [], status: 'review' as const, manual: true, noMatch: false, history: [...row.history, `${new Date().toISOString()}: identitas pasangan katalog berubah; perlu ditinjau kembali.`] }
      })
      setRows(restored)
      if (changed) { setUsageReport(null); dirty.current = true; setNotice('Simpanan dibuka. Beberapa identitas katalog berubah dan perlu dipasangkan ulang.'); }
    }).catch(() => { if (id === generation.current) { setCatalog([]); setNotice('Simpanan dibuka. Katalog belum dapat dimuat; hasil tetap bisa dilihat dan diunduh.'); } }).finally(() => { clearTimeout(timeout); if (id === generation.current) setRestoring(false) })
  }
  const reset = () => {
    if (dirty.current && !window.confirm('Hasil dan keputusan manual akan dikosongkan. Lanjutkan? Simpan atau unduh hasil terlebih dahulu jika masih diperlukan.')) return
    generation.current++; searchGeneration.current++; request.current?.abort(); setRows([]); setSheets([]); setSelected([]); setFilename(''); setPhase('empty'); setError(''); setNotice(''); setToast(null); setShowUsage(false); setUsageReport(null); setSessionId(null); setLegacyLimit(undefined); dirty.current = false
    setExcludedSelection([]); setHideChecked(false)
    setRestoring(false)
    setAiSource(null)
    if (input.current) input.current.value = ''
  }
  async function upload(file?: File) {
    if (!file) return
    if (!/\.xlsx$/i.test(file.name)) {
      if (matchMode === 'umum') { setError('Mode Umum hanya menerima Excel .xlsx.'); if (input.current) input.current.value = ''; return }
      if (!/\.(pdf|png|jpe?g|webp)$/i.test(file.name)) { setError('Pilih Excel .xlsx, PDF, PNG, JPG, atau WebP.'); return }
      if (file.size > RAB_MAX_BYTES) { setError('Ukuran file maksimal 10 MB.'); return }
      setError(''); setAiSource({ file, id: crypto.randomUUID() }); return
    }
    setAiSource(null)
    const id = ++generation.current
    setSessionId(null)
    setRestoring(false)
    setShowUsage(false); setUsageReport(null)
    setExcludedSelection([]); setHideChecked(false)
    request.current?.abort(); setRows([]); setSheets([]); setSelected([]); setError(''); setNotice(''); setFilename(file.name); setPhase('reading'); setLegacyLimit(undefined); setDuplicatesAccepted(false); dirty.current = false
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error('Pilih file Excel Workbook (.xlsx).')
      if (file.size > RAB_MAX_BYTES) throw new Error('Ukuran file maksimal 10 MB.')
      const bytes = new Uint8Array(await file.arrayBuffer())
      await paint()
      if (id !== generation.current) return
      const data = readRabWorkbook(bytes)
      if (!data.some(sheet => Object.keys(sheet.cells).length)) throw new Error('Tidak ada isi sel yang dapat dibaca. Workbook gambar tidak didukung.')
      setSheets(data); setSelected(data.filter(sheet => !sheet.hidden && sheet.lastRow > 0 && !rabRowLimitError(sheet)).slice(0, 1).map(sheet => sheet.name)); setPhase('config')
    } catch (e) { if (id === generation.current) { setError(e instanceof Error ? e.message : 'Workbook gagal dibaca.'); setPhase('empty') } }
  }
  const changeMapping = (name: string, mapping: RabMapping) => {
    setSheets(current => current.map(sheet => sheet.name === name ? { ...sheet, mapping } : sheet)); setError(''); setDuplicatesAccepted(false)
  }
  async function process(resume = false, imported?: RabRow[]) {
    setError(''); setNotice(''); setPage(1)
    const fromAi = !!imported || resume && rows.some(row => !!row.document)
    if (!fromAi && (!selected.length || selected.length > RAB_MAX_SHEETS)) { setError('Pilih minimal 1 dan maksimal 3 sheet.'); return }
    if (!fromAi && limited.length) { setError(rabRowLimitError(limited[0])); return }
    if (duplicates.length && !duplicatesAccepted) { setError('Periksa potensi penghitungan ganda antar-sheet terlebih dahulu.'); return }
    for (const sheet of fromAi ? [] : chosen) {
      const mapping = sheet.mapping
      if (!mapping.name || !Number.isInteger(mapping.start) || mapping.start < 1 || mapping.start > RAB_MAX_ROWS) { setError(`Periksa kolom uraian dan awal data pada ${sheet.name}.`); return }
      if (rabMappingConflict(mapping, matchMode)) { setError(`Kolom pada ${sheet.name} tidak boleh dipakai untuk dua jenis data.`); return }
    }
    const initial = imported || (resume ? rows : chosen.flatMap(sheet => extractRabRows(sheet, sheet.mapping, matchMode)))
    if (!initial.some(row => !row.excluded)) { setError('Belum ada item pekerjaan. Periksa kolom, awal data, dan baris yang dikecualikan.'); setRows(initial); setPhase('results'); return }
    setRows(initial); setPhase('matching'); setUsageReport(null); dirty.current = true
    const id = ++generation.current, controller = new AbortController()
    request.current?.abort(); request.current = controller
    try {
      await paint()
      if (id !== generation.current || controller.signal.aborted) return
      let reference = catalog
      if (!reference.length) {
        const response = await fetch('/api/ahsp/rab', { signal: controller.signal })
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || 'Katalog gagal dimuat.')
        if (!Array.isArray(body.items) || !body.items.length) throw new Error('Katalog pekerjaan belum tersedia.')
        if (id !== generation.current || controller.signal.aborted) return
        reference = body.items; setCatalog(reference); setCatalogAt(body.loadedAt)
      }
      const result = [...initial]
      const memo = new Map<string, Pick<RabRow, 'candidates' | 'candidate' | 'status'>>()
      for (let i = 0; i < result.length; i++) {
        if (id !== generation.current || controller.signal.aborted) return
        const row = result[i]
        if (!row.excluded && !row.manual) {
          const key = JSON.stringify([row.name, row.unit, row.reviewed, matchMode === 'umum' ? row.code : ''])
          const cached = memo.get(key)
          const next = cached ? { ...row, ...cached } : matchAhspRow(row, reference, matchMode)
          if (!cached) memo.set(key, { candidates: next.candidates, candidate: next.candidate, status: next.status })
          result[i] = next
        }
        if (i % 20 === 0) { setRows([...result]); await tick() }
      }
      setRows(result); setPhase('results'); setNotice('Pencocokan selesai.')
    } catch (e) { if (id === generation.current) { setError(e instanceof Error ? e.message : 'Pencocokan gagal.'); setPhase('results') } }
  }
  const stop = () => { generation.current++; request.current?.abort(); setPhase('results'); setNotice('Proses dihentikan. Rekap sementara mencakup item yang sudah dibaca; sebagian belum dicocokkan.') }
  const usageIds = useMemo(() => [...new Set(rows.flatMap(row => !row.excluded && row.status === 'matched' && row.candidate ? [row.candidate.id] : []))], [rows])
  const matchedCount = rows.filter(row => !row.excluded && row.status !== 'pending').length
  const busyView: BusyState | null = phase === 'reading' ? { title: 'Membaca file', detail: filename, action: { label: 'Batalkan', run: reset } }
    : phase === 'matching' ? { title: 'Mencocokkan dengan AHSP', detail: `${number.format(matchedCount)} dari ${number.format(recap.total)} item`, progress: { value: matchedCount, max: Math.max(1, recap.total) }, action: { label: 'Hentikan pencocokan', run: stop } }
    : restoring ? { title: 'Membuka perhitungan tersimpan', detail: 'Memeriksa katalog untuk simpanan ini.' } : null
  const openEdit = (row: RabRow, include = false) => {
    setApplyReadingGroup(false)
    setEditing(row); setEditError(''); setDraft({ name: row.name, code: row.code, unit: row.unit, volume: row.volume === null ? '' : String(row.volume), price: row.price === null ? '' : String(row.price), total: row.total === null ? '' : String(row.total), excluded: include ? false : row.excluded, exclusion: row.exclusion, acknowledged: row.reviewed })
  }
  const includeSelected = () => {
    const ids = selectedExcluded.map(row => row.id)
    setRows(current => includeRabRows(current, ids, catalog).map(row => matchMode === 'umum' && catalog.length && ids.includes(row.id) ? matchAhspRow(row, catalog, 'umum') : row)); setExcludedSelection([]); setUsageReport(null); dirty.current = true
    setToast({ text: `${ids.length} baris dimasukkan ke daftar pekerjaan. Pembacaan yang belum jelas tetap perlu diperiksa.` })
  }
  const restoreReading = () => {
    if (!editing) return
    const sheet = chosen.find(sheet => sheet.name === editing.sheet)
    const original = sheet && extractRabRows(sheet, sheet.mapping, matchMode).find(row => row.id === editing.id)
    if (!original) return
    setDraft({ name: original.name, code: original.code, unit: original.unit, volume: original.volume === null ? '' : String(original.volume), price: original.price === null ? '' : String(original.price), total: original.total === null ? '' : String(original.total), excluded: original.excluded, exclusion: original.exclusion, acknowledged: original.reviewed }); setEditError('')
  }
  const saveEdit = () => {
    if (!editing || !draft) return
    if (!draft.name.trim() || draft.name.trim() === 'Uraian belum terbaca') { setEditError('Isi uraian pekerjaan yang terbaca.'); return }
    if (draft.excluded && !draft.exclusion.trim()) { setEditError('Isi alasan pengecualian.'); return }
    if (!draft.excluded && !draft.acknowledged) { setEditError('Konfirmasikan pemeriksaan uraian dan pasangan angka.'); return }
    const numeric = [draft.volume, draft.price, draft.total].map(text => text === '' ? null : Number(text))
    if (numeric.some(n => n !== null && !Number.isFinite(n))) { setEditError('Angka berada di luar batas yang dapat dibaca.'); return }
    let next: RabRow = { ...editing, name: draft.name.trim(), code: draft.code.trim(), unit: draft.unit.trim(), volume: numeric[0], price: numeric[1], total: numeric[2], excluded: draft.excluded, exclusion: draft.excluded ? draft.exclusion.trim() : '', reviewed: draft.excluded || draft.acknowledged, noMatch: false, candidate: null, candidates: [], manual: false, status: 'pending', resolution: '', history: [...editing.history, `${new Date().toISOString()}: pembacaan diperiksa/dikoreksi; ${draft.excluded ? `dikecualikan: ${draft.exclusion}` : 'item diikutkan'}.`] }
    if (catalog.length) next = matchAhspRow(next, catalog, matchMode)
    if (applyReadingGroup && !draft.excluded && members(editing).length > 1) {
      replaceGroup(editing, item => {
        if (item.id === editing.id) return next
        const updated: RabRow = { ...item, name: next.name, code: next.code, reviewed: true, noMatch: false, candidate: null, candidates: [], manual: false, status: 'pending', resolution: '', history: [...item.history, `${new Date().toISOString()}: uraian/kode dan konfirmasi pembacaan diterapkan ke grup; satuan dan angka dipertahankan.`] }
        return catalog.length ? matchAhspRow(updated, catalog, matchMode) : updated
      }, 'Pemeriksaan grup disimpan.')
    } else replaceRow(next)
    closeEdit()
  }
  const openSearch = (row: RabRow) => {
    setSavedOpen(false); setSearchFormOpen(true); setSearching(row); setQuery(row.name); setMode('phrases'); setSearchUnit(''); void loadSuggestions(row, '', 'phrases')
  }
  const loadSuggestions = async (row: RabRow, text: string, method: 'like' | 'phrases') => {
    const id = ++searchGeneration.current
    setSearchLoading(true); setSearchError(''); setSuggestions([]); setSuggestionPage(1)
    try {
      await paint()
      if (id !== searchGeneration.current) return
      setSuggestions(rabSuggestions(row.name, catalog, method, text, row.unit)); setResultMethod(method)
    } catch { if (id === searchGeneration.current) setSearchError('Kandidat gagal disiapkan. Coba cari lagi.') }
    finally { if (id === searchGeneration.current) setSearchLoading(false) }
  }
  const runSearch = async () => {
    if (!searching || searchLoading) return
    const validation = mode === 'phrases' ? ahspPhraseSearchError(query) : !query.trim() ? 'Isi kata atau frasa pencarian.' : ''
    if (validation) { setSearchError(validation); return }
    await loadSuggestions(searching, query, mode)
  }
  const selectCandidate = (row: RabRow, candidate: RabCandidate) => { setPending({ row, candidate }); setResolution('') }
  const confirmCandidate = () => {
    if (!pending || !groupReviewed(pending.row)) return
    replaceGroup(pending.row, row => ({ ...row, candidate: pending.candidate, status: 'matched', noMatch: false, manual: true, resolution: resolution.trim(), history: [...row.history, `${new Date().toISOString()}: pasangan manual ${pending.candidate.code} / ${pending.candidate.name} / ${pending.candidate.regulation}. ${resolution.trim()}`] }), `Pasangan digunakan; dipindahkan ke ${rabPrimary(pending.candidate) ? 'Cocok regulasi utama' : 'Cocok regulasi tambahan'}.`)
    setNotice('Pasangan AHSP dipakai.'); closeConfirm(); closeSearch()
  }
  const undo = (row: RabRow) => {
    replaceGroup(row, item => ({ ...item, candidate: null, status: 'review', noMatch: false, manual: true, resolution: '', history: [...item.history, `${new Date().toISOString()}: pasangan dibatalkan.`] }), 'Pasangan dibatalkan; dipindahkan ke Tidak cocok.'); setNotice('Pasangan dibatalkan.')
  }
  const download = async () => {
    setExporting(true); setError('')
    try {
      await paint()
      const bytes = exportRabWorkbook(rows, { filename, sheets: chosen.map(sheet => ({ name: sheet.name, lastRow: sheet.lastRow, start: sheet.mapping.start, limit: legacyLimit })), catalogAt, completed: complete, usage: usageReport ?? undefined, mode: matchMode })
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const url = URL.createObjectURL(blob), anchor = document.createElement('a')
      anchor.href = url; anchor.download = `Rekap Pencocokan - ${filename}`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 30000)
      setNotice('Excel diunduh.'); dirty.current = false
    } catch { setError('File hasil gagal dibuat. Data tetap tersedia; coba unduh lagi.') }
    finally { setExporting(false) }
  }
  const differenceTags = (row: RabRow, candidate: RabCandidate) => { const tags = rabDifferenceTags(row, candidate); return tags.length > 0 && <span className={styles.tags}>{tags.map(tag => <span key={tag.label} className={styles.tag} data-kind={tag.label.startsWith('Satuan') ? 'unit' : tag.label.startsWith('Spesifikasi') ? 'spec' : tag.label.startsWith('Metode') ? 'method' : tag.label.startsWith('Uraian') ? 'name' : undefined} title={tag.detail}>{tag.label}</span>)}</span> }
  const candidateList = (list: RabCandidate[], row: RabRow) => list.map(candidate => <div className={styles.recommendation} key={candidate.id}>
    <strong>{candidate.name}</strong><small>{candidate.code || 'Tanpa kode'} · {candidate.unit || 'Satuan kosong'} · {candidate.regulation}{candidate.field && ` · ${candidate.field}`}{!rabPrimary(candidate) && ` · ${candidate.regulation_status || 'Referensi tambahan'}`}</small>
    {itemComponents(candidate, true)}
    {differenceTags(row, candidate)}
    <button type="button" onClick={() => selectCandidate(row, candidate)} disabled={!groupReviewed(row)}><Check size={17} aria-hidden="true" /> Gunakan</button>
  </div>)
  const table = (list: RabRow[], title: string) => <section className={styles.resultGroup} key={title} aria-label={title} data-rab-tablegroup>
    <div className={styles.groupHeading}><h3>{title}</h3><button type="button" className={base.helpButton} popoverTarget="rab-tag-help" aria-label="Arti tag perbedaan"><span aria-hidden="true">?</span></button></div><div className={styles.tableScroll} tabIndex={0} role="region" aria-label={`Tabel ${title}`}><table>
      <thead><tr><th scope="col">Pekerjaan dari Excel</th>{priced && <th scope="col">Volume dan harga sumber</th>}<th scope="col">Pasangan AHSP</th><th scope="col">Tindakan</th></tr></thead>
      <tbody>{list.map(row => <tr key={row.id} className={row.noMatch ? styles.checkedRow : undefined}>
        <td data-label="Pekerjaan dari Excel"><strong>{row.name}</strong>{row.name !== row.originalName && <small>Asli: {row.originalName}</small>}<small>{row.code || 'Tanpa kode'}{row.unit && ` · ${row.unit}`}</small>{!row.unit && <span className={styles.tags}><span className={styles.tag} data-kind="unit" title="Satuan belum terbaca atau kosong di Excel.">Satuan kosong</span></span>}<button type="button" className={styles.occurrenceButton} title="Item dengan nama dan kode sama. Pasangan berlaku untuk semuanya." onClick={() => openOccurrences(row)}>{members(row).length} kemunculan</button><span className={styles.state}>{groupMap.get(rabRowKey(row))?.mixed ? 'Keputusan berbeda · periksa grup' : label(row)}</span>{!groupReviewed(row) && <p className={styles.problem}>Pembacaan perlu dikonfirmasi.</p>}</td>
        {priced && <td data-label="Volume dan harga sumber">{members(row).length > 1 ? <><p>Angka dipertahankan per kemunculan.</p><button type="button" onClick={() => openOccurrences(row)}>Lihat volume dan harga</button><small>{[...new Set(members(row).map(item => item.unit || 'Satuan kosong'))].join(' · ')}</small></> : <><dl className={styles.numbers}><div><dt>Volume</dt><dd>{value(row.volume)} {row.unit}</dd></div><div><dt>Harga Satuan (Rupiah)</dt><dd>{row.price === null ? 'Kosong' : rabMoney(row.price)}</dd></div><div><dt>Total (Rupiah)</dt><dd>{row.total === null ? 'Kosong' : rabMoney(row.total)}</dd></div></dl>{rabAmountWarning(row) && <small>{rabAmountWarning(row)}</small>}</>}</td>}
        <td data-label="Pasangan AHSP">{row.noMatch ? <p>Sudah diperiksa tanpa pasangan. Item tetap masuk {priced ? 'Final RAB' : 'sheet Hasil'} dengan data sumber.</p> : row.candidate ? <><strong>{row.candidate.name}</strong><small>{row.candidate.code || 'Tanpa kode'} · {row.candidate.unit} · {row.candidate.regulation}{row.candidate.field && ` · ${row.candidate.field}`}</small>{itemComponents(row.candidate, true)}{!rabPrimary(row.candidate) && <p className={styles.problem}>{row.candidate.regulation_status || 'Referensi tambahan'}</p>}{differenceTags(row, row.candidate)}{row.resolution && <small>Catatan manual: {row.resolution}</small>}</> : row.candidates.length ? <>{candidateList(row.candidates.slice(0, moreCandidates.includes(row.id) ? row.candidates.length : 2), row)}{row.candidates.length > 2 && <button type="button" className={styles.moreCandidates} aria-expanded={moreCandidates.includes(row.id)} onClick={() => setMoreCandidates(current => current.includes(row.id) ? current.filter(id => id !== row.id) : [...current, row.id])}>{moreCandidates.includes(row.id) ? 'Tampilkan 2 teratas saja' : `Lihat ${row.candidates.length - 2} kandidat lainnya`}</button>}</> : <p>{row.status === 'pending' ? 'Menunggu pencocokan.' : 'Belum ada kandidat. Coba Cari pasangan.'}</p>}</td>
        <td data-label="Tindakan"><div className={styles.rowActions}><button type="button" onClick={() => openEdit(row)}>Periksa data</button><button type="button" onClick={() => openSearch(row)} disabled={!catalog.length || !groupReviewed(row)}>Cari pasangan</button>{row.candidate ? <button type="button" onClick={() => undo(row)}>Batalkan pasangan</button> : row.noMatch ? <button type="button" onClick={() => replaceGroup(row, item => ({ ...item, noMatch: false, manual: true, status: 'review', history: [...item.history, `${new Date().toISOString()}: pemeriksaan kecocokan dibuka kembali.`] }), 'Pemeriksaan dibuka kembali.')}>Periksa kembali</button> : <button type="button" className={styles.critical} onClick={() => replaceGroup(row, confirmRabNoMatch, 'Ditandai tidak ada kecocokan dan dapat dilewati.')}>Tidak ada kecocokan</button>}</div></td>
      </tr>)}</tbody>
    </table></div></section>

  return <main data-panel={savedOpen || searching ? 'open' : undefined} className={`${base.page} ${styles.app} ${swiss.page}`} data-theme={appearance.mode} data-palette={appearance.palette}><div className={base.container}>
    <header className={base.header} data-ahsp-header><Link href="/ahsp" onClick={e => { if (dirty.current && !window.confirm('Perubahan terakhir belum disimpan atau diunduh. Tinggalkan halaman?')) e.preventDefault() }}>Kembali ke katalog AHSP</Link>
      <div className={swiss.headerTools}><button type="button" className={swiss.approvalIcon} aria-expanded={savedOpen} aria-label="Perhitungan tersimpan" title="Perhitungan tersimpan" data-rab-saved-trigger disabled={!!busyView} onClick={() => { closeSearch(); setSavedOpen(open => !open) }}><ClockCounterClockwise size={20} aria-hidden="true" /></button><button type="button" className={swiss.approvalIcon} aria-haspopup="dialog" onClick={() => setAiOpen(true)}><Robot size={20} aria-hidden="true" />AI</button><AppearancePicker appearance={appearance} /></div>
      <div data-ahsp-heading><h1>Pencocokan AHSP</h1><p>Cocokkan daftar pekerjaan Excel dengan AHSP SE 47/2026 dan Permen 08/2023.</p></div>
    </header>
    {(rows.length > 0 || phase === 'matching') && <section className={styles.summary} aria-label="Rekapitulasi pencocokan" data-rab-summary aria-live="polite" aria-busy={phase === 'reading' || phase === 'matching'}>
      <div className={styles.summaryHeading}><div className={styles.headingHelp}><h2>Rekapitulasi</h2><button type="button" className={`${base.helpButton} ${styles.recapHelpButton}`} popoverTarget="rab-recap-help" aria-label="Tentang rekapitulasi"><span aria-hidden="true">?</span></button></div><span className={base.loadingIndicator}>{(phase === 'reading' || phase === 'matching') && <span className={base.spinner} aria-hidden="true" />}{phase === 'reading' ? 'Membaca workbook…' : phase === 'matching' ? 'Sementara · pencocokan berjalan…' : phase === 'config' ? 'Pilih sheet dan periksa kolom' : rows.length ? complete ? 'Pencocokan selesai' : 'Hasil sementara' : 'Belum ada dokumen'}</span></div>
      <div id="rab-recap-help" popover="auto" className={`${base.helpPopover} ${styles.recapHelp}`} role="note" aria-labelledby="rab-recap-help-title"><h3 id="rab-recap-help-title">Arti angka rekap</h3><dl>
        <div><dt>Item diperiksa</dt><dd>Semua item dari sheet terpilih, tanpa baris dikecualikan.</dd></div>
        <div><dt>Cocok utama</dt><dd>Pasangan dari SE 47/2026 atau Permen 08/2023.</dd></div>
        <div><dt>Cocok tambahan</dt><dd>Pasangan dari regulasi lain, dihitung terpisah.</dd></div>
        <div><dt>Perlu ditinjau</dt><dd>Ada kandidat yang belum dipilih atau data belum dikonfirmasi.</dd></div>
        <div><dt>Belum ditemukan</dt><dd>Tidak ada kandidat. Item tetap masuk {priced ? 'Final RAB' : 'sheet Hasil'}.</dd></div>
        <div><dt>Belum dicocokkan</dt><dd>Menunggu proses, misalnya setelah pencocokan dihentikan.</dd></div>
        <div><dt>Persentase</dt><dd>Item cocok dibagi item diperiksa.</dd></div>
        {priced && <div><dt>Total harga (Rp)</dt><dd>Jumlah total dari Excel. Nilai kosong tidak dihitung.</dd></div>}
      </dl><button type="button" popoverTarget="rab-recap-help" popoverTargetAction="hide">Tutup</button></div>
      <div className={styles.summaryMain}><dl className={styles.recapLead}><dt>Total item cocok</dt><dd>{number.format(recap.primary + recap.additional)}<span>{rabPercent(recap.percent + recap.additionalPercent)}%</span></dd><dd className={styles.recapContext}>dari {number.format(recap.total)} item diperiksa</dd></dl><dl className={styles.recap}>{[['Item diperiksa', number.format(recap.total)], ['Cocok utama', `${number.format(recap.primary)} (${rabPercent(recap.percent)}%)`], ['Cocok tambahan', `${number.format(recap.additional)} (${rabPercent(recap.additionalPercent)}%)`], ['Perlu ditinjau', number.format(recap.review)], ['Belum ditemukan', number.format(recap.missing)], ['Belum dicocokkan', number.format(recap.pending)]].map(([text, n]) => <div key={text}><dt>{text}</dt><dd>{n}</dd></div>)}</dl></div>
      {priced && (rows.length > 0 || phase === 'config') && <dl className={styles.summaryPrice}><dt>Total harga (Rp)</dt><dd>{rabMoney(recap.amount)}</dd></dl>}{legacyLimit && chosen.some(sheet => sheet.lastRow > legacyLimit) && <p className={styles.help}>Simpanan lama: hanya baris Excel 1–1.000 per sheet yang dibaca.</p>}
    </section>}
    {error && <div className={styles.problem} role="alert">{error}</div>}<p className={styles.notice} role="status">{notice}</p>
    <div className={swiss.workspace} data-stage={phase}>
    {(phase === 'empty' || phase === 'reading') && <section className={styles.panel} data-rab-panel aria-labelledby="upload-title"><h2 id="upload-title">Unggah dokumen</h2><div className={styles.modeSwitch} role="group" aria-label="Jenis daftar">{(['umum', 'rab'] as const).map(option => <button key={option} type="button" aria-pressed={matchMode === option} disabled={phase !== 'empty' || !!aiSource} onClick={() => { setMatchMode(option); setError('') }}>{option === 'umum' ? 'Umum' : 'RAB'}</button>)}</div><p>{priced ? 'Termasuk volume, harga, dan Final RAB. Excel, PDF, atau gambar · maks. 10 MB.' : 'Kode, uraian, dan satuan. Harga tidak dibaca. Excel .xlsx · maks. 10 MB.'}</p><label>{priced ? 'Dokumen RAB' : 'Daftar pekerjaan'}<input ref={input} type="file" accept={priced ? '.xlsx,.pdf,.png,.jpg,.jpeg,.webp,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf,image/png,image/jpeg,image/webp' : '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'} disabled={phase === 'reading' || aiBusy} onChange={e => { void upload(e.target.files?.[0]) }} /></label></section>}
    <SidePanel open={savedOpen} title="Perhitungan tersimpan" onClose={() => setSavedOpen(false)}><SavedSessions activeId={sessionId} disabled={phase === 'reading' || phase === 'matching' || restoring} current={phase === 'results' ? { mode: matchMode, filename, sheets: chosen, selected, rows, catalogAt, limitedAccepted: !!legacyLimit, duplicatesAccepted, usageReport } : null} onRestore={session => { setSavedOpen(false); restoreSession(session) }} onSaved={session => { setSessionId(session.id); dirty.current = false }} /></SidePanel>
    </div>
    <AiAccessDialog ai={ai} open={aiOpen} onClose={() => setAiOpen(false)} disabled={phase === 'reading' || phase === 'matching' || restoring} />
    {priced && <AiImport ai={ai} onOpenAccess={() => setAiOpen(true)} source={aiSource} disabled={phase === 'reading' || phase === 'matching' || restoring} onClear={() => { setAiSource(null); if (input.current) input.current.value = '' }} onAccept={(sourceName, importedRows) => {
      setFilename(sourceName); setSheets([]); setSelected([]); setSessionId(null); setAiSource(null); setLegacyLimit(undefined); setDuplicatesAccepted(false); setShowUsage(false); setUsageReport(null); setExcludedSelection([]); setHideChecked(false)
      void process(false, importedRows)
    }} />}
    <BusyOverlay busy={busyView} />
    <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
    <UsageConfirm open={usageConfirm} ids={usageIds} onConfirm={() => { setUsageConfirm(false); setShowUsage(true) }} onCancel={() => setUsageConfirm(false)} />
    {phase === 'config' && <section className={styles.panel} data-rab-panel aria-label="Pengaturan pembacaan"><h2>Sheet dan kolom sumber</h2><p>{filename} · pilih 1 sampai 3 sheet, maks. 5.000 baris per sheet.</p>
      <fieldset className={styles.sheetChoices}><legend>Sheet yang diproses ({selected.length}/3)</legend>{sheets.map(sheet => <label key={sheet.name}><input type="checkbox" checked={selected.includes(sheet.name)} disabled={!!rabRowLimitError(sheet) || (!selected.includes(sheet.name) && selected.length >= 3)} onChange={e => { setSelected(current => e.target.checked ? [...current, sheet.name] : current.filter(name => name !== sheet.name)); setDuplicatesAccepted(false) }} /><span>{sheet.name}{sheet.hidden ? ' (tersembunyi)' : ''} · baris terakhir berisi: {sheet.lastRow.toLocaleString('id-ID')}{rabRowLimitError(sheet) && <small className={styles.problem}>{rabRowLimitError(sheet)}</small>}</span></label>)}</fieldset>
      {chosen.map(sheet => <SheetMapping key={sheet.name} sheet={sheet} mode={matchMode} onChange={mapping => changeMapping(sheet.name, mapping)} />)}
      {duplicates.length > 0 && <div className={styles.problem}><strong>Periksa kemungkinan rincian dan rekap terhitung ganda.</strong>{duplicates.map(text => <p key={text}>{text}</p>)}<label className={styles.checkbox}><input type="checkbox" checked={duplicatesAccepted} onChange={e => setDuplicatesAccepted(e.target.checked)} />Saya sudah memeriksa dan tetap memakai sheet yang dipilih.</label></div>}
      <div className={styles.actions}><button type="button" className={styles.primary} onClick={() => { void process() }}>Baca dan cocokkan</button><button type="button" onClick={reset}>Batalkan</button></div>
    </section>}
    {phase === 'results' && showUsage && <ComponentUsage rows={rows} onLoaded={usageLoaded} onBack={() => setShowUsage(false)} onDownload={() => { void download() }} exporting={exporting} />}
    {(phase === 'results' || phase === 'matching') && !showUsage && <div inert={restoring} aria-busy={restoring}>
      <div className={styles.resultBar}><div className={styles.resultTitle}><strong>{filename}</strong>{phase === 'results' && <p>{statusLine.text}</p>}</div><div className={styles.actions}>{phase === 'matching' ? null : <><button type="button" className={statusLine.done ? styles.primary : undefined} title={usageReport ? 'Termasuk rekap komponen' : undefined} onClick={() => { void download() }} disabled={exporting || !rows.length}>{exporting ? <span className={base.spinner} aria-hidden="true" /> : <DownloadSimple size={18} aria-hidden="true" />}{exporting ? 'Menyiapkan Excel…' : 'Unduh Excel'}</button><button type="button" disabled={recap.primary + recap.additional === 0} title={recap.primary + recap.additional === 0 ? 'Butuh minimal satu item cocok' : undefined} onClick={() => setUsageConfirm(true)}>Rekap komponen</button>{recap.pending > 0 && <button type="button" onClick={() => { void process(true) }}>Lanjutkan pencocokan</button>}{!rows.some(row => row.document) && <button type="button" onClick={() => { if (!dirty.current || window.confirm('Ubah pemetaan akan mengosongkan hasil dan keputusan manual. Lanjutkan?')) { setRows([]); setPhase('config'); setLegacyLimit(undefined); dirty.current = false } }}>Ubah pemetaan</button>}<button type="button" onClick={reset}>Ganti file</button><button type="button" onClick={() => setHelpOpen(true)}><Question size={18} aria-hidden="true" />Bantuan</button></>}</div></div>
      <div id="rab-tag-help" popover="auto" className={`${base.helpPopover} ${styles.tagHelp}`} role="note" aria-labelledby="rab-tag-help-title"><h3 id="rab-tag-help-title">Arti tag perbedaan</h3><p>Tag muncul di pasangan AHSP kalau ada hal yang perlu dicek. Arahkan kursor ke tag untuk melihat rinciannya.</p><dl>
        <div><dt><span className={styles.tag} data-kind="unit">Satuan beda</span> <span className={styles.tag} data-kind="unit">Satuan kosong</span></dt><dd>Satuan di Excel tidak sama dengan satuan AHSP, atau salah satunya kosong.</dd></div>
        <div><dt><span className={styles.tag} data-kind="spec">Spesifikasi beda</span></dt><dd>Angka dalam uraian (ukuran, mutu, ketebalan) berbeda atau tidak lengkap.</dd></div>
        <div><dt><span className={styles.tag} data-kind="method">Metode beda</span></dt><dd>Jenis atau metode pekerjaan berlawanan, misalnya manual dengan mekanis atau AC-WC dengan AC-BC.</dd></div>
        <div><dt><span className={styles.tag} data-kind="name">Uraian beda</span></dt><dd>Uraian tidak sama persis. Cek kelas mutu, ukuran, dan metode kerja. Contoh: K-225 dan K-300, 500 dan 600 mm, manual dan mekanis.</dd></div>
        <div><dt><span className={styles.tag} data-kind="warn">Analisis perlu ditinjau</span> <span className={styles.tag} data-kind="warn">2 komponen tidak dihitung</span></dt><dd>Data rincian MPTK di sistem belum lengkap atau belum terverifikasi, jadi daftar komponen bisa kurang.</dd></div>
        <div><dt><span className={styles.tag}>Tanpa rincian MPTK</span></dt><dd>Item ini tidak punya daftar tenaga, material, atau peralatan, misalnya biaya SMKK.</dd></div>
      </dl><button type="button" popoverTarget="rab-tag-help" popoverTargetAction="hide">Tutup</button></div>
      <div className={styles.tabs} aria-label="Kelompok hasil"><button type="button" aria-pressed={view === 'matched'} onClick={() => { setTab('matched'); setPage(1) }}>Cocok ({recap.primary + recap.additional})</button><button type="button" aria-pressed={view === 'unmatched'} onClick={() => { setTab('unmatched'); setPage(1) }}>Tidak cocok ({recap.total - recap.primary - recap.additional})</button>{recap.excluded > 0 && <button type="button" aria-pressed={view === 'excluded'} onClick={() => { setTab('excluded'); setPage(1) }}>Dikecualikan ({recap.excluded})</button>}</div>
      {view === 'excluded' && <section className={styles.excluded} aria-label="Baris dikecualikan">{recap.excludedReview > 0 && <p className={styles.help}>{recap.excludedReview} baris perlu diperiksa.</p>}<div className={styles.actions}><label className={styles.checkbox}><input type="checkbox" aria-label="Pilih semua baris dikecualikan" checked={selectedExcluded.length === excludedRows.length} disabled={phase === 'matching'} ref={el => { if (el) el.indeterminate = selectedExcluded.length > 0 && selectedExcluded.length < excludedRows.length }} onChange={e => setExcludedSelection(e.target.checked ? excludedRows.map(row => row.id) : [])} />Pilih semua</label><button type="button" disabled={!selectedExcluded.length || phase === 'matching'} onClick={includeSelected}>Masukkan {selectedExcluded.length} baris ke daftar pekerjaan</button></div><ul>{excludedRows.map(row => <li key={row.id}><label className={styles.excludeCheck}><input type="checkbox" aria-label={`Pilih ${row.name}, baris ${row.row}`} checked={excludedSelection.includes(row.id)} disabled={phase === 'matching'} onChange={e => setExcludedSelection(current => e.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} /></label><div><strong>{row.name}</strong><small>{row.sheet}!{row.source} · {row.exclusion}</small></div><button type="button" disabled={phase === 'matching'} onClick={() => openEdit(row, true)}>Ubah pengecualian</button></li>)}</ul></section>}
      {view !== 'excluded' && <>
      {view === 'unmatched' && recap.checkedMissing > 0 && <label className={styles.checkbox}><input type="checkbox" checked={hideChecked} onChange={e => { setHideChecked(e.target.checked); setPage(1) }} />Sembunyikan yang sudah diperiksa tanpa kecocokan ({recap.checkedMissing})</label>}
      <div aria-busy={phase === 'matching' || restoring} className={phase === 'matching' || restoring ? styles.busy : ''} inert={phase === 'matching' || restoring}>
        {!visible.length ? <p className={styles.empty}>{view === 'matched' ? 'Belum ada pasangan yang ditetapkan cocok.' : 'Tidak ada item pada kelompok ini.'}</p> : view === 'matched' ? <>{visible.some(r => r.candidate && rabPrimary(r.candidate)) && table(visible.filter(r => r.candidate && rabPrimary(r.candidate)), 'Regulasi utama · SE 47/2026 dan Permen 08/2023')}{visible.some(r => r.candidate && !rabPrimary(r.candidate)) && table(visible.filter(r => r.candidate && !rabPrimary(r.candidate)), 'Regulasi tambahan · terpisah dari persentase utama')}</> : table(visible, 'Perlu ditinjau dan belum ditemukan')}
      </div>
      <nav className={styles.pagination} aria-label="Halaman hasil"><button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Sebelumnya</button><span>Halaman {currentPage} / {pages} · {filtered.length} grup · {filtered.reduce((sum, row) => sum + members(row).length, 0)} kemunculan</span><button type="button" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Berikutnya</button></nav>
      </>}
    </div>}
    <dialog ref={editDialog} className={`${base.dialog} ${styles.dialog}`} aria-labelledby="edit-title" onCancel={closeEdit}>
      <div className={styles.modalHeader}><h2 id="edit-title">Periksa pembacaan item</h2><button type="button" onClick={closeEdit}>Tutup</button></div>
      {editing && draft && <form className={styles.modalBody} onSubmit={e => { e.preventDefault(); saveEdit() }}><p>{editing.sheet}!{editing.source} · Asli: {editing.originalName}</p>{editing.issues.length > 0 && <ul className={styles.problem}>{editing.issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul>}
        {inspectedItem ? <>{!editing.candidate && <p className={styles.help}>Komponen berikut milik kandidat terdekat; belum ditetapkan sebagai pasangan pekerjaan.</p>}{itemComponents(inspectedItem)}</> : <p className={styles.help}>Belum ada pasangan atau kandidat AHSP untuk menampilkan rincian MPTK.</p>}
        <div className={styles.editFields}>{Object.entries(fields).filter(([key]) => priced || ['code', 'name', 'unit'].includes(key)).map(([key, text]) => <label key={key}>{text}<input aria-label={text} type={['volume', 'price', 'total'].includes(key) ? 'number' : 'text'} placeholder={['volume', 'price', 'total'].includes(key) ? 'Contoh: 1250.5' : undefined} step="any" value={draft[key as keyof typeof fields]} onChange={e => setDraft({ ...draft, [key]: e.target.value })} />{key !== 'name' && <small>Sumber {editing.refs[key] || 'tidak dipetakan'}: {editing.raw[key] || 'Kosong'}</small>}</label>)}</div>
        
        {!editing.document && <button type="button" onClick={restoreReading}>Pulihkan isian dari sumber</button>}
        {!draft.excluded && members(editing).length > 1 && <><button type="button" onClick={() => openOccurrences(editing)}>Lihat {members(editing).length} kemunculan sebelum konfirmasi grup</button><label className={styles.checkbox}><input type="checkbox" checked={applyReadingGroup} onChange={e => setApplyReadingGroup(e.target.checked)} />Terapkan uraian, kode, dan konfirmasi pembacaan ke semua {members(editing).length} kemunculan. Satuan dan angka kemunculan lain tetap.</label></>}
        <label className={styles.checkbox}><input type="checkbox" checked={draft.excluded} onChange={e => setDraft({ ...draft, excluded: e.target.checked })} />Kecualikan dari daftar pekerjaan</label>{draft.excluded && <label>Alasan pengecualian<textarea aria-label="Alasan pengecualian" value={draft.exclusion} onChange={e => setDraft({ ...draft, exclusion: e.target.value })} required /></label>}
        <label className={styles.checkbox}><input type="checkbox" checked={draft.acknowledged} onChange={e => setDraft({ ...draft, acknowledged: e.target.checked })} />Data sudah sesuai dengan Excel</label>
        {editError && <p role="alert" className={styles.problem}>{editError}</p>}<p className={styles.help}>Item ini akan dicocokkan ulang.</p><button type="submit" className={styles.primary}>Simpan pemeriksaan</button>
      </form>}
    </dialog>
    <SidePanel open={!!searching} title="Cari pasangan pekerjaan" focusKey={searching?.id} onClose={closeSearch}>
      {searching && <div className={styles.searchPanel}><div className={styles.searchSection}><div className={styles.searchHeading}><p>Uraian sumber: <strong>{searching.name}</strong></p><button type="button" className={styles.chevron} aria-expanded={searchFormOpen} aria-controls="rab-search-form" aria-label={searchFormOpen ? 'Lipat pengaturan pencarian' : 'Buka pengaturan pencarian'} onClick={() => setSearchFormOpen(open => !open)}><CaretDown size={18} aria-hidden="true" /></button></div><form id="rab-search-form" hidden={!searchFormOpen} onSubmit={e => { e.preventDefault(); void runSearch() }}><div className={styles.searchOptions}><label>Metode<select aria-label="Metode" value={mode} disabled={searchLoading} onChange={e => setMode(e.target.value as typeof mode)}><option value="like">Like-match</option><option value="phrases">Gabungan frasa</option></select></label><label>Filter satuan<select aria-label="Filter satuan" value={searchUnit} disabled={searchLoading} onChange={e => { setSearchUnit(e.target.value); setSuggestionPage(1) }}><option value="">Semua satuan</option>{suggestionUnits.map(unit => <option key={unit} value={unit}>{unit}</option>)}</select></label></div><label>Kata kunci<textarea aria-label="Kata kunci" maxLength={1000} value={query} disabled={searchLoading} onChange={e => setQuery(e.target.value)} /></label><p className={styles.help}>Tulis minimal dua frasa. Pakai &quot;tanda kutip&quot; untuk satu frasa. Satuan sumber: {searching.unit || 'kosong'}.</p><button type="submit" disabled={searchLoading}>{searchLoading && <span className={base.spinner} aria-hidden="true" />}Cari kandidat</button></form></div>{searchError && <p role="alert" className={styles.problem}>{searchError}</p>}
        <p className={base.loadingIndicator} role="status" aria-atomic="true">{searchLoading ? <><span className={base.spinner} aria-hidden="true" />Menyiapkan kandidat…</> : `Ditemukan ${filteredSuggestions.length} kandidat · Metode ${resultMethod === 'like' ? 'like-match' : 'gabungan frasa'}${searchUnit ? ` · Satuan ${searchUnit}` : ''}`}</p>
        {!searchLoading && <div aria-label="Kandidat pekerjaan">{candidateList(filteredSuggestions.slice((suggestionPage - 1) * 10, suggestionPage * 10), searching)}{!filteredSuggestions.length && <p className={styles.empty}>Belum ada kandidat. Ubah kata kunci, metode pencarian, atau filter satuan.</p>}
        {filteredSuggestions.length > 10 && <nav className={styles.pagination} aria-label="Halaman kandidat"><button type="button" disabled={suggestionPage <= 1} onClick={() => setSuggestionPage(n => n - 1)}>Sebelumnya</button><span>{suggestionPage} / {Math.ceil(filteredSuggestions.length / 10)}</span><button type="button" disabled={suggestionPage * 10 >= filteredSuggestions.length} onClick={() => setSuggestionPage(n => n + 1)}>Berikutnya</button></nav>}</div>}
      </div>}
    </SidePanel>
    <dialog ref={confirmDialog} className={`${base.dialog} ${styles.dialog}`} aria-labelledby="confirm-title" onCancel={closeConfirm}>
      <div className={styles.modalHeader}><h2 id="confirm-title">Gunakan pasangan ini?</h2><button type="button" onClick={closeConfirm}>Tutup</button></div>
      {pending && <div className={styles.modalBody}><table className={styles.compareTable}><thead><tr><th scope="col"><span className={styles.srOnly}>Data</span></th><th scope="col">Pekerjaan dari Excel</th><th scope="col">Pasangan AHSP</th></tr></thead><tbody>{compareRows(pending.row, pending.candidate).map(item => <tr key={item.label} data-match={item.match}><th scope="row">{item.label}</th><td>{item.excel || '-'}</td><td>{item.ahsp || '-'}{item.match && <span className={styles.srOnly}> ({item.match === 'same' ? 'sama' : 'berbeda'})</span>}</td></tr>)}</tbody></table>
        <p>Berlaku untuk <strong>{members(pending.row).length} kemunculan</strong> dengan nama dan kode sama.{priced && ' Volume, harga, dan total tetap dari sumber.'}</p>
        {!rabPrimary(pending.candidate) && <p className={styles.problem}>{pending.candidate.regulation_status || 'Referensi tambahan'}. Pilihan ini masuk tabel dan persentase tambahan.</p>}
        {members(pending.row).some(row => rabDifferences(row, pending.candidate).length > 0) && <><ul className={`${styles.problem} ${styles.differenceList}`}>{[...new Set(members(pending.row).flatMap(row => rabDifferences(row, pending.candidate)))].map(text => text.startsWith('Uraian berbeda') ? <li key={text}>Uraian berbeda. Cek:<ul className={styles.subpoints}><li>Kelas mutu<small>Contoh: K-225 dan K-300</small></li><li>Ukuran<small>Contoh: 500 dan 600 mm</small></li><li>Metode kerja<small>Contoh: manual dan mekanis</small></li></ul></li> : <li key={text}>{text}</li>)}</ul><label>Penyelesaian perbedaan dan alasan memilih (opsional)<textarea aria-label="Penyelesaian perbedaan dan alasan memilih" value={resolution} onChange={e => setResolution(e.target.value)} /></label></>}
        <div className={styles.actions}><button type="button" onClick={closeConfirm}>Batalkan</button><button type="button" className={styles.primary} disabled={!groupReviewed(pending.row)} onClick={confirmCandidate}><Check size={18} aria-hidden="true" />Konfirmasi dan gunakan</button></div>
      </div>}
    </dialog>
    <dialog ref={occurrenceDialog} className={`${base.dialog} ${styles.dialog}`} aria-labelledby="occurrence-title" onCancel={closeOccurrences}>
      <div className={styles.modalHeader}><h2 id="occurrence-title">Kemunculan item pekerjaan</h2><button type="button" onClick={closeOccurrences}>Tutup</button></div>
      {occurrences && <div className={styles.modalBody}><p><strong>{occurrences.name}</strong> · {occurrences.code || 'Tanpa kode'} · {members(occurrences).length} kemunculan</p><p className={styles.help}>Nama dan kode sama persis. Satuan dan angka tetap mengikuti masing-masing baris sumber.</p><ul className={styles.occurrenceList}>{members(occurrences).slice((occurrencePage-1)*25, occurrencePage*25).map(row => <li key={row.id}><strong>{row.sheet}!{row.source} · baris {row.row}</strong><small>{label(row)}</small>{priced ? <dl className={styles.numbers}><div><dt>Volume / satuan</dt><dd>{value(row.volume)} {row.unit}</dd></div><div><dt>Harga Satuan (Rupiah)</dt><dd>{row.price === null ? 'Kosong' : rabMoney(row.price)}</dd></div><div><dt>Total harga (Rp)</dt><dd>{row.total === null ? 'Kosong' : rabMoney(row.total)}</dd></div></dl> : <small>Satuan: {row.unit || 'kosong'}</small>}{row.candidate && <p>{row.candidate.code} · {row.candidate.name} · {row.candidate.regulation}</p>}<button type="button" onClick={() => { closeOccurrences(); closeEdit(); openEdit(row) }}>Periksa baris {row.row}</button></li>)}</ul><nav className={styles.pagination} aria-label="Halaman kemunculan"><button type="button" disabled={occurrencePage <= 1} onClick={() => setOccurrencePage(page => page-1)}>Sebelumnya</button><span>{occurrencePage} / {Math.max(1, Math.ceil(members(occurrences).length/25))}</span><button type="button" disabled={occurrencePage*25 >= members(occurrences).length} onClick={() => setOccurrencePage(page => page+1)}>Berikutnya</button></nav></div>}
    </dialog>
    <div className={base.copyToastRegion} role="status" aria-live="polite" aria-atomic="true">{toast && <div className={`${base.copyToast} ${styles.toast}`}><Check size={20} aria-hidden="true" /><p>{toast.text}</p><button type="button" aria-label="Tutup notifikasi" onClick={() => setToast(null)}><X size={18} aria-hidden="true" /></button></div>}</div>
  </div></main>
}
