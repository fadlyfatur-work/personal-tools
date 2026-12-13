import type { ReactNode } from 'react'

// Guilloche rosette: phase-shifted waves around concentric rings, as on passbook security print.
const rosette = [[186, 12, 36], [156, 16, 24], [118, 20, 18], [74, 14, 12]].flatMap(([radius, amplitude, lobes]) =>
  Array.from({ length: 6 }, (_, phase) => Array.from({ length: 361 }, (_, step) => {
    const angle = step / 360 * Math.PI * 2
    const r = radius + amplitude * Math.sin(lobes * angle + phase * Math.PI / 3)
    return `${step ? 'L' : 'M'}${(r * Math.cos(angle)).toFixed(1)} ${(r * Math.sin(angle)).toFixed(1)}`
  }).join('') + 'Z')).join('')

export function Cover({ home, children }: { home?: boolean; children: ReactNode }) {
  return <header className="ft-cover" data-home={home || undefined}>
    <svg className="ft-rosette" viewBox="-200 -200 400 400" aria-hidden="true"><path d={rosette} /></svg>
    {children}
  </header>
}

/** Large rupiah figure on the cover. */
export function CoverAmount({ label, value, children }: { label: string; value: number; children?: ReactNode }) {
  const text = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.abs(value))
  return <div className="ft-net">
    <span>{label}</span>
    <strong data-long={text.length > 11 || undefined}><i>{value < 0 ? '−Rp' : 'Rp'}</i>{text}</strong>
    {children}
  </div>
}
