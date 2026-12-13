'use client'

import { useState } from 'react'
import { CaretDown, CaretRight, ChartDonut } from '@phosphor-icons/react'
import type { Category, FintrackReport, ReportSlice } from '@/types/fintrack'
import { formatRupiah } from './account-card'
import { monthName } from './month-picker'

type Kind = 'income' | 'expense'
const tones = ['var(--ft-primary)', 'var(--ft-foil)', 'var(--ft-debt)', 'var(--ft-income)', 'var(--ft-on-var)']
const sum = (slices: ReportSlice[]) => slices.reduce((total, item) => total + Number(item.amount), 0)

export function reportTotals(report: FintrackReport) {
  return { income: sum(report.income), expense: sum(report.expense) }
}

export function ReportView({ report, categories, kind, onShowTransactions }: { report: FintrackReport; categories: Category[]; kind: Kind; onShowTransactions: (categoryId: string | null) => void }) {
  const [mode, setMode] = useState<'weekly' | 'monthly'>('monthly')
  const [pick, setPick] = useState<{ mode: string; index: number } | null>(null)
  const slices = report[kind]
  const total = sum(slices)
  const previousSlices = report.previous[`${kind}_categories`] || []
  const leaves = (kind === 'expense' ? report.category_expense : report.category_income) || []
  const month = monthName(report.month, { month: 'long' }), shortMonth = monthName(report.month, { month: 'short' })
  const previous = monthName(report.previous.month, { month: 'long' }), shortPrevious = monthName(report.previous.month, { month: 'short' })
  const word = kind === 'expense' ? 'Pengeluaran' : 'Pemasukan'

  const points = mode === 'weekly'
    ? report.weekly.map(point => ({ short: point.label.replace(/\s\D+$/, ''), long: point.label, value: point[kind] }))
    : report.monthly.map(point => ({ short: point.label, long: monthName(point.key, { month: 'long', year: 'numeric' }), value: point[kind] }))
  const lastWithData = points.reduce((last, point, index) => point.value > 0 ? index : last, points.length - 1)
  const active = Math.min(pick?.mode === mode ? pick.index : lastWithData, points.length - 1)
  const max = Math.max(0, ...points.map(point => point.value))
  const average = mode === 'monthly' && points.length ? Math.round(points.reduce((value, point) => value + point.value, 0) / points.length) : 0

  function delta(now: number, then: number) {
    const tone = kind === 'expense' && now !== then ? (now > then ? 'ft-negative' : 'ft-positive') : undefined
    return <span className={tone}>{now === then ? 'tetap' : `${now > then ? '+' : '−'}${formatRupiah(Math.abs(now - then))}`}</span>
  }

  function subcategories(slice: ReportSlice) {
    const parts = leaves.filter(item => item.category_id && (item.category_id === slice.category_id || categories.find(category => category.id === item.category_id)?.parent_id === slice.category_id))
    if (!parts.some(item => item.category_id !== slice.category_id)) return []
    const rows = parts.map(item => ({ key: item.category_id!, name: item.category_id === slice.category_id ? `Langsung ke ${slice.name}` : item.name, amount: item.amount }))
    const rest = slice.amount - sum(parts)
    if (rest > 0) rows.push({ key: 'archived', name: 'Subkategori diarsipkan', amount: rest })
    return rows
  }

  return <>
    <section className="ft-section">
      <div className="ft-head"><h2>{kind === 'expense' ? 'Ke mana uang pergi' : 'Dari mana uang masuk'}</h2><span className="ft-muted">dibanding {shortPrevious}</span></div>
      {slices.length === 0 ? <div className="ft-card ft-empty" style={{ marginTop: 12 }}><ChartDonut size={32} aria-hidden="true" /><p>Belum ada {word.toLowerCase()} di periode ini.</p></div> : <>
        <div className="ft-composition" role="img" aria-label={slices.map(item => `${item.name} ${Math.round(item.amount / total * 100)}%`).join(', ')}>
          {slices.map((item, index) => <i key={item.category_id || 'none'} style={{ flex: item.amount, background: tones[index % tones.length] }} />)}
        </div>
        <ul className="ft-card ft-cats">{slices.map((item, index) => {
          const before = previousSlices.find(entry => entry.category_id === item.category_id)?.amount || 0
          const parts = subcategories(item)
          const head = <>
            <span className="ft-emoji" aria-hidden="true">{item.emoji || '🏷️'}</span>
            <span className="ft-row-copy"><strong>{item.name}</strong><span><i className="ft-key" style={{ background: tones[index % tones.length] }} />{Math.round(item.amount / total * 100)}%</span></span>
            <span className="ft-row-amount"><strong>{formatRupiah(item.amount)}</strong>{delta(item.amount, before)}</span>
          </>
          return <li className="ft-cat" key={item.category_id || 'none'}>
            {parts.length ? <details className="ft-disclosure">
              <summary>{head}<CaretDown className="ft-caret" size={18} aria-hidden="true" /></summary>
              <div className="ft-subs">
                {parts.map(part => <div key={part.key}><span>{part.name}</span><b>{formatRupiah(part.amount)}</b></div>)}
                <button type="button" className="ft-link" onClick={() => onShowTransactions(item.category_id)}>Lihat transaksi {item.name}<CaretRight size={16} aria-hidden="true" /></button>
              </div>
            </details> : <button type="button" onClick={() => onShowTransactions(item.category_id)} aria-label={`${item.name}, ${formatRupiah(item.amount)}. Lihat transaksi`}>{head}<CaretRight size={18} aria-hidden="true" /></button>}
          </li>
        })}</ul>
      </>}
      <p className="ft-muted" style={{ marginTop: 8 }}>Transfer tidak dihitung.</p>
    </section>

    <section className="ft-section">
      <h2>Tren {word.toLowerCase()}</h2>
      <div className="ft-tabs" role="group" aria-label="Rentang tren" style={{ marginTop: 10 }}>
        <button type="button" aria-pressed={mode === 'weekly'} onClick={() => setMode('weekly')}>Mingguan</button>
        <button type="button" aria-pressed={mode === 'monthly'} onClick={() => setMode('monthly')}>Bulanan</button>
      </div>
      <div className="ft-card ft-card-pad" style={{ marginTop: 10 }}>
        {max === 0 ? <p className="ft-muted">Belum ada {word.toLowerCase()} di rentang ini.</p> : <>
          <p className="ft-read" aria-live="polite"><b className="ft-left">{formatRupiah(points[active].value)}</b><span className="ft-muted">{points[active].long}</span></p>
          <div className="ft-plot">
            {points.map((point, index) => <button key={point.long} type="button" aria-pressed={index === active} aria-label={`${point.long}: ${formatRupiah(point.value)}`} onClick={() => setPick({ mode, index })}><span><i style={{ height: `${point.value / max * 100}%` }} /></span>{point.short}</button>)}
            {average > 0 && <hr style={{ bottom: `calc(26px + (100% - 26px) * ${average / max})` }} />}
          </div>
          <p className="ft-muted">{average > 0 ? `Garis putus: rata-rata ${formatRupiah(average)}` : 'Ketuk batang untuk lihat angka.'}</p>
        </>}
      </div>
    </section>

    <section className="ft-section">
      <h2>Dibanding {previous}</h2>
      <div className="ft-card ft-card-pad" style={{ marginTop: 10, overflowX: 'auto' }}>
        <table className="ft-versus">
          <caption className="ft-sr-only">{month} dibanding {previous}</caption>
          <thead><tr><th scope="col"><span className="ft-sr-only">Jenis</span></th><th scope="col">{shortMonth}</th><th scope="col">{shortPrevious}</th></tr></thead>
          <tbody>{([['Pemasukan', sum(report.income), report.previous.income], ['Pengeluaran', sum(report.expense), report.previous.expense], ['Selisih', sum(report.income) - sum(report.expense), report.previous.income - report.previous.expense]] as const).map(([label, now, then]) => <tr key={label}><th scope="row">{label}</th><td>{formatRupiah(now)}</td><td>{formatRupiah(then)}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  </>
}
