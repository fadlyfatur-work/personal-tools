import type { Metadata } from 'next'
import RabReconciliation from './reconciliation'

export const metadata: Metadata = {
  title: 'Pencocokan Master AHSP | Personal Tools',
  description: 'Cocokkan item RAB dari Excel, PDF, dan gambar dengan AHSP, lalu unduh rekap.',
}
export default function RabPage() { return <RabReconciliation /> }
