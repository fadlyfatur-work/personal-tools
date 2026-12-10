'use client'

import { useId } from 'react'
import { parseAhspNumber } from '@/lib/ahsp'
import styles from './catalog.module.css'

const read = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 10 })

type Props = { label: string; kind?: 'angka' | 'rupiah'; value: string; placeholder?: string; onChange: (value: string) => void }

// Shows how the typed text was read, so a misplaced separator is visible before the total is used.
export default function NumberInput({ label, kind = 'angka', value, placeholder, onChange }: Props) {
  const hintId = useId()
  const text = value.trim()
  const parsed = parseAhspNumber(value, kind)
  const invalid = text !== '' && parsed === null
  const hint = invalid
    ? kind === 'rupiah' ? 'Tidak terbaca. Tulis 125000, 125.000, atau 125.000,50.'
      : /^\d{1,3}\.\d{3}$/.test(text) ? `“${text}” bisa berarti desimal atau ribuan. Pakai koma untuk desimal, atau tulis tanpa titik.`
        : 'Tidak terbaca. Isi angka, dengan koma untuk desimal.'
    : parsed !== null && (kind === 'rupiah' || /[.,]/.test(text)) ? `Terbaca ${kind === 'rupiah' ? 'Rp ' : ''}${read.format(parsed)}` : ''
  return <>
    <input inputMode="decimal" aria-label={label} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} aria-invalid={invalid || undefined} aria-describedby={hint ? hintId : undefined} />
    {hint && <small id={hintId} className={invalid ? styles.fieldError : undefined}>{hint}</small>}
  </>
}
