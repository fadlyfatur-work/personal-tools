'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChartPieSlice, House, Plus, Target, Wallet } from '@phosphor-icons/react'
import { useFintrack } from './fintrack-provider'

const links = [
  { href: '/fintrack', label: 'Beranda', Icon: House },
  { href: '/fintrack/activity', label: 'Aktivitas', Icon: ChartPieSlice },
  { href: '/fintrack/goals', label: 'Tujuan', Icon: Target },
  { href: '/fintrack/manage', label: 'Kelola', Icon: Wallet },
]

export function BottomNav() {
  const pathname = usePathname()
  const { openComposer } = useFintrack()
  const items = links.map(({ href, label, Icon }) => {
    const active = href === '/fintrack' ? pathname === href : pathname.startsWith(href)
    return <Link key={href} href={href} aria-current={active ? 'page' : undefined}><Icon size={22} weight={active ? 'fill' : 'regular'} aria-hidden="true" /><span>{label}</span></Link>
  })

  return <nav className="ft-bottom-nav" aria-label="Navigasi utama FinTrack">
    {items.slice(0, 2)}
    <button className="ft-nav-compose" type="button" onClick={() => openComposer()}><span><Plus size={24} weight="bold" aria-hidden="true" /></span>Catat</button>
    {items.slice(2)}
  </nav>
}
