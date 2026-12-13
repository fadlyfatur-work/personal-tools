import { useRef } from 'react'
import { CaretLeft, CaretRight } from '@phosphor-icons/react'

export function moveMonth(month: string, delta: number) {
  const date = new Date(`${month}-01T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + delta)
  return date.toISOString().slice(0, 7)
}

export function monthName(month: string, options: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric' }) {
  return new Intl.DateTimeFormat('id-ID', { ...options, timeZone: 'UTC' }).format(new Date(`${month}-01T12:00:00Z`))
}

/** Month switcher on the cover: arrows, a month list, and swipe. */
export function MonthPicker({ value, latest, onChange }: { value: string; latest: string; onChange: (month: string) => void }) {
  const touchStart = useRef<number | null>(null)
  const select = (month: string) => { if (month <= latest) onChange(month) }
  return <div className="ft-period" onTouchStart={event => { touchStart.current = event.touches[0].clientX }} onTouchEnd={event => {
    if (touchStart.current === null) return
    const delta = event.changedTouches[0].clientX - touchStart.current
    if (Math.abs(delta) > 45) select(moveMonth(value, delta > 0 ? -1 : 1))
    touchStart.current = null
  }}>
    <button type="button" className="ft-round" onClick={() => select(moveMonth(value, -1))} aria-label="Bulan sebelumnya"><CaretLeft size={18} aria-hidden="true" /></button>
    <label><span className="ft-sr-only">Periode</span><select value={value} onChange={event => select(event.target.value)}>{Array.from({ length: 36 }, (_, index) => moveMonth(latest, -index)).map(month => <option key={month} value={month}>{monthName(month)}</option>)}</select></label>
    <button type="button" className="ft-round" disabled={value >= latest} onClick={() => select(moveMonth(value, 1))} aria-label="Bulan berikutnya"><CaretRight size={18} aria-hidden="true" /></button>
  </div>
}
