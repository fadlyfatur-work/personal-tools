# Migrasi Supabase

## Cache validasi MPTK

Setelah `202611210002_ahsp_item_archiving.sql`, jalankan `migrations/202612080001_ahsp_mptk_cache.sql` lewat SQL Editor. Hasil akhir menampilkan `komponen_tersimpan` (jumlah baris cache; sekitar 67.700 pada data 8 Desember 2026). Perubahan item tertahan selama migrasi berjalan, pembacaan tetap bisa. Nilai komponen pada `ahsp_items` tidak diubah. Bila migrasi berikutnya mengubah `ahsp_validate_mptk_component`, `ahsp_name_key`, atau `ahsp_unit_key`, akhiri dengan `select public.ahsp_mptk_cache_rebuild();`. Langkah pembatalan ada di bagian awal berkas migrasi.

## Arsip item pekerjaan AHSP

Setelah migrasi `202611210001_ahsp_analysis_approvals.sql`, jalankan `migrations/202611210002_ahsp_item_archiving.sql` lewat SQL Editor. Migrasi ini menambah penanda soft delete, daftar arsip privat, dan fungsi arsip untuk service role. PIN admin tetap memakai konfigurasi approval AHSP yang sudah ada. Jangan hapus baris sumber secara langsung.

## Master SPTJM 19 November 2026

Setelah migrasi katalog/verifikasi AHSP Oktober, jalankan `migrations/202611190001_ahsp_sptjm_catalog.sql` melalui SQL Editor agar SPTJM dapat dicari/dibuka. Migrasi hanya memperluas view katalog. Data master diimpor terpisah, tanpa komponen, dengan status Need re-verified. Lihat [prosedur dan bukti penerapan](../docs/ahsp-master-list.md).

## Laporan ASB

Terapkan migration `202611110001_report.sql`, `202611170001_report_optional_correction.sql`, lalu `202611180001_report_recaps.sql` secara manual untuk `/report` (database berisi rekap lama juga perlu `202611180002_report_derived_package_counts.sql` dan `202612140001_report_integration_received_only.sql`), atau gunakan file lokal `.next/report-activation.sql` dari `node scripts/setup-report.mjs prepare` untuk menyiapkan schema, dua PIN dan sumber PDF awal. PIN awal dibaca dari environment/file lokal yang diabaikan Git; migration yang dikomit tidak memuat nilainya. File aktivasi privat, tidak menimpa PIN/laporan lama. Lihat [panduan laporan](../docs/report.md).

## Office Suite

Migration `202610260001_tools.sql` sampai `202610260004_operations.sql` menyiapkan akun/workspace, template privat, Office, dan operasi TI. Jalankan juga `202610280001_tools_admin.sql` untuk pengelolaan pengguna, pemisahan admin suite/template, status akses aktif, serta perlindungan self-lockout. Terapkan manual dalam urutan filename; tidak perlu reset FinTrack. Migration Documents menutup akses anonim tabel `templates` lama, sehingga harus dikoordinasikan dengan aplikasi protected dan import generator. `node scripts/prepare-office-suite-sql.mjs` menyusun satu file aktivasi untuk ditinjau/dijalankan di SQL Editor. Panduan admin, secret, import, aktivasi worker dan batas verifikasi: [Office Suite](../docs/office-suite.md).

## Reset database FinTrack

Untuk pembacaan AI pada RAB, terapkan hanya `migrations/202610250002_ahsp_ai_profiles.sql`. Migrasi ini menambahkan tabel profil/kuota privat dan tidak memerlukan reset. Panduan: [Pembacaan AI RAB](../docs/ahsp-rab-ai.md).

Pembayaran utang berkategori memerlukan migrasi tambahan `migrations/202610250001_fintrack_debt_payment_expense.sql`, diterapkan setelah migrasi sebelumnya. Jangan mengulang reset untuk mengaktifkan fitur. Panduan rollout ada di [UX dan pembayaran utang](../docs/fintrack-ux-and-debt-payments.md).

Untuk kategori bertingkat, jalankan hanya `migrations/202610070001_fintrack_subcategories.sql` setelah migration sebelumnya dan sebelum memakai versi aplikasi terbaru. Panduan: [kategori FinTrack](../docs/fintrack-categories.md). Tidak perlu reset database.

Untuk fitur Goals pada database yang sudah aktif, jalankan hanya migrasi tambahan `migrations/202610040001_fintrack_goals.sql` setelah migrasi sebelumnya. Panduan fitur ada di [docs/fintrack-goals.md](../docs/fintrack-goals.md). Jangan mengulang reset untuk mengaktifkan Goals.

Untuk "Sesuaikan saldo" dan transaksi rutin di FinTrack, jalankan `migrations/202612130001_fintrack_adjust_recurring.sql` lewat SQL Editor setelah migrasi FinTrack sebelumnya. Migrasi ini hanya menambah kolom, tabel, dan fungsi. Tidak perlu reset. Bagian `UPDATE` di akhir file sengaja dikomentari: aktifkan hanya jika dompet utang lama juga harus masuk hitungan aset bersih.

Migration `202609180001_fintrack_reset.sql` bersifat destruktif untuk modul FinTrack. Semua data FinTrack lama dihapus dan schema dibuat ulang dengan prefix `fintrack_`.

Migration tidak menyentuh tabel modul lain seperti `clipboard` atau `templates`. Jangan mengganti script menjadi `drop schema public cascade` karena itu akan menghapus seluruh fitur dalam project Supabase.

## Tabel baru

```text
fintrack_users
fintrack_plans
fintrack_plan_members
fintrack_accounts
fintrack_categories
fintrack_transactions
fintrack_transaction_entries
fintrack_account_collaborators
fintrack_account_invites
fintrack_account_join_requests
fintrack_account_activity_logs
```

Semua fungsi database juga memakai prefix `fintrack_`.

## Yang dihapus

Migration menghapus tabel FinTrack lama berikut jika tersedia:

```text
users
financial_plans
plan_members
accounts
categories
transactions
transaction_entries
account_collaborators
account_invites
account_join_requests
account_activity_logs
login_attempts
```

`auth.users` tidak dihapus. Akun Google yang sudah pernah dibuat di Supabase Auth akan tetap ada, tetapi profil dan data FinTrack-nya dibuat ulang saat login berikutnya.

## Urutan penerapan

1. Pastikan data FinTrack lama memang boleh dihapus.
2. Export data dummy yang masih ingin disimpan, jika ada.
3. Buka Supabase SQL Editor.
4. Salin seluruh isi `migrations/202609180001_fintrack_reset.sql`.
5. Jalankan script satu kali.
6. Jalankan `202609190001_fintrack_pin_login.sql`, `202609190002_fintrack_cache_categories_reports.sql`, dan `202609200001_fintrack_negative_balance.sql` agar urutan migration lokal dan remote tetap sama.
7. Periksa daftar tabel menggunakan query verifikasi.
8. Aktifkan Google OAuth dan callback URL.
9. Deploy aplikasi setelah migration berhasil.
10. Login Google. Sistem otomatis membuat profil, personal plan, tiga dompet awal, dan kategori awal.

Jangan deploy aplikasi baru sebelum migration dijalankan. Query aplikasi sudah menggunakan tabel `fintrack_*` dan akan gagal bila schema baru belum tersedia.

## Query verifikasi

```sql
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name like 'fintrack_%'
order by table_name;
```

Hasilnya harus berisi sebelas tabel yang tercantum di atas.

Periksa bahwa tabel fitur lain tetap ada:

```sql
select to_regclass('public.clipboard') as clipboard,
       to_regclass('public.templates') as templates;
```

## Konfigurasi Google OAuth

- Supabase Dashboard → Authentication → Providers → Google: isi Client ID dan Client Secret.
- Google Cloud OAuth Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
- Supabase Authentication URL Configuration → Redirect URLs:
  - Lokal: `http://localhost:3000/auth/callback`
  - Deploy: `https://<domain-aplikasi>/auth/callback`

Environment aplikasi:

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
FINTRACK_SESSION_SECRET
NEXT_PUBLIC_SITE_URL
```

`FINTRACK_SESSION_SECRET` dipakai untuk menandatangani cookie login email + PIN dan wajib berisi minimal 32 karakter acak. Buat nilai baru dengan `openssl rand -base64 32`, lalu pasang nilai yang sama di `.env.local` dan Vercel. Jangan memakai prefix `NEXT_PUBLIC_`.

`JWT_SECRET` lama tidak lagi digunakan oleh FinTrack.

`NEXT_PUBLIC_SITE_URL` harus berisi origin aplikasi production tanpa path, misalnya `https://personal-tools-fdly.vercel.app`. Nilai ini dipakai untuk callback OAuth yang konsisten. Untuk lokal, variabel ini boleh tidak diisi agar aplikasi memakai `window.location.origin`.

## Mengaktifkan login email + PIN pada database lama

Jika migration reset sudah pernah dijalankan, jangan drop database lagi. Jalankan migration tambahan berikut melalui Supabase SQL Editor:

```text
migrations/202609190001_fintrack_pin_login.sql
```

Migration ini tidak menghapus data. Migration hanya menambahkan versi PIN, penghitung percobaan gagal, waktu lockout, dan waktu login PIN terakhir pada `fintrack_users`.

Untuk mengaktifkan cache bootstrap, CRUD kategori, dan opsi mengeluarkan dompet dari kekayaan bersih pada database prefixed yang sudah ada, jalankan juga:

```text
migrations/202609190002_fintrack_cache_categories_reports.sql
```

Migration kedua tidak menghapus data. Dompet lama otomatis memiliki `include_in_net_worth = true`, sedangkan kategori lama tetap aktif.

Jalankan juga migration berikut untuk konfirmasi saldo negatif dan arah transfer dompet utang yang benar:

```text
migrations/202609200001_fintrack_negative_balance.sql
```

Setelah migration dan environment variable diterapkan:

1. Login satu kali dengan Google.
2. Buka Pengaturan dan aktifkan atau ganti PIN.
3. Logout.
4. Login berikutnya dapat memakai email dan PIN.

Pengguna baru juga dapat memilih **Daftar dengan email dan PIN**. Alur ini membuat user Supabase melalui server menggunakan service role, menyiapkan profil serta personal plan, lalu membuat sesi FinTrack 30 hari. Tidak ada email OTP atau SMTP pada alur registrasi manual ini. Karena endpoint registrasi bersifat publik, gunakan hanya untuk deployment pribadi/keluarga atau tambahkan pembatasan undangan sebelum membuka aplikasi untuk publik.

Lima percobaan PIN yang gagal akan mengunci login PIN selama 15 menit. Sesi login PIN, registrasi manual, dan callback Google berlaku maksimal 30 hari, atau berakhir lebih cepat ketika pengguna menekan logout. Mengganti PIN menaikkan versi PIN sehingga cookie sesi lama otomatis tidak berlaku. Google tetap menjadi jalur pemulihan bila PIN terlupa.

## Catatan pemulihan

Migration reset tidak menyediakan rollback data karena seluruh data FinTrack lama sengaja dihapus. Pemulihan hanya dapat dilakukan dari backup atau export yang dibuat sebelum migration dijalankan.
