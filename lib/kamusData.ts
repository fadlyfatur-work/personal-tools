// Registri kamus data dan peta fitur. File HTML beserta asetnya disimpan di bucket privat Supabase
// `kamus-data-private` (bukan di repo git), dan hanya bisa dibuka setelah PIN benar lewat /kamus-data-fitur/files/...
// Untuk menambah kamus baru: taruh foldernya di kamus-data-files/ (lokal, di-gitignore), jalankan
// `node scripts/upload-kamus-data.mjs`, lalu tambahkan entri di sini.

export const KAMUS_BUCKET = 'kamus-data-private'

export type KamusDictionary = {
  title: string
  description: string
  /** Path file HTML relatif terhadap root bucket */
  file: string
}

export const dictionaries: KamusDictionary[] = [
  { title: 'SIPASTI', description: 'Kamus data aplikasi SIPASTI.', file: 'sipasti/index.html' },
  { title: 'SIPASTI PEMDA', description: 'Kamus data aplikasi SIPASTI untuk pemerintah daerah.', file: 'sipasti-pemda/kamus-data-gabungan.html' },
  { title: 'Peta Fitur SIPASTI 3.1', description: 'Peta modul, fitur, sub fitur, dan fungsi SIPASTI 3.1 (ikhtisar eksekutif).', file: 'peta-fitur/peta-fitur-sipasti-3-1.html' },
]
