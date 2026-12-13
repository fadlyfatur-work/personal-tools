import type { Account } from '@/types/fintrack'
import { EyeSlash } from '@phosphor-icons/react'
import { ProviderIcon } from './provider-icon'

export function formatRupiah(value: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value) || 0)
}

/** Balance as shown in lists: debts read as a minus amount. */
export function walletBalance(account: Pick<Account, 'classification' | 'current_balance'>) {
  const value = Number(account.current_balance) || 0
  return account.classification === 'liability' && value > 0 ? `−${formatRupiah(value)}` : formatRupiah(value)
}

export function AccountCard({ account, selected, onClick }: { account: Account; selected: boolean; onClick: () => void }) {
  const excluded = account.include_in_net_worth === false
  return <button type="button" className="ft-wallet" aria-pressed={selected} onClick={onClick}>
    <span><ProviderIcon account={account} compact /><span>{account.name}</span>{excluded && <EyeSlash size={14} aria-hidden="true" />}</span>
    <b className={account.classification === 'liability' && Number(account.current_balance) > 0 ? 'ft-negative' : undefined}>{walletBalance(account)}</b>
    {excluded && <span className="ft-sr-only">Tidak dihitung dalam aset</span>}
    {account.access_role !== 'owner' && <span className="ft-sr-only">Dibagikan kepada Anda</span>}
  </button>
}
