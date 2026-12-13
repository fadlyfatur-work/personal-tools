'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { loginCallbackMessage } from '@/lib/fintrackUx'
import Link from 'next/link'
import { GoogleLogo } from '@phosphor-icons/react'
import { AuthCover } from '../components/auth-cover'
import { getSupabaseBrowser } from '@/lib/supabaseBrowser'
import { fintrackRequest } from '@/lib/fintrackRequest'
import { useFintrack } from '../components/fintrack-provider'

export default function LoginPage() {
  return <Suspense fallback={<p role="status">Memuat halaman masuk...</p>}><LoginContent /></Suspense>
}

function LoginContent() {
  const params = useSearchParams()
  const router = useRouter()
  const { beginTask, endTask } = useFintrack()
  const [googleLoading, setGoogleLoading] = useState(false)
  const [pinLoading, setPinLoading] = useState(false)
  const [email, setEmail] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState(() => loginCallbackMessage(params.get('error')))

  async function signInWithGoogle() {
    setGoogleLoading(true)
    setError('')
    const supabase = getSupabaseBrowser()
    const configuredSite = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '')
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${configuredSite || window.location.origin}/auth/callback` },
    })
    if (oauthError) {
      setError('Tidak dapat membuka login Google. Coba lagi.')
      setGoogleLoading(false)
    }
  }

  async function signInWithPin(event: React.FormEvent) {
    event.preventDefault()
    setPinLoading(true)
    setError('')
    beginTask('pin-login', 'Memeriksa email dan PIN')
    try {
      const response = await fintrackRequest('/api/fintrack/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, pin }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(body.error || 'Email atau PIN tidak sesuai.')
        return
      }
      router.replace('/fintrack')
      router.refresh()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Login PIN belum dapat diproses.')
    } finally {
      setPinLoading(false)
      endTask('pin-login')
    }
  }

  return (
    <main className="ft-login">
      <AuthCover title="Uang Anda, lebih mudah dipahami." lead="Catat transaksi, lihat posisi uang, dan bagikan dompet." />
      <div className="ft-login-panel">
        {error && <p className="ft-inline-message ft-error" role="alert">{error}</p>}
        <form className="ft-form" onSubmit={signInWithPin} data-updating={pinLoading}>
          <div className="ft-field">
            <label htmlFor="login-email">Email</label>
            <input id="login-email" className="ft-input" type="email" inputMode="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@email.com" required />
          </div>
          <div className="ft-field">
            <label htmlFor="login-pin">PIN 6 digit</label>
            <input id="login-pin" className="ft-input" type="password" inputMode="numeric" autoComplete="current-password" maxLength={6} value={pin} onChange={(event) => setPin(event.target.value.replace(/[^0-9]/g, ''))} required />
          </div>
          <button className="ft-button ft-button-primary" type="submit" disabled={pinLoading || pin.length !== 6}>{pinLoading ? 'Memeriksa...' : 'Masuk dengan PIN'}</button>
        </form>
        <p className="ft-login-divider">atau</p>
        <button type="button" className="ft-button" onClick={signInWithGoogle} disabled={googleLoading || pinLoading}>
          <GoogleLogo size={20} weight="bold" aria-hidden="true" />
          {googleLoading ? 'Membuka Google...' : 'Lanjutkan dengan Google'}
        </button>
        <p className="ft-muted">Lupa atau belum punya PIN? Masuk dengan Google, lalu buat PIN di Pengaturan.</p>
        <p className="ft-muted">Belum punya akun? <Link href="/fintrack/register">Daftar dengan email dan PIN</Link></p>
      </div>
    </main>
  )
}
