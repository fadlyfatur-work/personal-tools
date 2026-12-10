'use client'

import type { FormEvent, MouseEvent } from 'react'
import styles from './page-slider.module.css'

type PageSliderProps = {
  page: number
  pages: number
  loading?: boolean
  label: string
  detail?: string
  onPageChange: (page: number) => void
}

export default function PageSlider({ page, pages, loading = false, label, detail, onPageChange }: PageSliderProps) {
  const go = (target: number) => {
    const next = Math.max(1, Math.min(pages, target))
    if (!loading && next !== page) onPageChange(next)
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const input = event.currentTarget.elements.namedItem('page') as HTMLInputElement
    const target = Number.parseInt(input.value, 10)
    input.value = String(Number.isNaN(target) ? page : Math.max(1, Math.min(pages, target)))
    if (!Number.isNaN(target)) go(target)
  }
  // aria-disabled instead of disabled: a focused button must not drop focus while the next page loads.
  const step = (target: number) => (event: MouseEvent<HTMLButtonElement>) => { event.preventDefault(); go(target) }

  return <nav className={styles.pager} aria-label={label}>
    <button type="button" aria-disabled={loading || page <= 1} onClick={step(page - 1)}>Sebelumnya</button>
    <form className={styles.jump} onSubmit={submit} noValidate>
      <label>Halaman<input key={page} name="page" type="text" inputMode="numeric" defaultValue={page} autoComplete="off" /></label>
      <span>dari {pages}</span>
      <button type="submit" aria-disabled={loading}>Buka</button>
    </form>
    <button type="button" aria-disabled={loading || page >= pages} onClick={step(page + 1)}>Berikutnya</button>
    <span className={styles.status} role="status" aria-live="polite">
      {loading ? `Memuat halaman ${page}…` : `Halaman ${page} dari ${pages}`}
      {detail ? ` · ${detail}` : ''}
    </span>
  </nav>
}
