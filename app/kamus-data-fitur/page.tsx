import type { Metadata } from 'next'
import Link from 'next/link'
import { Outfit } from 'next/font/google'
import { ArrowLeft, ArrowUpRight, Database } from '@phosphor-icons/react/dist/ssr'
import { cookies } from 'next/headers'
import { dictionaries } from '@/lib/kamusData'
import { isKamusTokenValid, KAMUS_COOKIE } from '@/lib/kamusDataAuth'
import { LogoutButton, PinForm } from './pin-form'
import portfolio from '../components/portfolio/portfolio.module.css'
import styles from './kamus-data.module.css'

export const dynamic = 'force-dynamic'

const outfit = Outfit({ subsets: ['latin'], display: 'swap' })

export const metadata: Metadata = {
  title: 'Kamus Data & Fitur | Personal Tools',
  description: 'Kamus data (tabel, kolom, keterangan) dan peta fitur SIPASTI.',
}

export default async function KamusDataPage() {
  const authenticated = await isKamusTokenValid((await cookies()).get(KAMUS_COOKIE)?.value)
  return <div className={`${portfolio.portfolio} ${outfit.className} ${styles.page}`}>
    <a className={portfolio.skipLink} href="#main">Lewati ke konten</a>
    <header className={portfolio.header}>
      <div className={portfolio.navInner}>
        <Link href="/" className={portfolio.brand} aria-label="Fdly.dev, Beranda">Fdly<span>.dev</span></Link>
        <Link href="/menu" className={styles.backLink}><ArrowLeft size={18} aria-hidden="true" />Menu aplikasi</Link>
      </div>
    </header>
    <main id="main" className={portfolio.container}>
      <div className={portfolio.sectionBar}><span>Personal Tools / Kamus Data &amp; Fitur</span><span>{authenticated ? <LogoutButton /> : 'Terkunci PIN'}</span></div>
      <header className={styles.intro}>
        <h1>Kamus <span>Data &amp; Fitur</span></h1>
        <p>{authenticated ? 'Pilih kamus data atau peta fitur yang ingin dilihat.' : 'Kamus data dan peta fitur dilindungi PIN.'}</p>
      </header>
      {authenticated ? <ul className={styles.list}>
        {dictionaries.map(dictionary => <li key={dictionary.file}>
          <a href={`/kamus-data-fitur/files/${dictionary.file}`} className={styles.item}>
            <span className={styles.icon}><Database size={22} aria-hidden="true" /></span>
            <div>
              <h2>{dictionary.title}</h2>
              <p>{dictionary.description}</p>
              <span className={styles.meta}>Buka dokumen</span>
            </div>
            <ArrowUpRight className={styles.open} size={20} aria-hidden="true" />
          </a>
        </li>)}
      </ul> : <PinForm titles={dictionaries.map(dictionary => dictionary.title)} />}
    </main>
  </div>
}
