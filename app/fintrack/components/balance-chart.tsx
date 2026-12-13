import type { Account, Transaction } from '@/types/fintrack'
import { runningBalances } from '@/lib/fintrackLedger'
import { formatRupiah } from './account-card'

const day = (value: string) => Date.parse(`${value}T00:00:00Z`)
const shortDate = (value: string) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`))

/** Step chart of one wallet's balance. `newestFirst` holds its transactions from `from` until today. */
export function BalanceChart({ account, newestFirst, from, to }: { account: Account; newestFirst: Transaction[]; from: string; to: string }) {
  const { after, opening } = runningBalances(account, newestFirst)
  const closing = Number(account.current_balance)
  const steps = [...newestFirst].reverse().map(item => ({ at: day(item.transaction_date), balance: after.get(item.id)! }))
  const values = [opening, ...steps.map(step => step.balance)]
  const low = Math.min(...values), high = Math.max(...values)
  const span = day(to) - day(from) || 1
  const x = (at: number) => 3 + Math.min(1, Math.max(0, (at - day(from)) / span)) * 334
  const y = (balance: number) => high === low ? 52 : 8 + (high - balance) / (high - low) * 79
  const line = `M3 ${y(opening).toFixed(1)}` + steps.map(step => `H${x(step.at).toFixed(1)}V${y(step.balance).toFixed(1)}`).join('') + 'H337'
  const label = account.classification === 'liability' ? 'Sisa utang' : 'Saldo'

  return <>
    <svg className="ft-chart" viewBox="0 0 340 104" preserveAspectRatio="none" role="img" aria-label={`${label} ${account.name} dari ${formatRupiah(opening)} pada ${shortDate(from)} menjadi ${formatRupiah(closing)} sekarang`}>
      <path d={`${line}V103H3Z`} fill="var(--ft-area)" />
      <path d={line} fill="none" stroke="var(--ft-primary)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
    <div className="ft-axis"><span>{shortDate(from)} {formatRupiah(opening)}</span><span>Kini {formatRupiah(closing)}</span></div>
  </>
}
