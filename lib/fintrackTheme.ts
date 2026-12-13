'use client'

import { useSyncExternalStore } from 'react'

export type Palette = 'forest' | 'ocean' | 'earth'
export type Theme = 'light' | 'dark'

/** Cover colour per palette and theme, also used for the browser bar. */
export const coverColors: Record<Palette, Record<Theme, string>> = {
  forest: { light: '#062f2a', dark: '#0c2b26' },
  ocean: { light: '#071f3a', dark: '#0c2440' },
  earth: { light: '#32170d', dark: '#2e1a11' },
}

function getPalette(): Palette {
  const saved = window.localStorage.getItem('fintrack-palette')
  return saved === 'ocean' || saved === 'earth' ? saved : 'forest'
}

function getTheme(): Theme {
  const saved = window.localStorage.getItem('fintrack-theme')
  if (saved === 'light' || saved === 'dark') return saved
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function subscribe(callback: () => void) {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  window.addEventListener('fintrack:appearance-changed', callback)
  window.addEventListener('storage', callback)
  media.addEventListener('change', callback)
  return () => {
    window.removeEventListener('fintrack:appearance-changed', callback)
    window.removeEventListener('storage', callback)
    media.removeEventListener('change', callback)
  }
}

export function setPalette(next: Palette) {
  window.localStorage.setItem('fintrack-palette', next)
  window.dispatchEvent(new Event('fintrack:appearance-changed'))
}

export function setTheme(next: Theme) {
  window.localStorage.setItem('fintrack-theme', next)
  window.dispatchEvent(new Event('fintrack:appearance-changed'))
}

export function useAppearance() {
  const palette = useSyncExternalStore<Palette>(subscribe, getPalette, () => 'forest')
  const theme = useSyncExternalStore<Theme>(subscribe, getTheme, () => 'light')
  return { palette, theme }
}
