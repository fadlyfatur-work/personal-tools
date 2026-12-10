import type { Metadata } from 'next'
import ApprovalPage from './ui'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Approval analisis AHSP | Personal Tools', description: 'Pemeriksaan usulan rincian analisis AHSP oleh admin.' }
export default function Page() { return <ApprovalPage /> }
