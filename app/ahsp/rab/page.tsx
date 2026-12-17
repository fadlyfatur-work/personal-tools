import type { Metadata } from 'next'
import RabReconciliation from './reconciliation'

export const metadata: Metadata = {
  title: 'Pencocokan AHSP | Personal Tools',
  description: 'Cocokkan daftar pekerjaan Excel atau RAB dengan AHSP, lalu unduh rekap.',
}
export default function RabPage() { return <RabReconciliation /> }
