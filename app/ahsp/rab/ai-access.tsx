'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { GearSix, X } from '@phosphor-icons/react'
import { AI_LIMITS, type AiConfig, type AiItem, type AiProfile } from '@/lib/ahspRabAi'
import type { AiCallInput } from '@/lib/ahspRabAiServer'
import AiSettings from './ai-settings'
import AiActivity, { type ActivityTrace } from './ai-activity'
import base from '../catalog.module.css'
import styles from './ai.module.css'

export type Call = (input: Partial<AiCallInput> & { stage: 'ocr' | 'structure'; pages: number[]; profileId?: string; draft?: AiConfig; apiKey?: string }, signal?: AbortSignal) => Promise<{ text?: string; items?: AiItem[] }>
export type AiAccess = {
  access: string; setAccess: (value: string) => void
  unlocked: boolean; configured: boolean | null; profiles: AiProfile[]
  ocrProfile: string; setOcrProfile: (value: string) => void
  jsonProfile: string; setJsonProfile: (value: string) => void
  traces: ActivityTrace[]; busy: boolean; setBusy: (value: boolean) => void
  loading: boolean; error: string
  unlock: () => Promise<void>; lock: () => void; reload: () => Promise<void>; call: Call
}

export function useAiAccess(onBusy: (value: boolean) => void): AiAccess {
  const [access, setAccess] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [profiles, setProfiles] = useState<AiProfile[]>([])
  const [ocrProfile, setOcrProfile] = useState('')
  const [jsonProfile, setJsonProfile] = useState('')
  const [loading, setLoading] = useState(false)
  const [busy, setBusyState] = useState(false)
  const [error, setError] = useState('')
  const [configured, setConfigured] = useState<boolean | null>(null)
  const [traces, setTraces] = useState<ActivityTrace[]>([])
  useEffect(() => { const controller = new AbortController(); void fetch('/api/ahsp/rab/ai/status', { signal: controller.signal }).then(response => response.json()).then(data => setConfigured(data.configured)).catch(() => {}); return () => controller.abort() }, [])
  const setBusy = useCallback((value: boolean) => { setBusyState(value); onBusy(value) }, [onBusy])
  async function reload() {
    const response = await fetch('/api/ahsp/rab/ai/profiles', { headers: { 'x-ahsp-ai-access': access } })
    const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Profil gagal dimuat.')
    const list = result.profiles as AiProfile[], defaultId = list.find(item => item.isDefault)?.id || list[0]?.id || ''
    setProfiles(list); setOcrProfile(current => list.some(item => item.id === current) ? current : defaultId); setJsonProfile(current => list.some(item => item.id === current) ? current : defaultId)
  }
  async function unlock() {
    setError(''); setLoading(true)
    try { await reload(); setUnlocked(true) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Akses gagal dibuka.') } finally { setLoading(false) }
  }
  function lock() { setAccess(''); setUnlocked(false); setProfiles([]) }
  const call: Call = async (input, signal) => {
    if (!unlocked) throw new Error('Buka akses AI terlebih dahulu.')
    const profile = input.draft || profiles.find(item => item.id === input.profileId)
    if (!profile) throw new Error('Pilih atau simpan profil API terlebih dahulu.')
    const id = crypto.randomUUID(), started = Date.now()
    const pending: ActivityTrace = { id, stage: input.stage, profile: profile.name, model: profile.model, page: input.page ?? null, startedAt: new Date(started).toISOString(), durationMs: 0, status: null, ok: false, pending: true, request: { note: 'Request tersamarkan tampil setelah server menjawab.', pages: input.pages }, response: null }
    setTraces(current => [pending, ...current].slice(0, AI_LIMITS.traces))
    try {
      const response = await fetch('/api/ahsp/rab/ai/run', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ahsp-ai-access': access }, body: JSON.stringify(input), signal })
      const body = await response.json()
      if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError')
      if (body.trace) setTraces(current => current.map(item => item.id === id ? body.trace : item))
      if (!response.ok || !body.trace?.ok) throw new Error(body.error || body.trace?.error || 'Permintaan AI gagal.')
      return body
    } catch (cause) {
      const message = signal?.aborted ? 'Proses dibatalkan.' : cause instanceof Error ? cause.message : 'Permintaan gagal.'
      setTraces(current => current.map(item => item.id === id && item.pending ? { ...item, pending: false, cancelled: !!signal?.aborted, durationMs: Date.now() - started, error: message } : item))
      throw new Error(message)
    }
  }
  return { access, setAccess, unlocked, configured, profiles, ocrProfile, setOcrProfile, jsonProfile, setJsonProfile, traces, busy, setBusy, loading, error, unlock, lock, reload, call }
}

const sampleText = 'HALAMAN 1\nKode | Uraian | Satuan | Volume | Harga Satuan | Jumlah Harga\nA.01 | Galian tanah | m3 | 2 | 100000 | 200000'

export function AiAccessDialog({ ai, open, onClose, disabled }: { ai: AiAccess; open: boolean; onClose: () => void; disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [settings, setSettings] = useState(false)
  useEffect(() => { const el = dialog.current; if (open && el && !el.open) el.showModal(); if (!open && el?.open) el.close() }, [open])
  return <dialog ref={dialog} className={styles.accessDialog} aria-labelledby="ai-access-title" onCancel={event => { if (event.target === event.currentTarget) onClose() }} onClose={event => { if (event.target === event.currentTarget && open) onClose() }}>
    <header className={styles.dialogHeader}><h2 id="ai-access-title">AI</h2><button type="button" aria-label="Tutup menu AI" onClick={onClose}><X size={20} aria-hidden="true" /></button></header>
    <div className={styles.dialogBody}>
      {!ai.unlocked ? <>
        {ai.configured === false && <p className={styles.error}>Konfigurasi server belum lengkap. Siapkan AHSP_AI_ADMIN_TOKEN, AHSP_AI_ENCRYPTION_KEY, dan migrasi profil AI. Petunjuk tersedia pada dokumentasi OCR RAB.</p>}
        <form className={styles.accessForm} onSubmit={event => { event.preventDefault(); void ai.unlock() }}><label>Kunci akses pengelola<input type="password" autoComplete="off" maxLength={256} disabled={ai.loading || ai.busy || disabled} value={ai.access} onChange={event => ai.setAccess(event.target.value)} /></label><button type="submit" disabled={ai.loading || !ai.access || disabled}>{ai.loading && <span className={base.spinner} aria-hidden="true" />}{ai.loading ? 'Membuka akses…' : 'Buka akses AI'}</button></form>
      </> : <div className={styles.toolbar}><span>Akses aktif · {ai.profiles.length} profil</span><button type="button" disabled={ai.busy || disabled} onClick={ai.lock}>Kunci akses</button></div>}
      {ai.error && <p className={styles.error} role="alert">{ai.error}</p>}
      <div className={styles.toolbar}><button type="button" disabled={ai.busy || disabled} onClick={() => setSettings(true)}><GearSix size={18} aria-hidden="true" />Pengaturan AI</button></div>
      <AiActivity traces={ai.traces} />
    </div>
    {settings && <AiSettings access={ai.access} unlocked={ai.unlocked} profiles={ai.profiles} reload={ai.reload} close={() => setSettings(false)} runSample={async (draft, apiKey, id, signal) => { ai.setBusy(true); try { await ai.call({ draft, apiKey, profileId: id, stage: 'structure', pages: [1], text: sampleText }, signal) } finally { ai.setBusy(false) } }} />}
  </dialog>
}
