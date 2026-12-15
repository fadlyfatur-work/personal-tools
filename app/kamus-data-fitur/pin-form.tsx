'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { LockSimple, SignOut } from '@phosphor-icons/react'
import styles from './kamus-data.module.css'

export function PinForm({ titles }: { titles: string[] }) {
  const router = useRouter()
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const response = await fetch('/kamus-data-fitur/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'Akses belum dapat dibuka. Coba lagi.')
      setPin(''); router.refresh()
    } catch (err) { setError(err instanceof Error ? err.message : 'Akses belum dapat dibuka. Coba lagi.') } finally { setBusy(false) }
  }
  const filled = Math.min(pin.length, 6)
  return <section className={styles.lock} aria-labelledby="kamus-login-title">
    <form className={styles.lockForm} onSubmit={submit} noValidate={false}>
      <h2 id="kamus-login-title">Masukkan PIN</h2>
      <p>Gunakan PIN akses, 6 sampai 12 angka.</p>
      <label htmlFor="kamus-pin" className={styles.srOnly}>PIN</label>
      <div className={styles.pinRow}>
        <div className={styles.pinField} data-invalid={error ? 'true' : undefined}>
          <input id="kamus-pin" type="password" inputMode="numeric" pattern="[0-9]{6,12}" minLength={6} maxLength={12} autoComplete="current-password" autoFocus
            value={pin} onChange={event => { setPin(event.target.value.replace(/\D/g, '')); if (error) setError('') }}
            required aria-invalid={error ? true : undefined} aria-describedby={error ? 'kamus-pin-error' : undefined} />
          <span className={styles.pinTicks} aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <i key={index} data-on={index < filled ? 'true' : undefined} />)}</span>
        </div>
        <button type="submit" className={styles.primaryButton} disabled={busy || pin.length < 6}>{busy ? 'Memeriksa…' : 'Buka dokumen'}</button>
      </div>
      <p id="kamus-pin-error" role="alert" className={styles.error}>{error}</p>
    </form>
    <aside className={styles.lockAside} aria-label="Isi setelah PIN benar">
      <p>Setelah PIN benar, Anda bisa membuka:</p>
      <ul>{titles.map(title => <li key={title}><LockSimple size={16} aria-hidden="true" />{title}</li>)}</ul>
      <small>Sesi berlaku 8 jam di perangkat ini.</small>
    </aside>
  </section>
}

export function LogoutButton() {
  const router = useRouter()
  return <button type="button" className={styles.logout} onClick={async () => { await fetch('/kamus-data-fitur/session', { method: 'DELETE' }); router.refresh() }}>
    <SignOut size={16} aria-hidden="true" />Keluar
  </button>
}
