# Ruang berkas

Penyimpanan berkas dan tautan per ruang, dilindungi PIN. Terpisah dari generator surat (`/office/letters`).

- Pengguna: `/office/files` (satu halaman, tanpa pindah halaman) → pilih ruang → masukkan PIN → unduh berkas atau buka tautan. Tanpa akun. Akses berlaku 8 jam (cookie `file_room_<id>`).
- Admin (`is_template_admin`), di halaman yang sama `/office/files`: buat ruang + PIN (5–12 digit), unggah berkas (maks. 50 MB), simpan tautan http(s), cabut/ganti PIN, nonaktifkan, hapus ruang.
- Ganti PIN, cabut PIN, atau nonaktifkan ruang langsung mengakhiri semua akses yang terbuka (`access_version`).
- Admin bisa membuka isi ruang tanpa PIN lewat rute publik.

## Penyiapan

1. Jalankan `supabase/migrations/202612150002_file_rooms.sql` di Supabase SQL Editor (tabel `file_rooms`, `file_room_items`, bucket privat `files-private`).
2. Secret `DOCUMENTS_SESSION_SECRET` (>= 32 karakter) dipakai ulang untuk menandatangani akses ruang.

## Cara kerja

- Unggah: server membuat item `pending` + signed upload URL; browser mengunggah langsung ke Storage; `complete` memeriksa objek ada lalu menandai `ready`.
- Unduh: server memeriksa PIN/akses, lalu membuat signed URL 60 detik. Tautan dikembalikan apa adanya dan dibuka di tab baru.
- API: `/api/files/rooms*` (publik, PIN) dan `/api/files/admin/rooms*` (admin). Kode di `lib/files/api.ts`.

## Batas

- Berkas `pending` yang tidak pernah selesai diunggah tidak dibersihkan otomatis.
- Daftar ruang tampil untuk semua pengunjung (nama + keterangan); isi hanya dengan PIN.
