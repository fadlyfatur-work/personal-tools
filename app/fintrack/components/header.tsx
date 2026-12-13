'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { CaretLeft, User } from '@phosphor-icons/react'
import { jakartaDate } from '@/lib/fintrackPresentation'
import { Cover } from './cover'

function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Jakarta' }).format(new Date()))
  if (hour < 11) return 'Selamat pagi'
  if (hour < 15) return 'Selamat siang'
  if (hour < 18) return 'Selamat sore'
  return 'Selamat malam'
}

function Settings() {
  return <Link href="/fintrack/settings" className="ft-avatar" aria-label="Buka pengaturan"><User size={22} aria-hidden="true" /></Link>
}

/** Passbook cover that opens every screen. Without a title it greets the user (home). */
export function Header({ user, title, sub, back, children }: { user: { name: string; email: string }; title?: string; sub?: string; back?: boolean; children?: ReactNode }) {
  const today = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${jakartaDate()}T12:00:00Z`))
  return <Cover home={!title}>
    <div className="ft-top">
      {!title && <Settings />}
      {back && <Link href="/fintrack" className="ft-round" aria-label="Kembali ke beranda"><CaretLeft size={20} aria-hidden="true" /></Link>}
      <div>
        {!title && <small>{today}</small>}
        <h1>{title || `${greeting()}, ${user.name.trim().split(/\s+/)[0] || 'Anda'}`}</h1>
        {sub && <small>{sub}</small>}
      </div>
      {title && !back && <Settings />}
    </div>
    {children}
  </Cover>
}
