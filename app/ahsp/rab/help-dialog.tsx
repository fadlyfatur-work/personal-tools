'use client'

import { useEffect, useRef } from 'react'
import base from '../catalog.module.css'
import styles from './reconciliation.module.css'

const steps = [
  'Pilih jenis daftar. Umum mencocokkan kode, uraian, dan satuan. RAB juga membaca volume dan harga.',
  'Unggah file Excel (.xlsx, maksimal 10 MB). Satu sheet memuat sampai 5.000 baris; kalau lebih, pecah ke sheet lain.',
  'Cek pemetaan kolom, lalu klik Baca dan cocokkan.',
  'Tunggu sampai selesai. Hasil terbagi menjadi tab Cocok, Tidak cocok, dan Dikecualikan.',
  'Di tab Tidak cocok, tentukan pasangan tiap item: Gunakan, Cari pasangan, atau Tidak ada kecocokan.',
  'Unduh Excel. Pakai Rekap komponen kalau butuh total tenaga, material, dan peralatan.',
]

const buttons: [string, string][] = [
  ['Perhitungan tersimpan (ikon jam)', 'Buka, simpan, atau hapus perhitungan yang tersimpan di browser ini.'],
  ['AI', 'Baca daftar dari PDF atau gambar. Hanya untuk jenis RAB.'],
  ['Unduh Excel', 'Simpan hasil pencocokan sebagai file Excel.'],
  ['Rekap komponen', 'Hitung total tenaga, material, dan peralatan dari item yang cocok.'],
  ['Ubah pemetaan', 'Kembali ke pemilihan kolom. Hasil dan keputusan manual dikosongkan.'],
  ['Ganti file', 'Mulai lagi dengan file lain.'],
  ['Lanjutkan pencocokan', 'Muncul kalau masih ada item yang belum dicocokkan.'],
  ['Gunakan', 'Tetapkan kandidat sebagai pasangan item.'],
  ['Periksa data', 'Koreksi uraian, kode, atau satuan, atau kecualikan barisnya.'],
  ['Cari pasangan', 'Cari kandidat sendiri dengan kata kunci, metode, dan filter satuan.'],
  ['Tidak ada kecocokan', 'Tandai item tidak punya pasangan AHSP. Item dilewati.'],
  ['Batalkan pasangan', 'Batalkan keputusan dan cocokkan ulang item.'],
  ['Tab Dikecualikan', 'Baris yang bukan pekerjaan, misalnya judul dan subtotal. Bisa dimasukkan kembali.'],
  ['Ikon ?', 'Arti angka rekap dan arti tag perbedaan.'],
]

export default function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])
  return <dialog ref={dialog} className={`${base.dialog} ${styles.dialog}`} aria-labelledby="help-title" onClose={onClose}>
    <div className={styles.modalHeader}><h2 id="help-title">Bantuan pencocokan AHSP</h2><button type="button" onClick={() => dialog.current?.close()}>Tutup</button></div>
    {open && <div className={`${styles.modalBody} ${styles.helpBody}`}>
      <h3>Cara pakai</h3>
      <ol>{steps.map(step => <li key={step}>{step}</li>)}</ol>
      <h3>Fungsi tombol</h3>
      <dl>{buttons.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
    </div>}
  </dialog>
}
