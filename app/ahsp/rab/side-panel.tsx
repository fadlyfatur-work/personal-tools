'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import styles from './side-panel.module.css'

const MIN = 320
const MAX = 640
const DEFAULT = 440
const KEY = 'ahsp-side-panel-width'

const limit = (width: number) => Math.round(Math.max(MIN, Math.min(MAX, width, window.innerWidth - 80)))

export default function SidePanel({ open, title, onClose, focusKey, children }: {
  open: boolean; title: string; onClose: () => void; focusKey?: string; children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null)
  const headingId = useId()
  const [width, setWidth] = useState(() => typeof window === 'undefined' ? DEFAULT : limit(Number(window.localStorage.getItem(KEY)) || DEFAULT))
  const [dragging, setDragging] = useState(false)
  useEffect(() => {
    if (!open) return
    const root = document.documentElement
    root.style.setProperty('--ahsp-panel-w', `${limit(width)}px`)
    return () => { root.style.removeProperty('--ahsp-panel-w') }
  }, [open, width])
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    return () => {
      const active = document.activeElement
      if (opener?.isConnected && (!active || active === document.body)) opener.focus()
    }
  }, [open])
  useEffect(() => { if (open) panel.current?.focus() }, [open, focusKey])
  if (!open) return null
  const resize = (next: number) => { const value = limit(next); setWidth(value); window.localStorage.setItem(KEY, String(value)) }
  const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } }
  const drag = (event: PointerEvent<HTMLDivElement>) => { if (event.buttons) resize(window.innerWidth - event.clientX) }
  const handleKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 64 : 16
    const target = event.key === 'ArrowLeft' ? width + step : event.key === 'ArrowRight' ? width - step : event.key === 'Home' ? MIN : event.key === 'End' ? MAX : null
    if (target === null) return
    event.preventDefault(); resize(target)
  }
  return <aside ref={panel} className={styles.panel} style={{ width: `min(${limit(width)}px, 100vw)` }} data-dragging={dragging || undefined} aria-labelledby={headingId} tabIndex={-1} onKeyDown={onKeyDown}>
    <div className={styles.handle} role="separator" aria-orientation="vertical" aria-label="Ubah lebar panel" aria-valuemin={MIN} aria-valuemax={MAX} aria-valuenow={limit(width)} tabIndex={0}
      onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); setDragging(true) }}
      onPointerMove={drag} onPointerUp={() => setDragging(false)} onPointerCancel={() => setDragging(false)}
      onDoubleClick={() => resize(DEFAULT)} onKeyDown={handleKey} />
    <div className={styles.header}><h2 id={headingId}>{title}</h2><button type="button" onClick={onClose}>Tutup</button></div>
    <div className={styles.body}>{children}</div>
  </aside>
}
