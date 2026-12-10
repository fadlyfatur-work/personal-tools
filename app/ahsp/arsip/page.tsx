import type { Metadata } from 'next'
import ArchivePage from './ui'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Arsip item AHSP | Personal Tools', description: 'Daftar item pekerjaan AHSP yang diarsipkan.' }

export default function Page() { return <ArchivePage /> }
