'use client'

import { useEffect, useId, useRef } from 'react'
import styles from './busy-overlay.module.css'

export type BusyState = {
  title: string; detail?: string; progress?: { value: number; max: number };
  action?: { label: string; run: () => void };
}

export default function BusyOverlay({ busy }: { busy: BusyState | null }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  const open = !!busy
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])
  return <dialog ref={dialog} className={styles.overlay} aria-labelledby={`${id}-title`} aria-describedby={`${id}-detail`} onCancel={event => event.preventDefault()}>
    {busy && <div className={styles.card}>
      <span className={styles.spinner} aria-hidden="true" />
      <div role="status" aria-live="polite" className={styles.text}>
        <strong id={`${id}-title`}>{busy.title}</strong>
        <p id={`${id}-detail`}>{busy.detail}</p>
      </div>
      {busy.progress && <progress className={styles.progress} aria-label={busy.title} value={busy.progress.value} max={busy.progress.max} />}
      {busy.action && <button type="button" onClick={busy.action.run}>{busy.action.label}</button>}
    </div>}
  </dialog>
}
