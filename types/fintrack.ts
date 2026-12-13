export interface FintrackUser {
  id: string
  name: string
  email: string
  avatar_url?: string | null
}

export type AccountKind = 'cash' | 'bank' | 'ewallet' | 'emergency_fund' | 'investment' | 'debt' | 'receivable'
export type AccountClassification = 'asset' | 'liability'

export interface Account {
  provider_code?: string | null
  is_goal?: boolean
  id: string
  plan_id: string
  name: string
  kind: AccountKind
  classification: AccountClassification
  initial_balance: number
  current_balance: number
  include_in_net_worth: boolean
  sort_order: number
  archived: boolean
  access_role: 'owner' | 'member' | 'viewer'
  can_manage: boolean
  /** Debt wallets only: true when purchases were recorded directly against this debt. */
  has_purchases?: boolean
}

export interface Category {
  parent_id?: string | null
  budget_mode?: 'fixed' | 'children'
  usage_count?: number
  id: string
  plan_id: string
  name: string
  type: 'income' | 'expense'
  emoji?: string | null
  budget_amount?: number | null
  archived_at?: string | null
}

export type TransactionType = 'income' | 'expense' | 'transfer'

export interface Transaction {
  debt_payment_expense?: boolean
  is_adjustment?: boolean
  goal_item_id?: string | null
  id: string
  plan_id: string
  from_account_id?: string | null
  to_account_id?: string | null
  category_id?: string | null
  amount: number
  type: TransactionType
  note?: string | null
  transaction_date: string
  created_at?: string
  status?: 'posted' | 'voided'
}

export interface GoalItem {
  id: string
  goal_id: string
  name: string
  estimated_amount: number
  spent: number
}

export interface Goal {
  id: string
  account_id: string
  name: string
  emoji: string
  target_amount: number
  target_date: string | null
  status: 'active' | 'completed' | 'archived'
  kind: 'purchase' | 'investment'
  current_balance: number
  spent: number
  items: GoalItem[]
}

export interface FintrackSummary {
  assets: number
  liabilities: number
  net_worth: number
  income: number
  expense: number
}

export interface ReportSlice {
  category_id: string | null
  category_ids: string[]
  name: string
  emoji?: string | null
  amount: number
}

export interface FintrackReport {
  calendar_days?: Array<{ day: string; income: boolean; expense: boolean }>
  category_expense?: ReportSlice[]
  month: string
  period_start: string
  period_end: string
  income: ReportSlice[]
  expense: ReportSlice[]
  transactions: Transaction[]
  transaction_total: number
  transaction_page: number
  transaction_page_size: number
  category_income?: ReportSlice[]
  previous: { month: string; income: number; expense: number; income_categories?: ReportSlice[]; expense_categories?: ReportSlice[] }
  daily: Array<{ day: string; income: number; expense: number }>
  weekly: Array<{ key: string; label: string; income: number; expense: number }>
  monthly: Array<{ key: string; label: string; income: number; expense: number }>
  trend_detail_loaded: boolean
}

export interface FintrackCollaboration {
  owned_accounts: Array<{ id: string; name: string; kind: string; current_balance: number }>
  pending_requests: Array<{ id: string; account_id: string; requester_id: string; requester: { name: string; email: string } | null; account: { name: string } | null }>
  shared_with_me: unknown[]
  collaborators: Array<{ account_id: string; user_id: string; user: { name: string; email: string } | null; account: { name: string } | null }>
}

export interface FintrackBootstrap {
  user: FintrackUser
  has_pin: boolean
  month_cutoff_day: number
  sort_accounts_by_balance: boolean
  personal_plan_id: string | null
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  summary: FintrackSummary
  report: FintrackReport
  collaboration: FintrackCollaboration
  /** True when the server has a Gemini key for receipt scanning. */
  receipt_scan?: boolean
}
