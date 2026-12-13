-- FinTrack: penyesuaian saldo dan transaksi rutin.
-- Jalankan lewat Supabase SQL Editor setelah 202610250001_fintrack_debt_payment_expense.sql.
begin;

-- Penyesuaian saldo mengubah saldo dompet tanpa masuk laporan pemasukan atau pengeluaran.
alter table public.fintrack_transactions add column is_adjustment boolean not null default false;

create function public.fintrack_adjust_balance(
  p_actor_id uuid, p_account_id uuid, p_new_balance numeric, p_date date default current_date
) returns public.fintrack_transactions
language plpgsql security definer set search_path = public as $$
declare
  v_account public.fintrack_accounts;
  v_txn public.fintrack_transactions;
  v_diff numeric(18, 2);
  v_debt boolean;
  v_into boolean;
begin
  if not public.fintrack_can_manage_account(p_actor_id, p_account_id) then raise exception 'Tidak punya akses ke dompet'; end if;
  select * into v_account from public.fintrack_accounts where id = p_account_id for update;
  if not found or v_account.archived then raise exception 'Dompet tidak ditemukan'; end if;
  if exists (select 1 from public.fintrack_goals where account_id = p_account_id) then raise exception 'Saldo dompet tujuan diubah lewat menu Tujuan'; end if;
  v_debt := v_account.classification = 'liability';
  if v_debt and p_new_balance < 0 then raise exception 'Sisa utang tidak boleh minus'; end if;
  v_diff := p_new_balance - v_account.current_balance;
  if v_diff = 0 then raise exception 'Saldo sudah sama'; end if;
  -- Pemasukan menambah aset dan mengurangi utang; pengeluaran sebaliknya.
  v_into := (v_diff > 0) <> v_debt;
  v_txn := public.fintrack_create_transaction(
    p_actor_id, case when v_into then 'income' else 'expense' end, abs(v_diff),
    case when v_into then null else p_account_id end,
    case when v_into then p_account_id else null end,
    null, 'Sesuaikan saldo', p_date, true);
  update public.fintrack_transactions set is_adjustment = true where id = v_txn.id returning * into v_txn;
  return v_txn;
end $$;

create table public.fintrack_recurring (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.fintrack_users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  type text not null check (type in ('income', 'expense', 'transfer')),
  amount numeric(18, 2) not null check (amount > 0),
  from_account_id uuid references public.fintrack_accounts(id) on delete cascade,
  to_account_id uuid references public.fintrack_accounts(id) on delete cascade,
  category_id uuid references public.fintrack_categories(id) on delete set null,
  debt_payment_expense boolean not null default false,
  day_of_month smallint not null check (day_of_month between 1 and 31),
  next_due date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index fintrack_recurring_user_due_idx on public.fintrack_recurring(user_id, next_due);
alter table public.fintrack_recurring enable row level security;
revoke all on public.fintrack_recurring from anon, authenticated;
grant all on public.fintrack_recurring to service_role;

-- Tanggal yang sama bulan depan; tanggal 29-31 jatuh ke akhir bulan bila perlu.
create function public.fintrack_next_monthly(p_from date, p_day int) returns date
language sql immutable as $$
  select (month_start + (least(p_day, extract(day from (month_start + interval '1 month - 1 day'))::int) - 1) * interval '1 day')::date
  from (select (date_trunc('month', p_from) + interval '1 month')::date as month_start) months
$$;

-- Mencatat satu jadwal dan memajukan jatuh temponya dalam satu transaksi database.
create function public.fintrack_record_recurring(
  p_actor_id uuid, p_id uuid, p_due date, p_date date, p_allow_negative boolean default false
) returns public.fintrack_transactions
language plpgsql security definer set search_path = public as $$
declare
  v_item public.fintrack_recurring;
  v_txn public.fintrack_transactions;
begin
  select * into v_item from public.fintrack_recurring where id = p_id and user_id = p_actor_id for update;
  if not found then raise exception 'Jadwal tidak ditemukan'; end if;
  if v_item.next_due <> p_due then raise exception 'FINTRACK_ALREADY_RECORDED'; end if;
  if v_item.to_account_id is not null and exists (
    select 1 from public.fintrack_accounts
    where id = v_item.to_account_id and classification = 'liability' and current_balance < v_item.amount
  ) then raise exception 'FINTRACK_DEBT_OVERPAY'; end if;
  v_txn := public.fintrack_create_transaction(
    p_actor_id, v_item.type, v_item.amount, v_item.from_account_id, v_item.to_account_id,
    v_item.category_id, v_item.name, p_date, p_allow_negative);
  if v_item.debt_payment_expense and v_item.type = 'transfer' then
    update public.fintrack_transactions set debt_payment_expense = true where id = v_txn.id returning * into v_txn;
  end if;
  update public.fintrack_recurring
    set next_due = public.fintrack_next_monthly(v_item.next_due, v_item.day_of_month), updated_at = now()
    where id = v_item.id;
  return v_txn;
end $$;

revoke all on function public.fintrack_adjust_balance(uuid, uuid, numeric, date) from public, anon, authenticated;
revoke all on function public.fintrack_record_recurring(uuid, uuid, date, date, boolean) from public, anon, authenticated;
revoke all on function public.fintrack_next_monthly(date, int) from public, anon, authenticated;
grant execute on function public.fintrack_adjust_balance(uuid, uuid, numeric, date) to service_role;
grant execute on function public.fintrack_record_recurring(uuid, uuid, date, date, boolean) to service_role;
grant execute on function public.fintrack_next_monthly(date, int) to service_role;
commit;

-- OPSIONAL, jalankan terpisah setelah dicek: dompet utang lama dibuat di luar Aset bersih.
-- Lihat dulu:
--   select id, name, current_balance from public.fintrack_accounts where classification = 'liability' and include_in_net_worth = false and archived = false;
-- Bila semuanya memang harus dihitung:
--   update public.fintrack_accounts set include_in_net_worth = true where classification = 'liability' and include_in_net_worth = false and archived = false;
