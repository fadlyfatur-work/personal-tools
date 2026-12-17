'use client'

import { useEffect, useRef } from 'react'
import type { RabUsageAnalysis } from '@/lib/ahspRabUsage'
import { useRabComponents } from './item-components'
import base from '../catalog.module.css'
import styles from './reconciliation.module.css'

const incompleteReason = (analysis: RabUsageAnalysis | null) => {
  if (!analysis) return 'Rincian MPTK tidak ditemukan.'
  if (/tanpa rincian MPTK/.test(analysis.note)) return ''
  if (analysis.excluded_components > 0) return `${analysis.excluded_components} komponen tidak dihitung.`
  if (!analysis.components.length) return 'Belum ada rincian MPTK.'
  if (/perlu ditinjau|belum terpetakan|belum diimpor/.test(analysis.note)) return 'Analisis sumber perlu ditinjau.'
  return ''
}

function Body({ ids, onConfirm, onCancel }: { ids: string[]; onConfirm: () => void; onCancel: () => void }) {
  const { data, error } = useRabComponents(ids)
  const ready = ids.every(id => id in data)
  const incomplete = ids.flatMap(id => { const reason = incompleteReason(data[id] ?? null); return reason ? [{ id, reason, name: data[id]?.item.name ?? id, code: data[id]?.item.code ?? '' }] : [] })
  return <div className={`${styles.modalBody} ${styles.usageConfirm}`}>
    <p>Rekap komponen menjumlahkan tenaga, material, dan peralatan dari {ids.length} item yang cocok.</p>
    {!ready && !error && <p className={base.loadingIndicator} role="status"><span className={base.spinner} aria-hidden="true" />Memeriksa kelengkapan rincian MPTK…</p>}
    {error && <p className={styles.problem} role="alert">Kelengkapan rincian belum bisa diperiksa. {error}</p>}
    {ready && !incomplete.length && <p role="status">Semua item punya rincian MPTK.</p>}
    {ready && incomplete.length > 0 && <>
      <p className={styles.problem} role="status">{incomplete.length} item belum punya rincian MPTK lengkap. Total rekap untuk item ini bisa kurang.</p>
      <ul>{incomplete.slice(0, 8).map(item => <li key={item.id}><strong>{item.name}</strong><small>{item.code || 'Tanpa kode'} · {item.reason}</small></li>)}</ul>
      {incomplete.length > 8 && <p className={styles.help}>dan {incomplete.length - 8} item lainnya.</p>}
    </>}
    <div className={styles.actions}><button type="button" onClick={onCancel}>Batal</button><button type="button" className={styles.primary} disabled={!ready && !error} onClick={onConfirm}>Lanjut ke rekap</button></div>
  </div>
}

export default function UsageConfirm({ open, ids, onConfirm, onCancel }: { open: boolean; ids: string[]; onConfirm: () => void; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])
  return <dialog ref={dialog} className={`${base.dialog} ${styles.dialog}`} aria-labelledby="usage-confirm-title" onClose={onCancel}>
    <div className={styles.modalHeader}><h2 id="usage-confirm-title">Buka rekap komponen?</h2><button type="button" onClick={onCancel}>Tutup</button></div>
    {open && <Body ids={ids} onConfirm={onConfirm} onCancel={onCancel} />}
  </dialog>
}
