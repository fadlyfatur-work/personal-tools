# Perapian UX/UI halaman Pencocokan RAB (`/ahsp/rab`)

Tanggal: 2026-12-16 · Ukuran: perubahan kecil (cara A)

## Maksud

Pengguna bingung memahami fitur karena terlalu banyak teks dan tidak ada
urutan sorotan: semua panel berbobot sama, merah jatuh pada angka gagal,
dan penjelasan tampil sebelum dibutuhkan. Tujuan: mata langsung tahu apa
yang harus dilakukan berikutnya, teks panduan ringkas.

## Sasaran

1. Kalimat status di atas hasil, sebaris dengan nama file, menyebut
   tindakan berikutnya (contoh: "43 item perlu ditinjau · 10 baris
   dikecualikan perlu dicek"; selesai: "Semua item selesai").
2. Panel hanya tampil saat relevan.
3. Merah hanya untuk hal yang butuh tindakan.
4. Teks panduan ringkas, satu istilah per konsep, muncul di tempat ia
   dibutuhkan.

## Bukan sasaran

- Tidak mengubah alur (tidak ada stepper), logika pencocokan, ekspor,
  penyimpanan, atau API.
- Struktur tabel hasil dan rekap angka tetap (poin 2 dan 3 tidak
  dipilih); hanya teks, warna, dan tata letaknya dirapikan.
- Tidak menghapus fakta yang perlu diketahui pengguna (batas ukuran,
  privasi AI); hanya dipindah ke saat relevan.

## Pendekatan

- **A. Rapikan di tempat (dipilih).** Alur dan komponen tetap; ubah apa
  yang tampil, kapan, dan seberapa menonjol. Risiko rendah, sesuai
  keluhan (teks dan sorotan).
- B. Alur bertahap dengan stepper. Lebih jelas posisi pengguna, tetapi
  menyusun ulang navigasi, simpanan, dan alur AI. Ditunda; dipertimbangkan
  bila A belum cukup.

## Rancangan

### Akses AI jadi tombol di header (keputusan pengguna)

- Tombol "AI" (ikon + label) di sebelah toggle tema pada header.
- Klik membuka modal berisi: akses pengelola (buka/kunci kunci akses),
  jumlah profil, tombol Pengaturan AI (membuka `AiSettings` yang sudah
  ada), dan Aktivitas API AI beserta filter dan unduh log.
- Panel "Pembacaan PDF & gambar" tidak lagi tampil permanen. Alur impor
  (pilih halaman, periksa teks, periksa item) tampil inline hanya saat
  file PDF/gambar diunggah.
- Bila file PDF/gambar diunggah saat akses masih terkunci, alur impor
  menampilkan satu ajakan "Buka akses AI" yang membuka modal yang sama.
- Langkah alur impor diberi label "1 Pilih halaman · 2 Periksa teks ·
  3 Periksa item"; istilah "JSON" dan "upstream" tidak tampil di layar
  utama (boleh tetap di dalam Pengaturan/Aktivitas, area pengelola).

### Layar unggah dan simpanan

- Unggah: satu baris "Excel, PDF, atau gambar · maks. 10 MB" dan area
  pilih file. Batas sheet/baris muncul di langkah atur kolom; batas
  halaman muncul di alur impor AI. Catatan privasi AI muncul di alur
  impor AI saja.
- "Perhitungan tersimpan" tidak tampil bila kosong. Bila ada isi, tampil
  sebagai daftar ringkas di bawah area unggah, bukan kolom setinggi panel
  unggah. Teks kosong tidak memakai segitiga disclosure.

### Hasil

- Kalimat status (sasaran 1) menggantikan panel "Lanjutkan hasil
  rekonsiliasi". Tombol "Unduh Excel" hanya satu; ia menjadi tombol
  utama saat semua item selesai. "Lanjut ke rekap penggunaan komponen"
  tetap ada sebagai tombol sekunder di bar yang sama.
- Tab aktif ditandai garis bawah, bukan blok merah. Angka 0 / 0% di rekap
  tidak berwarna merah.
- Paragraf "Nama dan kode yang sama persis…" dipindah ke tooltip tombol
  "N kemunculan".

### Dialog cari dan kartu kandidat

- Bantuan cari jadi satu baris: Tulis minimal dua frasa. Pakai "tanda
  kutip" untuk satu frasa. Kalimat "Sumber utama diprioritaskan…" dihapus.
- Perbedaan kandidat tampil sebagai label pendek (`Satuan beda: LS /
  Orang-Bulan`, `Uraian beda`); penjelasan panjang jadi tooltip. Catatan
  SMKK jadi label `Tanpa rincian MPTK`.

### Teks dan istilah

- Satu istilah per konsep: **pencocokan** (proses), **pasangan AHSP**
  (hasil dipilih), **kandidat** (saran). "Rekonsiliasi" dan
  "rekomendasi" tidak dipakai di UI.
- Penulisan ulang yang disepakati:
  - Subjudul: "Cocokkan item RAB dengan AHSP SE 47/2026 dan Permen 08/2023."
  - Kotak periksa data: "Data sudah sesuai dengan Excel".
  - Bantuan edit: petunjuk di kolom "Contoh: 1250.5"; dekat Simpan:
    "Item ini akan dicocokkan ulang."
  - Batas baris: "Lanjutkan dengan 1.000 baris pertama".
  - Popover rekap hanya mendefinisikan angka yang tampil, satu kalimat
    per angka.
- Aturan: satu kalimat per keputusan, tanpa em dash, tanpa fakta baru.

## Diserahkan ke pembuat

- Cara membagi state `AiImport` (akses, profil, aktivitas) antara tombol
  header/modal dan alur impor inline (mis. hook bersama atau mengangkat
  state ke `reconciliation.tsx`).
- Teks ringkas untuk pesan lain yang tidak tercantum, dengan aturan di
  atas.
- Gaya tombol header mengikuti `AppearancePicker` dan tema Swiss Red.

## Verifikasi

`npx tsc --noEmit`, `npm run lint`, lalu cek di browser: unggah Excel
(`anti-slop/evidence/ahsp-rab-review/review-source.xlsx`), alur hasil,
dialog cari, modal AI terang/gelap, 1440 px dan 390 px, navigasi
keyboard pada modal.
