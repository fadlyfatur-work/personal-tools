import type { Account, Transaction } from '@/types/fintrack'

/** Change a posted transaction makes to one wallet. Debt wallets store the amount owed as a positive balance. */
export function accountDelta(transaction: Transaction, account: Account) {
  const amount = Number(transaction.amount)
  let delta = 0
  if (transaction.from_account_id === account.id) delta += account.classification === 'liability' && (transaction.type === 'expense' || transaction.type === 'transfer') ? amount : -amount
  if (transaction.to_account_id === account.id) delta += account.classification === 'liability' && (transaction.type === 'income' || transaction.type === 'transfer') ? -amount : amount
  return delta
}

/** Balance after each transaction. `newestFirst` must be this wallet's newest posted transactions. */
export function runningBalances(account: Account, newestFirst: Transaction[]) {
  let balance = Number(account.current_balance)
  const after = new Map<string, number>()
  for (const transaction of newestFirst) {
    after.set(transaction.id, balance)
    balance -= accountDelta(transaction, account)
  }
  return { after, opening: balance }
}

/** Label for a transaction that has no category of its own. */
export function transactionKindLabel(transaction: Transaction, accounts: Account[]) {
  if (transaction.is_adjustment) return 'Sesuaikan saldo'
  if (transaction.debt_payment_expense) return 'Bayar utang'
  if (transaction.type !== 'transfer') return 'Tanpa kategori'
  const isDebt = (id?: string | null) => accounts.find(account => account.id === id)?.classification === 'liability'
  if (isDebt(transaction.to_account_id)) return 'Bayar utang'
  if (isDebt(transaction.from_account_id)) return 'Tambah utang'
  return 'Transfer'
}
