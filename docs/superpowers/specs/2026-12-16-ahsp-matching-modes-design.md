# Pencocokan AHSP: mode Umum dan RAB

Tanggal: 2026-12-16 · Ukuran: perubahan kecil-menengah, satu halaman

## Maksud

Halaman pencocokan sekarang berasumsi dokumen RAB. Pengguna juga punya
daftar pekerjaan Excel non-RAB yang memuat kode AHSP resmi, nama, dan
satuan, tanpa harga. Mereka ingin mencocokkan daftar itu langsung, tanpa
menyusunnya jadi RAB. Pencocokan RAB tetap ada sebagai sub-fitur.

## Sasaran

1. Halaman `/ahsp/rab` bernama "Pencocokan AHSP" dengan dua tombol mode
   di atas area unggah: **Umum** (bawaan) dan **RAB**.
2. **Umum** mencocokkan kode, nama, dan satuan; tidak membaca, menampilkan,
   atau mengekspor volume, harga, dan total.
3. **RAB** berperilaku persis seperti sekarang.

## Bukan sasaran

- Tidak mengubah perilaku, tampilan, atau ekspor mode RAB.
- Tidak membuat halaman atau rute baru; alamat tetap `/ahsp/rab`.
- Tidak mengubah API katalog, skema database, atau dialog cari.

## Pendekatan

- **1. Satu halaman dengan state mode (dipilih).** Peninjauan, dialog
  cari, simpanan, dan rekap dipakai bersama; tampilan, ekspor, dan aturan
  pencocokan bercabang menurut mode.
- 2. Dua halaman dengan komponen bersama. Ditolak: perlu memecah
  `reconciliation.tsx` lebih dulu, risiko regresi RAB lebih tinggi, dan dua
  halaman cenderung berbeda dari waktu ke waktu.

## Rancangan

### Pilihan mode

- Dua tombol "Umum" dan "RAB" (`aria-pressed`) di panel unggah, sebelum
  file dipilih. Bawaan: Umum.
- Mode terkunci setelah file dibaca; mengganti mode berarti "Ganti file".
- Mode disimpan bersama perhitungan tersimpan. Simpanan lama tanpa mode
  dibuka sebagai RAB.
- Judul halaman: "Pencocokan AHSP". Tombol di katalog
  (`app/ahsp/catalog.tsx`) ikut berganti label "Pencocokan AHSP".

### Mode Umum: kolom dan tampilan

- Pemetaan kolom hanya Kode, Uraian, Satuan. Kolom volume/harga/total tidak
  dipetakan dan tidak dibaca.
- Tabel hasil tanpa kolom "Volume dan harga sumber". Rekap tanpa
  "Total harga (Rp)". Peringatan angka (`rabAmountWarning`) tidak tampil.
- Deteksi otomatis kolom uraian juga mengenali judul "nama pekerjaan",
  "item", dan "deskripsi" (berlaku untuk kedua mode).
- Impor PDF/gambar lewat AI hanya di mode RAB. Pada mode Umum, unggahan
  selain .xlsx ditolak dengan pesan "Mode Umum hanya menerima Excel .xlsx."
- Rekap komponen tersedia di kedua mode.

### Mode Umum: aturan pencocokan

Urutan untuk setiap baris yang diikutkan:

1. **Kode sama persis** (setelah trim, tidak peka huruf besar/kecil)
   dengan kode AHSP di katalog:
   - Bila ada beberapa entri berkode sama, dahulukan regulasi utama
     (`rabPrimary`); bila masih lebih dari satu, ambil semuanya sebagai
     kandidat dan status "Perlu ditinjau".
   - Bila satu entri terpilih dan uraian **atau** satuannya mirip
     (nama: `rabSuggestions` mode like menemukan entri itu; satuan:
     `rabUnit` sama), status **cocok otomatis**; perbedaan tetap tampil
     sebagai label (`rabDifferenceTags`).
   - Bila uraian dan satuan sama sekali tidak mirip, entri itu menjadi
     kandidat pertama dengan status "Perlu ditinjau".
2. **Kode kosong atau tidak ditemukan:** pencocokan nama dan satuan yang
   sudah ada (`matchRabRow`).

Mode RAB tetap memakai `matchRabRow` tanpa langkah kode.

### Mode Umum: unduhan Excel

- Sheet "Rekapitulasi" tanpa baris total harga.
- Sheet rincian (Regulasi Utama, Regulasi Tambahan, Belum Cocok,
  Dikecualikan) tanpa kolom volume, harga, dan total.
- Tidak ada sheet "Final RAB". Sebagai gantinya sheet **"Hasil"**: daftar
  asli berurutan dengan kolom Kode sumber, Uraian sumber, Satuan sumber,
  Kode AHSP, Item AHSP, Satuan AHSP, Regulasi, Status, Catatan.
- Nama file: `Rekap Pencocokan - <nama file>` (sama dengan RAB).

## Diserahkan ke pembuat

- Bentuk parameter mode di fungsi bersama (mis. argumen `mode` pada
  `extractRabRows`, fungsi baru `matchAhspRow(row, catalog, mode)`, opsi
  `mode` pada konteks ekspor).
- Ambang "mirip" untuk nama memakai mesin saran yang ada; tidak ada
  algoritma kemiripan baru.
- Teks bantuan baru mengikuti aturan perapian sebelumnya: ringkas, istilah
  pencocokan / pasangan AHSP / kandidat, tanpa em dash
  (`scripts/check-ahsp-rab-copy.mjs`).

## Verifikasi

- Tes Node untuk aturan kode (sama persis, beda huruf besar, kode di dua
  regulasi, kode cocok tapi uraian dan satuan tidak mirip, kode kosong)
  dan untuk isi ekspor mode Umum (tanpa kolom harga, ada sheet "Hasil",
  tanpa "Final RAB").
- Tes bahwa ekspor dan pencocokan mode RAB tidak berubah.
- Cek browser: kedua mode dengan Excel contoh, simpan dan buka ulang
  simpanan Umum, simpanan lama terbuka sebagai RAB.

## Tambahan: batas 5.000 baris (permintaan pengguna, 2026-12-16)

- Batas baris Excel naik dari 1.000 menjadi **5.000 baris per sheet**, di
  kedua mode. Maksimal 3 sheet per unggahan tetap.
- Sheet dengan baris terakhir berisi melewati 5.000 tidak dapat dipilih.
  Pesannya: `Sheet <nama> berisi <n> baris. Maks. 5.000 baris per sheet; pisahkan ke sheet lain lalu unggah ulang.`
  Opsi lama "Lanjutkan dengan 1.000 baris pertama" dihapus.
- Batas sel terisi saat membaca workbook naik sebanding: 500.000 sel pada
  5.000 baris pertama, 256 kolom.
- Batas impor PDF/gambar lewat AI (1.000 item) tidak berubah.
