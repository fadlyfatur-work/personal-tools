'use client'

import { ArrowDownLeft, ArrowUpRight, ArrowsLeftRight, Receipt, Scales } from '@phosphor-icons/react'
import { reportTransactionType } from '@/lib/fintrackCategories'
import { groupTransactions, transactionDayLabel } from '@/lib/fintrackPresentation'
import { accountDelta, transactionKindLabel } from '@/lib/fintrackLedger'
import type { Account, Category, Transaction } from '@/types/fintrack'
import { formatRupiah } from './account-card'

const time = (value?: string) => value ? new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(value)) : ''

/** Transactions grouped by date. With `wallet`, amounts follow that wallet and show its running balance. */
export function TransactionList({ transactions, accounts, categories, onEdit, showSubtotal = true, wallet, balances, emptyLabel = 'Belum ada transaksi. Catat transaksi pertama Anda.' }: { transactions: Transaction[]; accounts: Account[]; categories: Category[]; onEdit: (item: Transaction) => void; showSubtotal?: boolean; wallet?: Account | null; balances?: Map<string, number>; emptyLabel?: string }) {
  if (!transactions.length) return <div className="ft-card ft-empty"><Receipt size={32} aria-hidden="true" /><p>{emptyLabel}</p></div>
  const walletName = (id?: string | null) => accounts.find(account => account.id === id)?.name || 'Dompet'

  return <>{groupTransactions(transactions).map(([day, items]) => {
    const total = (type: 'income' | 'expense') => items.filter(item => reportTransactionType(item) === type).reduce((sum, item) => sum + Number(item.amount), 0)
    const net = total('income') - total('expense')
    return <section key={day}>
      <div className="ft-day"><h3>{transactionDayLabel(day)}</h3>{showSubtotal && net !== 0 && <span><span className="ft-sr-only">Subtotal </span>{net > 0 ? '+' : '−'}{formatRupiah(Math.abs(net))}</span>}</div>
      <ul className="ft-card ft-rows">{items.map(item => {
        const category = categories.find(entry => entry.id === item.category_id)
        const kind = reportTransactionType(item)
        const Icon = item.is_adjustment ? Scales : item.type === 'income' ? ArrowDownLeft : kind === 'expense' ? ArrowUpRight : ArrowsLeftRight
        const label = category?.name || transactionKindLabel(item, accounts)
        const where = item.type === 'transfer' ? `${walletName(item.from_account_id)} ke ${walletName(item.to_account_id)}` : walletName(item.type === 'income' ? item.to_account_id : item.from_account_id)
        const delta = wallet ? accountDelta(item, wallet) : 0
        const sign = wallet
          ? ((wallet.classification === 'liability' ? delta > 0 : delta < 0) ? '−' : (kind === 'income' ? '+' : ''))
          : (kind === 'income' ? '+' : kind === 'expense' ? '−' : '')
        const after = balances?.get(item.id)
        return <li key={item.id}>
          <button type="button" className="ft-row-button" onClick={() => onEdit(item)}>
            <span className="ft-emoji" aria-hidden="true">{category?.emoji || <Icon size={20} />}</span>
            <span className="ft-row-copy"><strong>{item.note || label}</strong><span>{[item.note ? label : '', where, time(item.created_at)].filter(Boolean).join(', ')}</span></span>
            <span className="ft-row-amount"><strong className={kind === 'income' && !wallet ? 'ft-positive' : sign === '+' ? 'ft-positive' : undefined}>{sign}{formatRupiah(item.amount)}</strong>{after !== undefined && <span>{formatRupiah(after)}</span>}</span>
          </button>
        </li>
      })}</ul>
    </section>
  })}</>
}
