'use client'

import { Moon, Sun } from '@phosphor-icons/react'
import { Cover } from './cover'
import { useFintrack } from './fintrack-provider'

export function AuthCover({ title, lead }: { title: string; lead: string }) {
  const { theme, setTheme } = useFintrack()
  return <Cover>
    <div className="ft-top">
      <div><strong>FinTrack</strong></div>
      <button type="button" className="ft-round" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Gunakan mode terang' : 'Gunakan mode gelap'}>{theme === 'dark' ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}</button>
    </div>
    <h1>{title}</h1>
    <p className="ft-login-lead">{lead}</p>
  </Cover>
}
