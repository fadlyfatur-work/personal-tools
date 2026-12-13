'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AuthCover } from '../components/auth-cover'
import { fintrackRequest } from '@/lib/fintrackRequest'
import { useFintrack } from '../components/fintrack-provider'

export default function RegisterPage() {
  const router = useRouter()
  const { beginTask, endTask } = useFintrack()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function register(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    beginTask('register', 'Membuat akun')
    try {
      const response = await fintrackRequest('/api/fintrack/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, pin }) })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(body.error || 'Akun tidak dapat dibuat.')
        return
      }
      router.replace('/fintrack')
      router.refresh()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Akun tidak dapat dibuat.')
    } finally {
      setSaving(false)
      endTask('register')
    }
  }

  return <main className="ft-login">
    <AuthCover title="Daftar FinTrack" lead="Cukup nama, email, dan PIN 6 digit. Tanpa kode OTP." />
    <div className="ft-login-panel">
      {error && <p className="ft-inline-message ft-error" role="alert">{error}</p>}
      <form className="ft-form" onSubmit={register} data-updating={saving}>
        <div className="ft-field"><label htmlFor="register-name">Nama</label><input id="register-name" className="ft-input" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required /></div>
        <div className="ft-field"><label htmlFor="register-email">Email</label><input id="register-email" className="ft-input" type="email" inputMode="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@email.com" required /></div>
        <div className="ft-field"><label htmlFor="register-pin">PIN 6 digit</label><input id="register-pin" className="ft-input" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin} onChange={(event) => setPin(event.target.value.replace(/[^0-9]/g, ''))} required /></div>
        <button className="ft-button ft-button-primary" type="submit" disabled={saving || pin.length !== 6}>{saving ? 'Membuat akun...' : 'Buat akun'}</button>
      </form>
      <p className="ft-muted">Sudah punya akun? <Link href="/fintrack/login">Masuk</Link></p>
    </div>
  </main>
}
