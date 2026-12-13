import type { Category, ReportSlice } from '@/types/fintrack'
import Link from 'next/link'
import { CaretDown } from '@phosphor-icons/react'
import { categoryBudget, sortCategoryTree } from '@/lib/fintrackCategories'
import { formatRupiah } from './account-card'

export function CategoryBudget({ category, categories, totals, month, used: totalUsed }: { category: Category; categories: Category[]; totals: ReportSlice[]; month: string; used?: number }) {
  const activityLink = (id: string) => ({ pathname: '/fintrack/activity', query: { month, parent_id: category.id, category_id: id } })
  const allChildren = sortCategoryTree(categories.filter(item => item.parent_id === category.id))
  const budget = categoryBudget(category, categories)
  const usedFor = (id: string) => Number(totals.find(item => item.category_id === id)?.amount || 0)
  const children = allChildren.filter(item => usedFor(item.id) > 0)
  const used = totalUsed ?? (usedFor(category.id) + allChildren.reduce((sum, item) => sum + usedFor(item.id), 0))
  const archivedUsed = Math.max(0, used - usedFor(category.id) - allChildren.reduce((sum, item) => sum + usedFor(item.id), 0))
  const hasDetails = children.length > 0 || archivedUsed > 0
  const percentage = budget ? Math.round(used / budget * 100) : 0
  const over = used > budget

  const head = <>
    <div className="ft-budget-head">
      <span className="ft-emoji" aria-hidden="true">{category.emoji || '🏷️'}</span>
      <span className="ft-row-copy"><strong>{category.name}</strong><span>{over ? 'Lewat budget' : 'Sisa budget'}</span></span>
      <span className={over ? 'ft-left ft-negative' : 'ft-left'}>{formatRupiah(Math.abs(budget - used))}</span>
      {hasDetails && <CaretDown className="ft-caret" size={18} aria-hidden="true" />}
    </div>
    <span className="ft-track" data-over={over}><i style={{ width: `${Math.min(percentage, 100)}%` }} /></span>
    <div className="ft-budget-foot"><span>Terpakai {formatRupiah(used)} dari {formatRupiah(budget)}</span><span>{percentage}%</span></div>
  </>

  if (!hasDetails) return <Link href={activityLink(category.id)} className="ft-card ft-budget" style={{ display: 'block' }} aria-label={`${category.name}, ${over ? 'lewat budget' : 'sisa budget'} ${formatRupiah(Math.abs(budget - used))}. Lihat transaksi`}>{head}</Link>

  return <details className="ft-card ft-budget">
    <summary>{head}</summary>
    {children.map(child => {
      const spent = usedFor(child.id), target = Number(child.budget_amount || 0)
      return <Link href={activityLink(child.id)} key={child.id} className="ft-sub">
        <span>{child.emoji} {child.name}<small>{target ? `Budget ${formatRupiah(target)}` : 'Tanpa budget'}</small></span>
        <b className={target > 0 && spent > target ? 'ft-negative' : undefined}>{target ? `${spent > target ? 'Lebih' : 'Sisa'} ${formatRupiah(Math.abs(target - spent))}` : formatRupiah(spent)}</b>
      </Link>
    })}
    {usedFor(category.id) > 0 && <Link href={activityLink(category.id)} className="ft-sub"><span>Langsung ke {category.name}</span><b>{formatRupiah(usedFor(category.id))}</b></Link>}
    {archivedUsed > 0 && <div className="ft-sub"><span>Subkategori diarsipkan</span><b>{formatRupiah(archivedUsed)}</b></div>}
  </details>
}
