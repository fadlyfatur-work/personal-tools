'use client'

import { useEffect, useRef, useState } from 'react'
import { ShieldCheck } from '@phosphor-icons/react'
import type { AhspItem } from '@/lib/ahsp'
import styles from './catalog.module.css'
import { requestAhsp } from '@/lib/ahspRequest'

type Draft = { key: number; group: 'tenaga' | 'bahan' | 'alat'; name: string; code: string; unit: string; coefficient: string; expression: string }
type Suggestion = { group: Draft['group']; name: string; unit: string; codes?: string[] }
const empty = (key: number): Draft => ({ key, group: 'tenaga', name: '', code: '', unit: '', coefficient: '', expression: '' })

export default function AnalysisSubmission({ item, expanded, onDirtyChange, onSaved }: { item: AhspItem; expanded: boolean; onDirtyChange?: (dirty: boolean) => void; onSaved?: () => void }) {
  const section = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // Rows keep their own key, so suggestions and pending searches stay with the row after another one is removed.
  const [components, setComponents] = useState<Draft[]>(() => item.components.filter(c => c.group !== 'smkk').map((c, key) => ({ key, group: c.group as Draft['group'], name: c.name, code: c.code ?? '', unit: c.unit, coefficient: c.coefficient === null ? '' : String(c.coefficient), expression: c.expression === '0' ? '' : c.expression ?? '' })).concat(item.components.length ? [] : [empty(0)]))
  const nextKey = useRef(item.components.length + 1)
  const [sent, setSent] = useState(false)
  const [sourceReference, setSourceReference] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const pinDialog = useRef<HTMLDialogElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const [pin, setPin] = useState('')
  const [pinError, setPinError] = useState('')
  const [suggestions, setSuggestions] = useState<Record<number, Suggestion[]>>({})
  const [loadingSuggestions, setLoadingSuggestions] = useState<Record<number, boolean>>({})
  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({})
  useEffect(() => {
    if (!expanded) return
    const frame = requestAnimationFrame(() => {
      section.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      heading.current?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [expanded])
  const update = (id: number, field: keyof Draft, value: string) => setComponents(rows => rows.map(row => row.key === id ? { ...row, [field]: value } : row))
  const remove = (id: number) => {
    clearTimeout(timers.current[id])
    setComponents(rows => rows.filter(row => row.key !== id))
  }
  const search = (id: number, query: string, group: Draft['group']) => {
    clearTimeout(timers.current[id])
    if (query.trim().length < 2) { setSuggestions(current => ({ ...current, [id]: [] })); return }
    timers.current[id] = setTimeout(async () => {
      setLoadingSuggestions(current => ({ ...current, [id]: true }))
      try {
        const params = new URLSearchParams({ q: query.trim(), group, regulation: item.regulation })
        const response = await fetch(`/api/ahsp/mptk?${params}`, { cache: 'no-store' })
        const body = await response.json()
        if (response.ok) setSuggestions(current => ({ ...current, [id]: (body.items ?? []).slice(0, 5) }))
      } catch { /* free-text entry stays available */ }
      finally { setLoadingSuggestions(current => ({ ...current, [id]: false })) }
    }, 250)
  }
  const choose = (id: number, suggestion: Suggestion) => {
    setComponents(rows => rows.map(row => row.key === id ? { ...row, group: suggestion.group, name: suggestion.name, code: suggestion.codes?.[0] ?? '', unit: suggestion.unit } : row))
    setSuggestions(current => ({ ...current, [id]: [] }))
  }

  const toRows = () => components.map(row => ({ group: row.group, name: row.name, code: row.code, unit: row.unit, expression: row.expression, coefficient: row.coefficient.trim() === '' ? null : Number(row.coefficient.replace(',', '.')) }))
  const validRows = (rows: ReturnType<typeof toRows>) => !rows.some(row => row.coefficient !== null && (!Number.isFinite(row.coefficient) || row.coefficient < 0))

  function askPin() {
    if (!formRef.current?.reportValidity()) return
    if (!validRows(toRows())) { setMessage('Koefisien harus angka nol atau lebih.'); return }
    setMessage(''); setPinError(''); setPin('')
    pinDialog.current?.showModal()
  }

  async function saveAndVerify(event: React.FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true); setPinError('')
    try {
      const { response, body } = await requestAhsp('/api/ahsp/approval/items', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ itemId: item.id, sourceReference, components: toRows(), pin }) }, 'Perubahan gagal disimpan.')
      if (!response.ok) throw new Error(body.error || 'Perubahan gagal disimpan.')
      setPin('')
      onDirtyChange?.(false)
      pinDialog.current?.close()
      onSaved?.()
    } catch (error) { setPinError(error instanceof Error ? error.message : 'Perubahan gagal disimpan.') }
    finally { setSaving(false) }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (saving || sent) return
    setSaving(true); setMessage('')
    const rows = toRows()
    if (!validRows(rows)) { setMessage('Koefisien harus angka nol atau lebih.'); setSaving(false); return }
    try {
      const { response, body } = await requestAhsp('/api/ahsp/analysis-submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ itemId: item.id, sourceReference, components: rows }) }, 'Usulan gagal dikirim.')
      if (!response.ok) throw new Error(body.error || 'Usulan gagal dikirim.')
      setSent(true)
      onDirtyChange?.(false)
      setMessage('Usulan terkirim dan menunggu pemeriksaan admin. Katalog belum berubah.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Usulan gagal dikirim.') }
    finally { setSaving(false) }
  }

  return <section ref={section} className={styles.manual} aria-labelledby={`submission-title-${item.id}`}>
    <div id={`submission-${item.id}`} hidden={!expanded}>
    <h3 ref={heading} tabIndex={-1} id={`submission-title-${item.id}`}>Usulkan rincian analisis</h3>
    <p>Isi komponen berdasarkan dokumen sumber. Usulan baru masuk antrean; isi katalog berubah setelah disetujui admin.</p>
    <form ref={formRef} onSubmit={submit} onChange={() => onDirtyChange?.(true)} onClick={event => { if ((event.target as HTMLElement).closest('button[type=button]')) onDirtyChange?.(true) }}>
      <fieldset className={styles.submissionFields} disabled={saving || sent}>
      <label>Sumber dan lokasi rujukan<input required maxLength={500} value={sourceReference} onChange={e => setSourceReference(e.target.value)} placeholder="Contoh: Lampiran II, halaman 18, tabel 2" /></label>
      {components.map((row, index) => <fieldset key={row.key} className={styles.manualRow}>
        <legend>Komponen {index + 1}</legend>
        <label>Kelompok<select value={row.group} onChange={e => { update(row.key, 'group', e.target.value); search(row.key, row.name, e.target.value as Draft['group']) }}><option value="tenaga">Tenaga kerja</option><option value="bahan">Bahan</option><option value="alat">Peralatan</option></select></label>
        <label>Nama komponen<input required maxLength={240} value={row.name} onChange={e => { update(row.key, 'name', e.target.value); search(row.key, e.target.value, row.group) }} /></label>
        {(loadingSuggestions[row.key] || suggestions[row.key]?.length > 0) && <div className={styles.componentSuggestions} aria-label="Komponen master yang cocok">{loadingSuggestions[row.key] ? <small>Mencari di master komponen…</small> : suggestions[row.key]?.map((suggestion, suggestionIndex) => <button type="button" key={`${suggestion.group}-${suggestion.name}-${suggestion.unit}-${suggestionIndex}`} onClick={() => choose(row.key, suggestion)}>{suggestion.name} · {suggestion.unit}</button>)}</div>}
        <label>Kode (opsional)<input maxLength={120} value={row.code} onChange={e => update(row.key, 'code', e.target.value)} /></label>
        <label>Satuan<input required maxLength={40} value={row.unit} onChange={e => update(row.key, 'unit', e.target.value)} placeholder="OJ, kg, m³, unit" /></label>
        <label>Koefisien<input inputMode="decimal" value={row.coefficient} onChange={e => update(row.key, 'coefficient', e.target.value)} placeholder="0 atau kosong bila rumus tersedia" /></label>
        <label>Rumus sumber (opsional)<input maxLength={500} value={row.expression} onChange={e => update(row.key, 'expression', e.target.value)} placeholder="Rumus sesuai dokumen" /></label>
        {components.length > 1 && <button type="button" onClick={() => remove(row.key)}>Hapus komponen</button>}
      </fieldset>)}
      <div><button type="button" onClick={() => { const key = nextKey.current++; setComponents(rows => [...rows, empty(key)]) }}>Tambah komponen</button> <button type="submit">{saving ? 'Mengirim…' : sent ? 'Sudah terkirim' : 'Kirim untuk approval'}</button> <button type="button" onClick={askPin}>Simpan dan verifikasi</button></div>
      </fieldset>
      <p role="status" aria-live="polite">{message}</p>
      {sent && <button type="button" onClick={() => { setSent(false); setMessage('') }}>Ubah dan kirim usulan lain</button>}
    </form>
    <dialog ref={pinDialog} className={styles.archiveDialog} aria-labelledby={`verify-title-${item.id}`} onClose={() => { setPin(''); setPinError('') }}>
      <form onSubmit={saveAndVerify}>
        <header className={styles.archiveHeading}><span className={styles.archiveGlyph} aria-hidden="true"><ShieldCheck size={22} /></span><div><h2 id={`verify-title-${item.id}`}>Simpan dan verifikasi?</h2><p>Komponen akan menggantikan data katalog dan item berstatus Verified. Masukkan PIN admin untuk menyimpan.</p></div></header>
        <section className={styles.archiveItem} aria-label="Item yang diverifikasi"><strong>{item.code || 'Tanpa kode'}</strong><p>{item.name}</p></section>
        <label>PIN admin<input autoFocus autoComplete="current-password" inputMode="numeric" type="password" pattern="[0-9]{6,12}" minLength={6} maxLength={12} required value={pin} onChange={event => setPin(event.target.value)} disabled={saving} /></label>
        {pinError && <p className={styles.archiveError} role="alert">{pinError}</p>}
        <footer className={styles.archiveActions}><button type="button" className={styles.archiveCancel} disabled={saving} onClick={() => pinDialog.current?.close()}>Batal</button><button type="submit" className={styles.archiveConfirm} disabled={saving || !/^\d{6,12}$/.test(pin)}>{saving ? 'Menyimpan…' : 'Simpan dan verifikasi'}</button></footer>
      </form>
    </dialog>
    </div>
  </section>
}
