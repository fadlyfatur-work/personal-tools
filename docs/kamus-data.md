# Kamus Data & Fitur (/kamus-data-fitur)

Halaman `/kamus-data-fitur` (dulu `/kamus-data`, kini dialihkan lewat `redirects` di `next.config.ts`) dikunci PIN. Setelah PIN benar, sesi berlaku 8 jam (cookie HttpOnly `kamus_data_session`) dan daftar kamus muncul.

## File kamus

File HTML beserta asetnya disimpan di bucket privat Supabase `kamus-data-private`, **bukan di git** (repo ini publik; `kamus-data-files/` ada di `.gitignore`). Salinan lokal tetap di `kamus-data-files/<folder>/`; setelah mengubahnya, unggah ulang dengan `node --env-file=.env.local scripts/upload-kamus-data.mjs` (bucket dibuat oleh migrasi `202612150002_security_hardening.sql`). File disajikan lewat `/kamus-data-fitur/files/<folder>/<file>` yang memeriksa sesi dulu. Saat menyajikan file `.html`, route ini menyisipkan tombol "Menu aplikasi" (pojok kanan bawah, kembali ke `/menu`) sebelum `</body>`, jadi file sumber tidak perlu diedit.

- `sipasti/index.html` + folder `erd/` (salinan utuh folder `kamus-data-html`)
- `sipasti-pemda/kamus-data-gabungan.html` (satu berkas mandiri, gambar ERD sudah tertanam)
- `peta-fitur/peta-fitur-sipasti-3-1.html` (peta fitur SIPASTI 3.1, satu berkas mandiri; hanya font dari Google Fonts)

Path file HTML diatur lewat `file` di `lib/kamusData.ts`. Untuk menambah kamus baru, buat folder baru di `kamus-data-files`, jalankan script unggah, lalu tambahkan entri di `lib/kamusData.ts`.

## Konfigurasi PIN

Jalankan `node scripts/generate-kamus-data-secrets.mjs`, masukkan PIN, lalu salin dua nilai yang dicetak ke `.env.local` dan ke environment variable deploy (mis. Vercel):

- `KAMUS_DATA_PIN_HASH` (format `scrypt:<salt>:<hash>`, PIN tidak disimpan sebagai teks)
- `KAMUS_DATA_SESSION_SECRET` (minimal 32 karakter)

Mulai ulang server setelah mengubahnya. Mengganti `KAMUS_DATA_SESSION_SECRET` membuat semua sesi lama tidak berlaku. Percobaan PIN dibatasi 5 kali per 15 menit per alamat (disimpan di DB lewat `tools_take_rate_limit`, berlaku lintas instance).
