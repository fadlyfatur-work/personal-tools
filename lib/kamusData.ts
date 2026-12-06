// Registri kamus data. File HTML beserta asetnya diletakkan apa adanya di kamus-data-files/<folder>/
// (di luar public/, supaya hanya bisa dibuka setelah PIN benar lewat /kamus-data/files/...).
// Untuk menambah kamus baru: buat foldernya di kamus-data-files lalu tambahkan entri di sini.

export type KamusDictionary = {
  title: string
  description: string
  /** Path file HTML relatif terhadap kamus-data-files/ */
  file: string
}

export const dictionaries: KamusDictionary[] = [
  { title: 'SIPASTI', description: 'Kamus data aplikasi SIPASTI.', file: 'sipasti/index.html' },
  { title: 'SIPASTI PEMDA', description: 'Kamus data aplikasi SIPASTI untuk pemerintah daerah.', file: 'sipasti-pemda/kamus-data-gabungan.html' },
]
