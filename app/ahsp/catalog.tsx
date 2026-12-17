'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Archive, Check, Copy, Hammer, ListChecks, PushPin, WarningCircle, X } from '@phosphor-icons/react'
import { AHSP_CATALOG_REGULATIONS, AHSP_ARCHIVED_REGULATION, AHSP_ARCHIVE_NOTICE, ahspPhraseSearchError, verificationLabels, ahspVerificationStatus, calculateAhsp, parseAhspNumber, AHSP_SMKK_UNIT_ID, parseAhspSearch, ahspTypeLabel, formatAhspItemCopy, formatAhspDifference, type AhspSearchStats, type AhspTypeCount, type AhspItem, type AhspSummary, type AhspOptions, type AhspSource } from '@/lib/ahsp'
import styles from './catalog.module.css'
import swiss from './swiss-red.module.css'
import AppearancePicker, { useAhspAppearance } from './appearance'
import AnalysisSubmission from './analysis-submission'
import SourcePages from './source-pages'
import SearchSummary from './search-summary'
import InitialPreloader from './initial-preloader'
import PageSlider from './page-slider'
import ArchiveAction from './archive-action'
import NumberInput from './number-input'
import { requestAhsp } from '@/lib/ahspRequest'

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 5 })
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 2 })
const money = (n: number | null) => n === null ? 'Belum dihitung' : rupiah.format(n)
const groupNames = { tenaga: 'Tenaga kerja', bahan: 'Bahan', alat: 'Peralatan', smkk: 'Komponen biaya SMKK' }
const analysisLabels = { extracted: 'Komponen tersedia', needs_review: 'Analisis perlu ditinjau', unavailable: 'Analisis belum tersedia' }
const initialFilters = { q: '', multiple: '', field: '', division: '', unit: '', regulation: '', match: 'like', sipasti: '' }
const fieldOrder = ['Umum', 'Sumber Daya Air', 'Bina Marga', 'Cipta Karya / Perumahan', 'SMKK']

export default function AhspCatalog() {
  const appearance = useAhspAppearance()
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [useAdvanced, setUseAdvanced] = useState(false)
  const [draftAdvanced, setDraftAdvanced] = useState(false)
  const [searchStats, setSearchStats] = useState<AhspSearchStats | null>(null)
  const [matchedTypes, setMatchedTypes] = useState<AhspTypeCount[]>([])
  const [filters, setFilters] = useState(initialFilters)
  const [searchValidation, setSearchValidation] = useState('')
  const [appliedFilters, setAppliedFilters] = useState(initialFilters)
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<AhspSummary[]>([])
  const [options, setOptions] = useState<AhspOptions | null>(null)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [firstLoadComplete, setFirstLoadComplete] = useState(false)
  const [preloading, setPreloading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [copiedId, setCopiedId] = useState('')
  const [copyNotice, setCopyNotice] = useState<{ text: string; error: boolean } | null>(null)
  const [selected, setSelected] = useState<AhspSummary | null>(null)
  const [submissionOpen, setSubmissionOpen] = useState(false)
  const [headerPinned, setHeaderPinned] = useState(false)
  const [itemDetail, setDetail] = useState<AhspItem | null>(null)
  const [referenceTarget, setReferenceTarget] = useState<AhspItem | null>(null)
  const [referenceReady, setReferenceReady] = useState(false)
  const [sourceView, setSourceView] = useState<'analysis' | 'origin'>('analysis')
  const [detailError, setDetailError] = useState('')
  const [detailRetry, setDetailRetry] = useState(0)
  const [tab, setTab] = useState<'calculation' | 'source'>('calculation')
  const [prices, setPrices] = useState<Record<string, string>>({})
  const [coefficients, setCoefficients] = useState<Record<string, string>>({})
  const [volume, setVolume] = useState('1')
  const [overhead, setOverhead] = useState('')
  const [showSources, setShowSources] = useState(false)
  const [submissionDirty, setSubmissionDirty] = useState(false)
  const [resultOpen, setResultOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const resultsAnchor = useRef<HTMLElement>(null)
  const searchAnchor = useRef<HTMLFormElement>(null)
  const debounceInput = useRef(false)
  const optionsRef = useRef<AhspOptions | null>(null)

  useEffect(() => {
    if (!copyNotice) return
    const timer = setTimeout(() => { setCopyNotice(null); setCopiedId('') }, 3000)
    return () => clearTimeout(timer)
  }, [copyNotice])

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const active = appliedFilters
        const multiple = useAdvanced && parseAhspSearch(active.multiple, active.match).length > 0
        const params = new URLSearchParams({
          q: multiple ? active.multiple : active.q,
          mode: multiple ? 'multiple' : 'single',
          scope: useAdvanced && active.match !== 'phrases' ? 'all' : 'jobs',
          match: active.match,
          sipasti: active.sipasti,
          field: active.field,
          division: active.division,
          unit: active.unit,
          regulation: active.regulation,
          page: String(page),
          options: optionsRef.current ? '0' : '1',
        })
        const { response, body } = await requestAhsp(`/api/ahsp?${params}`, { signal: controller.signal }, 'Katalog gagal dimuat.')
        if (!response.ok) throw new Error(body.error || 'Katalog gagal dimuat.')
        if (controller.signal.aborted) return
        setItems(body.items)
        setTotal(body.total)
        setSearchStats(body.search_stats ?? null)
        setMatchedTypes(body.matched_types ?? [])
        if (body.options) {
          setOptions(body.options)
          optionsRef.current = body.options
        }
      } catch (e) {
        if (!controller.signal.aborted) { setError(e instanceof Error ? e.message : 'Katalog gagal dimuat.'); setItems([]) }
      } finally { if (!controller.signal.aborted) { setLoading(false); setFirstLoadComplete(true) } }
    }, debounceInput.current ? 200 : 0)
    return () => { clearTimeout(timer); controller.abort() }
  }, [appliedFilters, page, retry, useAdvanced])

  useEffect(() => {
    if (!selected) return
    const controller = new AbortController()
    requestAhsp(`/api/ahsp?id=${selected.id}`, { signal: controller.signal }, 'Analisis gagal dimuat.').then(({ response, body }) => {
      if (!response.ok) throw new Error(body.error || 'Analisis gagal dimuat.')
      if (!controller.signal.aborted) { setDetail(body.item); setReferenceTarget(body.reference_target ?? null); setReferenceReady(body.reference_ready === true) }
    }).catch(e => { if (!controller.signal.aborted) setDetailError(e instanceof Error ? e.message : 'Analisis gagal dimuat.') })
    if (!dialog.current?.open) dialog.current?.showModal()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { controller.abort(); document.body.style.overflow = previousOverflow }
  }, [selected, detailRetry])

  const beginList = () => { setLoading(true); setError('') }
  const resetFilters = () => {
    beginList()
    setSearchValidation('')
    debounceInput.current = false
    setFilters({ ...initialFilters })
    setAppliedFilters({ ...initialFilters })
    setPage(1)
    setShowAdvanced(false)
    setUseAdvanced(false)
    setDraftAdvanced(false)
  }
  const openItem = (item: AhspSummary) => { setDetail(null); setReferenceTarget(null); setReferenceReady(false); setSourceView('analysis'); setDetailError(''); setTab('calculation'); setPrices({}); setCoefficients({}); setVolume('1'); setOverhead(''); setSubmissionOpen(false); setSubmissionDirty(false); setResultOpen(false); setSelected(item) }
  const copyText = async (text: string, label: string, id = '') => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setCopyNotice({ text: `${label} tersalin.`, error: false })
    } catch {
      setCopiedId('')
      setCopyNotice({ text: 'Data gagal disalin. Periksa izin clipboard browser, lalu coba lagi.', error: true })
    }
  }
  const copyItem = (item: AhspSummary) => {
    return copyText(formatAhspItemCopy(item), `Data ${item.code || item.name}`, item.id)
  }
  // Buttons and dropdowns apply at once and keep the search in force; only the multi-item text and its method wait for Cari.
  const applyChoice = (patch: Partial<typeof initialFilters>) => {
    beginList()
    debounceInput.current = false
    setPage(1)
    setFilters(current => ({ ...current, ...patch }))
    setAppliedFilters(current => ({ ...current, ...patch }))
  }
  const changeFilter = (key: keyof typeof filters, value: string) => {
    setSearchValidation('')
    if (key === 'multiple' || key === 'match') {
      setFilters(current => ({ ...current, [key]: value }))
      setDraftAdvanced(true)
    } else if (key === 'q') {
      beginList()
      setPage(1)
      debounceInput.current = true
      setUseAdvanced(false)
      setDraftAdvanced(false)
      setFilters(current => ({ ...current, q: value }))
      setAppliedFilters(current => ({ ...current, q: value, multiple: '', match: 'like' }))
    } else applyChoice({ [key]: value })
  }
  const changeField = (field: string) => {
    if (field !== appliedFilters.field) applyChoice({ field, division: '' })
  }
  const changeMatchStatus = (status: string) => {
    if (!loading) applyChoice({ sipasti: appliedFilters.sipasti === status ? '' : status })
  }
  const viewResults = () => {
    resultsAnchor.current?.scrollIntoView({ block: 'start', behavior: 'auto' })
    resultsAnchor.current?.focus({ preventScroll: true })
  }
  const applySearch = (advanced = draftAdvanced) => {
    if (advanced && filters.match === 'phrases') {
      const validation = ahspPhraseSearchError(filters.multiple)
      if (validation) { setSearchValidation(validation); return }
    }
    setSearchValidation('')
    beginList()
    debounceInput.current = false
    setUseAdvanced(advanced)
    setDraftAdvanced(advanced)
    setAppliedFilters(advanced ? { ...filters } : { ...filters, multiple: '', match: 'like' })
    setPage(1)
    setRetry(n => n + 1)
    setShowAdvanced(false)
    requestAnimationFrame(viewResults)
  }
  const editSearch = () => {
    setShowAdvanced(true)
    setDraftAdvanced(true)
    requestAnimationFrame(() => {
      searchAnchor.current?.scrollIntoView({ block: 'start', behavior: 'auto' })
      searchAnchor.current?.querySelector('textarea')?.focus({ preventScroll: true })
    })
  }
  const toggleAdvanced = () => {
    setShowAdvanced(!showAdvanced)
    if (!showAdvanced) setDraftAdvanced(true)
    else if (!useAdvanced && !filters.multiple.trim()) setDraftAdvanced(false)
  }
  const close = () => { dialog.current?.close(); setSelected(null); setDetail(null); setSubmissionOpen(false) }
  const hasUnsavedInput = () => submissionDirty || volume !== '1' || overhead !== '' || Object.values(prices).some(Boolean) || Object.values(coefficients).some(Boolean)
  const confirmDiscard = () => !hasUnsavedInput() || window.confirm('Isian pada rincian ini belum disimpan dan akan hilang. Lanjutkan?')
  const requestClose = () => { if (confirmDiscard()) close() }
  const reference = itemDetail?.analysis_origin === 'sipasti' ? null : itemDetail?.analysis_reference
  const detail = reference ? (referenceReady && referenceTarget ? referenceTarget : itemDetail ? { ...itemDetail, analysis_status: 'needs_review' as const } : null) : itemDetail
  const documentItem = sourceView === 'origin' && itemDetail && reference
    ? { ...itemDetail, source_id: reference.source_id, page_from: reference.source_page, page_to: reference.source_page, source_text: reference.citation }
    : sourceView === 'origin' ? itemDetail : referenceTarget ?? itemDetail
  const fieldSources: Record<string, string> = { 'Sumber Daya Air': '10901', 'Bina Marga': '10903', 'Cipta Karya / Perumahan': '10904', SMKK: '10899', Umum: 'permen08-2023' }
  const source = options?.sources.find(s => s.id === documentItem?.source_id) ?? (documentItem?.regulation === AHSP_ARCHIVED_REGULATION || documentItem?.regulation === 'SPTJM' ? undefined : options?.sources.find(s => s.id === (documentItem?.regulation === 'PERMEN 08/2023' ? 'permen08-2023' : fieldSources[documentItem?.field ?? ''])))
  const result = detail ? calculateAhsp(detail, {
    volume: parseAhspNumber(volume), overhead: detail.field === 'SMKK' ? 0 : parseAhspNumber(overhead),
    prices: Object.fromEntries(Object.entries(prices).map(([id, value]) => [id, parseAhspNumber(value, 'rupiah')])),
    coefficients: Object.fromEntries(Object.entries(coefficients).map(([id, value]) => [id, parseAhspNumber(value)])),
  }) : null
  const unreadable = (value: string, kind: 'angka' | 'rupiah' = 'angka') => value.trim() !== '' && parseAhspNumber(value, kind) === null
  const hasUnreadableInput = unreadable(volume) || unreadable(overhead) || Object.values(prices).some(value => unreadable(value, 'rupiah')) || Object.values(coefficients).some(value => unreadable(value))
  const pages = Math.max(1, Math.ceil(total / 30))
  const smkk = detail?.field === 'SMKK'
  const incomplete = !!detail && !smkk && (detail.analysis_status !== 'extracted' || ahspVerificationStatus(detail) === 'needs_review')
  // Same rule as calculateAhsp: an unreviewed breakdown blocks the total, except an SMKK item priced as one line.
  const blocked = !!detail && detail.analysis_status !== 'extracted' && !(smkk && detail.components.length === 0)
  const quantityLabel = smkk ? 'Kuantitas biaya' : 'Volume pekerjaan'
  const visibleGroups = (['tenaga', 'bahan', 'alat', 'smkk'] as const).filter(group => smkk ? group === 'smkk' : group !== 'smkk')
  const presentGroups = visibleGroups.filter(group => detail?.components.some(c => c.group === group))
  const absentGroups = visibleGroups.filter(group => !detail?.components.some(c => c.group === group))
  const subtotal = (group: string) => {
    const rows = result?.rows.filter(row => row.group === group) ?? []
    return rows.some(row => row.amount === null) ? null : rows.reduce((sum, row) => sum + (row.amount ?? 0), 0)
  }
  const missingPrices = result?.rows.filter(row => row.price === null || row.price === undefined).length ?? 0
  const missingCoefficients = result?.rows.filter(row => row.activeCoefficient === null || row.activeCoefficient === undefined).length ?? 0
  const missingInputs = [missingPrices > 0 && `${missingPrices} harga`, missingCoefficients > 0 && `${missingCoefficients} koefisien`, !smkk && !overhead.trim() && 'biaya umum', !volume.trim() && 'volume'].filter(Boolean)
  const resultMessage = !result?.errors.length ? ''
    : blocked ? 'Analisis belum lengkap atau masih perlu ditinjau.'
      : hasUnreadableInput ? 'Perbaiki isian yang ditandai tidak terbaca.'
        : missingInputs.length ? `Belum diisi: ${missingInputs.join(', ')}.`
          : Array.from(new Set(result.errors)).slice(0, 2).join(' ')
  const verification = ahspVerificationStatus(itemDetail ?? selected ?? {})
  const notes = itemDetail?.verification_notes ?? []
  const differences = itemDetail?.master_provenance?.differences ?? []
  const checkedOn = itemDetail?.master_provenance?.checked_at
  const reviewHeadline = notes[0]?.split(/;|\.\s/)[0].replace(/\.$/, '')
  // A single one-sentence note is already shown whole in the headline, so there is nothing to open.
  const expandable = differences.length > 0 || notes.length > 1 || (notes.length === 1 && `${reviewHeadline}.` !== notes[0])
  const differenceList = differences.length > 0 && <><h3>Perbedaan dengan katalog sebelumnya ({differences.length})</h3><ul>{differences.map((difference, index) => <li key={index}>{formatAhspDifference(difference)}</li>)}</ul></>
  const divisions = options?.divisions.filter(d => !filters.field || d.field === filters.field) ?? []
  const checkedAt = options?.sources[0]?.checked_at
  const searchTerms = parseAhspSearch(filters.multiple, filters.match)
  const advancedPending = useAdvanced ? filters.multiple !== appliedFilters.multiple || filters.match !== appliedFilters.match : draftAdvanced && !!filters.multiple.trim()
  const multipleReleased = !useAdvanced && !draftAdvanced && !!filters.q && !!filters.multiple.trim()
  const refined = useAdvanced || !!appliedFilters.division || !!appliedFilters.unit
  const catalogFields = [...(options?.fields ?? [])].sort((a, b) => {
    const rank = (field: string) => fieldOrder.includes(field) ? fieldOrder.indexOf(field) : fieldOrder.length
    return rank(a) - rank(b) || a.localeCompare(b, 'id-ID')
  })

  return <main className={`${styles.page} ${swiss.page}`} data-theme={appearance.mode} data-palette={appearance.palette}>
    {preloading && <InitialPreloader pending={!firstLoadComplete} onExit={setPreloading} />}
    <div className={styles.container} inert={preloading} aria-busy={preloading}>
      <header className={styles.header} data-ahsp-header>
        <Link href="/menu" className={styles.back}>Personal Tools / Menu</Link>
        <div data-ahsp-heading><h1>Katalog AHSP</h1><p>Item pekerjaan, komponen analisis, dan perhitungan biaya.</p></div>
        <div className={swiss.headerTools}>
          <AppearancePicker appearance={appearance} />
          <Link href="/ahsp/approval" className={swiss.approvalIcon} title="Approval analisis"><ListChecks size={20} aria-hidden="true" />Approval</Link>
          <Link href="/ahsp/arsip" className={swiss.approvalIcon} title="Arsip item pekerjaan"><Archive size={20} aria-hidden="true" />Arsip</Link>
        </div>
        <div className={styles.regulation} data-ahsp-regulation><strong>Edisi 2026</strong><span>SE 47/2026 dan Permen PUPR 8/2023</span></div>
      </header>

      <div className={styles.context} data-ahsp-navigation>
        <Link href="/ahsp/mptk" className={styles.mptkButton} data-ahsp-nav>Rekapitulasi MPTK</Link>
        <Link href="/ahsp/rab" className={styles.mptkButton} data-ahsp-nav>Pencocokan AHSP</Link>
        <span>{options ? `${number.format(options.total)} pekerjaan unik${options.version_total ? ` · ${number.format(options.version_total)} versi/sumber` : ''} (termasuk arsip)` : ''}</span>
        <button type="button" aria-expanded={showSources} onClick={() => setShowSources(v => !v)}>Sumber dan cakupan data</button>
      </div>
      {showSources && <section className={styles.sources} data-ahsp-panel aria-label="Sumber dan cakupan">
        <h2>Dokumen dan hasil inventarisasi</h2>
        <p>Katalog memuat SE 47/2026 serta bidang Umum dan SMKK dari Permen 8/2023. SE 182/2025 tersedia sebagai arsip. Master SPTJM dari ekspor SIPASTI tersedia melalui filter Regulasi dengan status Need re-verified; rincian komponen, koefisien, dan rumusnya belum tersedia.</p>
        {checkedAt && <p>Dokumen diperiksa: {new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(new Date(checkedAt))}.</p>}
        {options?.analysis.map(a => <p key={a.status}>{analysisLabels[a.status as keyof typeof analysisLabels]}: {number.format(a.count)} item.</p>)}
        {!!options?.types?.length && <><h3 className={styles.typeHeading}>Jenis item dalam katalog</h3><p>{options.types.map(type => `${ahspTypeLabel(type.type)}: ${number.format(type.count)}`).join(' · ')}.</p><p>Normatif dan Informatif mengikuti daftar lampiran untuk item hasil inventarisasi, atau label ekspor untuk item tambahan SIPASTI. SMKK SE 47/2026 mengikuti kelompok A.7 pada daftar isi Lampiran V, halaman PDF 4. Jenis SMKK Permen 8/2023 mengikuti ekspor SIPASTI; rincian lampirannya belum terpetakan. Label yang belum terpetakan ditampilkan sebagai belum teridentifikasi.</p></>}
        <ul>{options?.sources.map(s => <li key={s.id}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> ({number.format(s.page_count)} halaman)</li>)}</ul>
        {!options && <p>Informasi cakupan muncul setelah database dan impor tersedia.</p>}
      </section>}

      <div className={styles.workspace}>
      <form ref={searchAnchor} className={styles.filters} data-ahsp-panel data-ahsp-form onSubmit={e => { e.preventDefault(); applySearch() }} aria-label="Filter katalog">
        <div className={styles.basicFilters}>
          <label>
            Cari satu item
            <input type="search" aria-label="Cari satu item" value={filters.q} onChange={e => changeFilter('q', e.target.value)} placeholder="Nama pekerjaan atau kode AHSP" maxLength={240} />
            {useAdvanced && parseAhspSearch(appliedFilters.multiple).length > 0 && <span className={styles.searchHelp}>Pencarian banyak item aktif.</span>}
          </label>
          <label>
            Regulasi
            <select value={filters.regulation} onChange={e => changeFilter('regulation', e.target.value)}>
              <option value="">Semua regulasi aktif</option>
              {AHSP_CATALOG_REGULATIONS.map(regulation => <option key={regulation} value={regulation}>{regulation}{regulation === AHSP_ARCHIVED_REGULATION && ' (arsip)'}</option>)}
            </select>
          </label>
        </div>
        <fieldset className={styles.fieldFilters}>
          <legend>Bidang</legend>
          <div className={styles.fieldOptions}>
            <button type="button" disabled={!options} aria-pressed={filters.field === ''} onClick={() => changeField('')}>Semua ({options ? number.format(options.total) : '…'})</button>
            {catalogFields.map(field => {
              const count = options?.field_counts?.find(entry => entry.field === field)?.count
              return <button key={field} type="button" aria-pressed={filters.field === field} onClick={() => changeField(field)}>{field} ({typeof count === 'number' ? number.format(count) : '…'})</button>
            })}
          </div>
          <p className={styles.searchHelp}>Angka tombol: pekerjaan unik di semua regulasi, termasuk SE 182/2025 (arsip) dan SPTJM, sebelum filter. Jumlah hasil di daftar mengikuti filter; bawaannya hanya regulasi aktif.</p>
        </fieldset>
        <fieldset className={styles.sipastiFilters} aria-label="Kecocokan Data">
          <legend><span className={styles.matchHeading}>Kecocokan Data <button type="button" className={styles.helpButton} popoverTarget="ahsp-match-info" aria-label="Tentang Kecocokan Data"><span aria-hidden="true">?</span></button></span></legend>
          <div id="ahsp-match-info" popover="auto" className={styles.helpPopover} role="note" aria-labelledby="ahsp-match-info-title">
            <h3 id="ahsp-match-info-title">Kecocokan Data</h3>
            <p>Verified berarti identitas pekerjaan dan regulasinya lulus rekonsiliasi terhadap JSON SIPASTI serta rincian analisisnya lengkap. Item SMKK tidak diwajibkan memiliki komponen.</p>
            <p>Need re-verified berarti terdapat perbedaan, pasangan yang belum pasti, atau rincian yang masih perlu diperiksa. Alasannya tersedia di rincian pekerjaan.</p>
            <p>Filter langsung memperbarui hasil. Klik filter aktif lagi untuk menampilkan semua status.</p>
            <button type="button" popoverTarget="ahsp-match-info" popoverTargetAction="hide">Tutup penjelasan</button>
          </div>
          <div className={styles.fieldOptions}>
            {Object.entries(verificationLabels).map(([status, label]) => <button key={status} type="button" data-verification={status} disabled={loading} aria-pressed={appliedFilters.sipasti === status} onClick={() => changeMatchStatus(status)}>{loading && appliedFilters.sipasti === status && <span className={styles.spinner} aria-hidden="true" />}{label}</button>)}
            <span className={styles.loadingIndicator} role="status" aria-atomic="true">{loading && <>{!appliedFilters.sipasti && <span className={styles.spinner} aria-hidden="true" />}Memperbarui data…</>}</span>
          </div>
        </fieldset>
        {advancedPending && <p className={styles.searchHelp} role="status">Teks pencarian banyak item belum diterapkan. {showAdvanced ? 'Klik Cari' : 'Buka pencarian lanjutan dan klik Cari'} untuk memperbarui hasil.</p>}
        {multipleReleased && <p className={styles.searchHelp} role="status">Pencarian banyak item dilepas selama mencari satu item. Klik Cari di pencarian lanjutan untuk memakainya lagi.</p>}
        <div className={styles.filterTools}>
          <button type="button" aria-expanded={showAdvanced} aria-controls="ahsp-advanced" onClick={toggleAdvanced}>{showAdvanced ? 'Tutup pencarian lanjutan' : 'Pencarian lanjutan'}{!showAdvanced && refined && <span className={styles.activeFilter}> Filter aktif</span>}</button>
          <button type="button" className={styles.reset} onClick={resetFilters}>Reset pencarian</button>
        </div>
        {showAdvanced && <section id="ahsp-advanced" className={styles.advanced} aria-label="Pencarian lanjutan">
          <p className={styles.searchHelp}>Divisi dan satuan langsung berlaku. Teks banyak item berlaku setelah Cari.</p>
          <div className={styles.advancedFields}>
            <div className={styles.search}>
              <div className={styles.searchEntryHeader}>
                <label htmlFor="ahsp-multiple">{filters.match === 'phrases' ? 'Cari gabungan frasa dalam nama pekerjaan' : 'Cari banyak item atau komponen'}</label>
                <div className={styles.matchMode} role="group" aria-label="Mode pencocokan">
                  {([['like', 'Like-match'], ['exact', 'Exact-match'], ['phrases', 'Gabungan frasa']] as const).map(([mode, label]) => <button key={mode} type="button" aria-pressed={filters.match === mode} onClick={() => changeFilter('match', mode)}>{label}</button>)}
                </div>
              </div>
              <div className={styles.searchInputRow}>
                <textarea id="ahsp-multiple" value={filters.multiple} onChange={e => changeFilter('multiple', e.target.value)} placeholder={filters.match === 'phrases' ? '"Mobilisasi dan Demobilisasi" "Alat Berat" "Excavator"' : 'Petugas pengatur lalu lintas\nPeralatan P3K\nRambu petunjuk'} rows={4} maxLength={6000} aria-invalid={!!searchValidation} aria-describedby={`ahsp-search-help ahsp-match-help${searchValidation ? ' ahsp-search-validation' : ''}`} />
                <button type="button" className={styles.searchSubmit} disabled={loading} onClick={() => applySearch(true)}>{loading && <span className={styles.spinner} aria-hidden="true" />}Cari{searchTerms.length > 1 ? ` ${searchTerms.length} ${filters.match === 'phrases' ? 'frasa' : 'istilah'}` : ''}</button>
              </div>
              <p id="ahsp-search-help" className={styles.searchHelp}>{filters.match === 'phrases' ? 'Gunakan tanda kutip untuk mengelompokkan frasa. Kata tanpa tanda kutip dihitung terpisah. Maksimal 50 frasa.' : <>Pisahkan dengan baris baru, titik koma, atau {'\\'}. Koma menjadi bagian teks pencarian. Maksimal 50 istilah.</>}</p>
              <p id="ahsp-match-help" className={styles.searchHelp}>{filters.match === 'phrases' ? 'Menampilkan pekerjaan yang namanya mengandung minimal 2 frasa berbeda, tanpa membedakan huruf besar dan kecil. Kecocokan terbanyak ditampilkan lebih dulu.' : filters.match === 'exact' ? 'Nama atau kode harus cocok seluruhnya, tanpa membedakan huruf besar dan kecil.' : 'Mencari sebagian nama atau kode pekerjaan dan komponen.'}{searchTerms.length > 0 && ` ${searchTerms.length} ${filters.match === 'phrases' ? 'frasa' : 'istilah'}.`}</p>
              {searchValidation && <p id="ahsp-search-validation" role="alert">{searchValidation}</p>}
            </div>
            <div className={styles.refinementFields}>
            <label>
              Divisi
              <select value={filters.division} onChange={e => changeFilter('division', e.target.value)}>
                <option value="">Semua divisi</option>
                {Array.from(new Set(divisions.map(entry => entry.division))).map(division => <option key={division}>{division}</option>)}
              </select>
            </label>
            <label>
              Satuan
              <select value={filters.unit} onChange={e => changeFilter('unit', e.target.value)}>
                <option value="">Semua satuan</option>
                {options?.units.map(unit => <option key={unit}>{unit}</option>)}
              </select>
            </label>
            </div>
          </div>
        </section>}
      </form>

      <section ref={resultsAnchor} tabIndex={-1} className={styles.resultsArea} aria-label="Daftar pekerjaan" aria-busy={loading}>
        <div className={styles.listHeading}><div className={styles.listTitle}><h2>Item pekerjaan</h2>{useAdvanced && <button type="button" className={styles.editSearch} onClick={editSearch}>Ubah pencarian</button>}</div><span className={styles.loadingIndicator} role="status" aria-atomic="true">{loading && <span className={styles.spinner} aria-hidden="true" />}{loading ? 'Memuat katalog…' : error ? 'Katalog belum tersedia' : `${number.format(total)} hasil`}</span></div>
        <div className={styles.resultsLayout} data-summary={!error && useAdvanced && !!searchStats?.input_count}>
        {!error && useAdvanced && searchStats && searchStats.input_count > 0 && <SearchSummary stats={searchStats} total={total} types={matchedTypes} busy={loading} />}
        <div className={styles.catalog} data-ahsp-panel data-ahsp-results>
        {error ? <div className={styles.notice} role="alert"><p>{error}</p><button type="button" onClick={() => { beginList(); setRetry(n => n + 1) }}>Coba lagi</button></div>
          : loading && items.length === 0 ? <p className={styles.empty}><span className={styles.loadingIndicator}><span className={styles.spinner} aria-hidden="true" />Memuat item pekerjaan…</span></p>
          : items.length === 0 ? <div className={styles.empty}><p>Tidak ada pekerjaan sesuai filter.</p><button type="button" onClick={resetFilters}>Tampilkan semua pekerjaan</button></div>
          : <><div className={styles.tableHeading} aria-hidden="true"><span>Kode / bidang</span><span>Pekerjaan / divisi</span><span>Satuan</span><span>Sumber regulasi</span><span>Salin</span></div>
            <ul className={styles.itemList}>{items.map(item => <li key={item.id}>
              <div className={styles.item}>
                <button type="button" className={styles.openItem} data-ahsp-open onClick={() => openItem(item)} aria-label={`Buka analisis ${[item.code, item.name].filter(Boolean).join(': ')}`} />
                <span className={styles.code}><span className={styles.copyable}><strong>{item.code || 'Tanpa kode'}</strong>{item.code && <button type="button" className={styles.inlineCopy} data-ahsp-copy onClick={() => copyText(item.code, `Kode ${item.code}`)} aria-label={`Salin kode ${item.code}`} title="Salin kode"><Copy size={14} aria-hidden="true" /></button>}</span><small>{item.field}</small></span>
                <div className={styles.name}><span className={styles.copyable}><span className={styles.nameText}>{item.name}</span><button type="button" className={styles.inlineCopy} data-ahsp-copy onClick={() => copyText(item.name, `Nama ${item.code || item.name}`)} aria-label={`Salin nama ${item.name}`} title="Salin nama pekerjaan"><Copy size={14} aria-hidden="true" /></button></span><small className={styles.sipastiTag} data-verification={ahspVerificationStatus(item)} title={item.verification_notes?.join(' ') || 'Lulus rekonsiliasi identitas, regulasi, dan kelengkapan analisis terhadap JSON SIPASTI.'}>{verificationLabels[ahspVerificationStatus(item)]}</small>{item.analysis_reference && <button type="button" className={styles.referenceLink} onClick={() => openItem(item)}>Analisis mengacu {item.analysis_reference.target_regulation} · {item.analysis_reference.target_code}{item.analysis_reference.status !== 'verified' && ' · Perlu ditinjau'}</button>}<small>{item.division || 'Tanpa klasifikasi divisi'}{` / ${ahspTypeLabel(item.ahsp_type)}`}</small>{!!item.matched_components?.length && <small className={styles.matches}>Komponen cocok: {item.matched_components.slice(0, 4).join('; ')}{item.matched_components.length > 4 && `; +${item.matched_components.length - 4} lainnya`}</small>}
                  {item.versions && item.versions.length > 1 && <details className={styles.versions}>
                    <summary>Versi dan sumber lainnya ({item.versions.length - 1})</summary>
                    <ul className={styles.versionList}>{item.versions.map(version => <li key={version.id}>
                      <strong>{version.regulation}</strong>
                      <small className={styles.sipastiTag} data-verification={ahspVerificationStatus(version)}>{verificationLabels[ahspVerificationStatus(version)]}</small>
                      <small>{version.code || 'Tanpa kode'} · {version.field} · {version.unit || 'Satuan belum tersedia'} · {ahspTypeLabel(version.ahsp_type)}</small>
                      {version.regulation === AHSP_ARCHIVED_REGULATION && <small>{AHSP_ARCHIVE_NOTICE}</small>}
                      {version.id === item.id ? <small>Versi ditampilkan</small> : <button type="button" onClick={() => openItem(version)} aria-label={`Buka versi ${version.regulation} ${version.code || 'tanpa kode'} ${version.field} ${version.unit}: ${version.name}`}>Buka versi</button>}
                    </li>)}</ul>
                  </details>}
                </div>
                <span className={styles.unit}>{item.unit || 'Belum tersedia'}</span>
                <span className={styles.state}><span>{item.regulation}</span>{item.regulation === AHSP_ARCHIVED_REGULATION && <small className={styles.archiveTag}>{AHSP_ARCHIVE_NOTICE}</small>}<small>{options?.sources.find(s => s.id === item.source_id)?.annex || 'Halaman belum terpetakan'}{item.page_from && ` / Hal. ${item.page_from}${item.page_to && item.page_to !== item.page_from ? `–${item.page_to}` : ''}`}</small>{item.analysis_reference && <small>Acuan analisis: {item.analysis_reference.target_regulation}</small>}</span>
              </div>
              <button type="button" className={styles.copyButton} data-ahsp-icon onClick={() => copyItem(item)} aria-label={`Salin data ${[item.code, item.name].filter(Boolean).join(': ')}`} title={copiedId === item.id ? 'Data tersalin' : 'Salin data item'}>{copiedId === item.id ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}</button>
            </li>)}</ul></>}
        {!error && total > 0 && <PageSlider page={page} pages={pages} label="Halaman katalog" loading={loading} onPageChange={next => { beginList(); setPage(next); viewResults() }} />}
        </div>
        </div>
      </section>
      </div>
      <div className={styles.copyToastRegion} role="status" aria-live="polite" aria-atomic="true">
        {copyNotice && <div className={styles.copyToast} data-error={copyNotice.error}>
          {copyNotice.error ? <WarningCircle size={20} aria-hidden="true" /> : <Check size={20} aria-hidden="true" />}
          <p>{copyNotice.text}</p>
        </div>}
      </div>
      <p className={styles.footnote}>Harga dasar mengikuti wilayah dan periode yang Anda gunakan. Hasil kalkulator belum termasuk PPN dan biaya SMKK terpisah.</p>
    </div>

    {/* The archive confirmation is portalled, but its events still bubble here in React: check the target. Escape is handled on keydown because browsers may skip a cancel event on a repeated press. */}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="ahsp-dialog-title" onKeyDown={e => { if (e.key === 'Escape' && e.currentTarget.contains(e.target as Node)) { e.preventDefault(); requestClose() } }} onCancel={e => { if (e.target === e.currentTarget) { e.preventDefault(); requestClose() } }} onClose={e => { if (e.target === e.currentTarget) { setSelected(null); setDetail(null); setSubmissionOpen(false) } }} onClick={e => { if (e.target === e.currentTarget) { const rect = e.currentTarget.getBoundingClientRect(); if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) requestClose() } }}>
      <div className={styles.modalHeader} data-pinned={headerPinned}>
        <div>
          <span className={styles.eyebrow}>{[selected?.code, selected?.field, selected?.regulation, detail && ahspTypeLabel(detail.ahsp_type), detail?.regulation_status].filter(Boolean).join(' · ')}</span>
          <h2 id="ahsp-dialog-title">{selected?.name}</h2>
          <p className={styles.metaRow}>
            <strong className={styles.sipastiTag} data-verification={verification}>{verificationLabels[verification]}</strong>
            {checkedOn && <span>Diperiksa {new Date(checkedOn).toLocaleDateString('id-ID')}</span>}
            <span className={styles.metaUnit}>Satuan: {selected?.unit || 'belum tersedia'}</span>
          </p>
          {selected?.regulation === AHSP_ARCHIVED_REGULATION && <p className={styles.archiveTag}>{AHSP_ARCHIVE_NOTICE}. Data ini merupakan arsip regulasi.</p>}
        </div>
        <div className={styles.modalActions}>{detail && incomplete && !reference && <button type="button" className={styles.repairAction} data-expanded={submissionOpen} aria-label="Usulkan rincian analisis" title="Usulkan rincian analisis" aria-expanded={submissionOpen} aria-controls={`submission-${detail.id}`} onClick={() => { if (tab !== 'calculation') { setTab('calculation'); setSubmissionOpen(true) } else setSubmissionOpen(open => !open) }}><Hammer size={20} aria-hidden="true" /><span>Usulkan</span></button>}{itemDetail && <ArchiveAction key={itemDetail.id} item={itemDetail} theme={appearance.mode} palette={appearance.palette} onArchived={() => { close(); beginList(); setPage(1); setRetry(value => value + 1) }} />}<button type="button" className={styles.pinAction} aria-pressed={headerPinned} aria-label={headerPinned ? 'Lepas sematan header' : 'Sematkan header agar tetap terlihat saat menggulir'} title={headerPinned ? 'Lepas sematan header' : 'Sematkan header'} onClick={() => setHeaderPinned(value => !value)}><PushPin size={20} weight={headerPinned ? 'fill' : 'regular'} aria-hidden="true" /></button><button type="button" autoFocus onClick={requestClose} className={styles.close} aria-label="Tutup rincian item pekerjaan" title="Tutup"><X size={20} aria-hidden="true" /></button></div>
      </div>
      {!detail && !detailError && <p className={styles.empty} role="status"><span className={styles.loadingIndicator}><span className={styles.spinner} aria-hidden="true" />Memuat komponen dan lampiran…</span></p>}
      {detailError && <div className={styles.notice} role="alert"><p>{detailError}</p><button type="button" onClick={() => { setDetailError(''); setDetailRetry(n => n + 1) }}>Muat ulang analisis</button></div>}
      {detail && <>
        {(verification === 'needs_review' || differences.length > 0 || notes.length > 0) && <section className={styles.verificationPanel} data-state={verification} aria-label="Hasil verifikasi pekerjaan">
          {verification === 'needs_review' && !expandable
            ? <p><strong>{notes[0] ?? 'Pekerjaan ini belum verifikasi master terbaru.'}</strong></p>
            : <details key={selected?.id}>
              <summary>{verification === 'needs_review'
                ? <><strong>{reviewHeadline ? `${reviewHeadline}.` : 'Pekerjaan ini perlu diperiksa.'}</strong><span>{notes.length ? `Lihat ${notes.length} catatan` : 'Lihat perbedaan'}</span></>
                : <span>Rincian pemeriksaan</span>}</summary>
              {notes.length > 0 && <ul>{notes.map(note => <li key={note}>{note}</li>)}</ul>}
              {differenceList}
            </details>}
        </section>}
        {reference && <section className={styles.referencePanel} aria-label="Rujukan analisis">
          <details key={selected?.id}>
          <summary>Rujukan analisis: {itemDetail?.code || 'Tanpa kode'} → {reference.target_code} · {referenceReady ? 'dipakai kalkulator' : 'belum dipakai kalkulator'}</summary>
          <p>{referenceReady ? `Komponen dan kalkulator menggunakan ${reference.target_regulation}, kode ${reference.target_code}.` : 'Rujukan ditemukan, tetapi analisis belum lolos pemeriksaan. Kalkulator belum memakai acuan ini.'}</p>
          {!referenceReady && <p>{reference.notes.join(' · ') || 'Data analisis berubah sejak pemeriksaan; perlu diperiksa ulang.'}</p>}
          <details><summary>Teks rujukan dalam SE</summary><p>{reference.citation}</p></details>
          <div>{referenceTarget && <button type="button" onClick={() => { if (confirmDiscard()) openItem(referenceTarget) }}>Buka analisis acuan</button>}<button type="button" onClick={() => { setSourceView('origin'); setTab('source') }}>Lihat rujukan dalam SE</button><button type="button" disabled={!referenceTarget} onClick={() => { setSourceView('analysis'); setTab('source') }}>Lampiran analisis Permen</button></div>
          </details>
        </section>}
        <nav className={styles.tabs} aria-label="Rincian pekerjaan">{([['calculation', 'Komponen dan kalkulator'], ['source', 'Cara hitung dan lampiran']] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => { setTab(key); if (key !== 'calculation') setSubmissionOpen(false) }}>{label}</button>)}</nav>
        <div className={styles.modalBody}>
          {tab === 'calculation' && <div className={styles.calculator}>
            <div className={styles.calculatorMain}>
              {blocked && <p className={styles.warning}>{analysisLabels[detail.analysis_status]}. Total biaya belum dapat dihitung.</p>}
              <div className={styles.calculatorInputs}><label>{quantityLabel} ({detail.unit})<NumberInput label={`${quantityLabel} (${detail.unit})`} value={volume} onChange={setVolume} /></label>{!smkk && <label>Biaya umum dan keuntungan (%)<NumberInput label="Biaya umum dan keuntungan (%)" value={overhead} onChange={setOverhead} placeholder={detail.overhead_min === null ? 'Sesuai ketentuan sumber' : `${detail.overhead_min} sampai ${detail.overhead_max}`} /></label>}{smkk && detail.components.length === 0 && <label>Harga per unit (Rp/{detail.unit})<NumberInput kind="rupiah" label={`Harga per unit (Rp/${detail.unit})`} value={prices[AHSP_SMKK_UNIT_ID] ?? ''} onChange={value => setPrices(p => ({ ...p, [AHSP_SMKK_UNIT_ID]: value }))} /></label>}</div>
              <p className={styles.help}>{smkk ? 'Biaya = kuantitas × harga per unit.' : `Koefisien per ${number.format(detail.output_quantity)} ${detail.unit}.`} Titik = ribuan, koma = desimal.</p>
              {detail.components.length === 0 ? <p className={styles.empty}>{smkk ? 'Item biaya SMKK ini tidak memiliki rincian komponen.' : 'Rincian komponen belum tersedia. Periksa tab lampiran.'}</p> : <div className={styles.components}>
                <div className={styles.componentHeading} aria-hidden="true"><span>Komponen</span><span>{smkk ? 'Basis per unit' : 'Koefisien'}</span><span>Harga dasar (Rp)</span><span>Jumlah</span></div>
                {presentGroups.map(group => <section key={group}><h3>{groupNames[group]}</h3>{result?.rows.filter(row => row.group === group).map(row => <div className={styles.component} key={row.id}>
                  <div><strong>{row.name || 'Nama komponen belum tersedia'}</strong><small>{row.code || 'Tanpa kode'} · per {row.unit || 'satuan belum tersedia'}</small>{(row.expression || row.description || !!row.variables?.length) && <details className={styles.formula}><summary>{row.expression ? 'Rumus' : 'Keterangan'}</summary>{row.expression && <small>Rumus sumber: {row.expression}</small>}{row.description && <small>{row.description}</small>}{!!row.variables?.length && <ul className={styles.variableList}>{row.variables.map((variable, index) => <li key={index}><strong>{variable.code || variable.name || `Variabel ${index + 1}`}</strong>{variable.name && variable.code && ` · ${variable.name}`}{variable.unit && ` (${variable.unit})`}{variable.coefficient !== null && <small>Koefisien: {variable.coefficient}</small>}{variable.expression && <small>Rumus: {variable.expression}</small>}{variable.final_value !== null && <small>Nilai tersimpan: {variable.final_value}</small>}{variable.description && <small>{variable.description}</small>}{variable.var_description && <small>{variable.var_description}</small>}</li>)}</ul>}</details>}</div>
                  <label><span className={styles.fieldName}>{smkk ? 'Basis per unit' : 'Koefisien'}</span>{row.coefficient !== null ? <span className={styles.fixedValue}>{number.format(row.coefficient)}</span> : <NumberInput label={`Koefisien ${row.name}`} value={coefficients[row.id] ?? ''} onChange={value => setCoefficients(c => ({ ...c, [row.id]: value }))} />}</label>
                  <label><span className={styles.fieldName}>Harga dasar (Rp)</span><NumberInput kind="rupiah" label={`Harga dasar ${row.name}`} value={prices[row.id] ?? ''} onChange={value => setPrices(p => ({ ...p, [row.id]: value }))} /></label>
                  <span className={styles.amount}>{row.amount === null ? '–' : money(row.amount)}</span>
                </div>)}</section>)}
                {absentGroups.length > 0 && <p className={styles.help}>Tanpa komponen: {absentGroups.map(group => groupNames[group].toLowerCase()).join(', ')}.</p>}
              </div>}
            </div>
            <section className={styles.result} aria-label="Hasil kalkulator" data-open={resultOpen}>
              <div aria-live="polite">
                <h3>Harga satuan per {detail.unit}</h3>
                <p className={styles.unitPrice} data-empty={result?.unitPrice === null}>{blocked ? 'Belum dapat dihitung' : money(result?.unitPrice ?? null)}</p>
                {resultMessage && <p className={styles.resultMessage}>{resultMessage}</p>}
              </div>
              <button type="button" className={styles.resultToggle} aria-expanded={resultOpen} onClick={() => setResultOpen(open => !open)}>{resultOpen ? 'Tutup rincian' : 'Rincian'}</button>
              <div className={styles.resultBreakdown}>
                <dl>
                  <div className={styles.total}><dt>Total × {smkk ? 'kuantitas' : 'volume'}</dt><dd>{money(result?.total ?? null)}</dd></div>
                  {!smkk && <><div><dt>Biaya langsung</dt><dd>{money(result?.direct ?? null)}</dd></div>{presentGroups.map(group => <div key={group} className={styles.subtotal}><dt>{groupNames[group]}</dt><dd>{money(subtotal(group))}</dd></div>)}<div><dt>Biaya umum dan keuntungan</dt><dd>{money(result?.overheadAmount ?? null)}</dd></div></>}
                </dl>
                <p>{smkk ? 'Belum termasuk PPN.' : 'Belum termasuk PPN dan biaya SMKK terpisah.'}</p>
              </div>
            </section>
          </div>}
          {tab === 'source' && <><h3>Cara hitung sesuai lampiran</h3><p>{detail.field === 'SMKK' ? 'Biaya SMKK = kuantitas biaya × harga per unit. Tentukan kuantitas sesuai kebutuhan pengendalian risiko proyek dan gunakan harga yang dapat dipertanggungjawabkan.' : 'Biaya langsung = jumlah (koefisien × harga dasar) seluruh komponen. Tambahkan biaya umum dan keuntungan sesuai tabel, lalu bagi dengan basis volume analisis untuk mendapatkan harga satuan. Total pekerjaan = harga satuan × volume pekerjaan.'}</p>
            {documentItem && <SourceReference source={source} item={documentItem} />}
            {source && documentItem && <SourcePages key={documentItem.id} source={source} item={documentItem} />}
            {documentItem?.source_text ? <details className={styles.sourceText} open><summary>Teks tabel, asumsi, dan catatan sumber</summary><pre>{documentItem.source_text}</pre></details> : <p className={styles.warning}>Halaman analisis belum terpetakan. Pencocokan nama atau kode saja belum membuktikan bahwa koefisiennya sesuai.</p>}
          </>}
          {incomplete && !reference && <AnalysisSubmission key={detail.id} item={detail} expanded={submissionOpen && tab === 'calculation'} onDirtyChange={setSubmissionDirty} onSaved={() => { close(); beginList(); setPage(1); setRetry(value => value + 1) }} />}
        </div>
      </>}
    </dialog>
  </main>
}

function SourceReference({ source, item }: { source: AhspSource | undefined; item: AhspItem }) {
  if (!source) return <p className={styles.warning}>Rujukan lampiran item ini belum ditemukan.</p>
  const url = `${source.url}#page=${item.page_from ?? 1}`
  return <div className={styles.reference}><div><strong>{source.title}</strong><p>{item.page_from ? `Halaman PDF ${item.page_from}${item.page_to && item.page_to !== item.page_from ? ` sampai ${item.page_to}` : ''}` : 'Halaman belum terpetakan'}{item.printed_page && ` / Nomor tercetak ${item.printed_page}`}</p></div><a href={url} target="_blank" rel="noopener noreferrer">Buka lampiran asli</a></div>
}
