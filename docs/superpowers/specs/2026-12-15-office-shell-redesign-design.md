# Office Tools: satu aplikasi kerja harian (desain)

Tanggal: 15 Desember 2026. Status: menunggu persetujuan.

## Maksud

Office Tools dipakai setiap hari. Saat ini rasanya seperti kumpulan halaman terpisah:
- setiap pindah menu memuat ulang kerangka dan data;
- tampilannya boros tempat;
- mode gelapnya biru menumpuk (panel di dalam panel);
- alur isiannya tidak berurutan. Contohnya di Monitoring: pesan "Belum ada monitor" muncul sebelum jelas harus mulai dari mana, karena layanan dan environment dibuat di bagian lain.

Tujuannya satu aplikasi yang mulus:
- berpindah menu tanpa memuat ulang kerangka;
- detail dan form dibuka di panel samping atau modal;
- tampilan rapat tapi nyaman, dan muat di satu layar tanpa banyak gulir;
- setiap alur punya urutan yang jelas;
- semua alamat berawalan `/office/`.

Tiga layar yang paling sering dipakai dan menjadi patokan: **Ruang berkas, Papan tugas, Monitoring**.

## Sasaran

1. **Kerangka tetap dipasang.** Satu kerangka bersama (menu kiri, baris alat, tema) untuk semua `/office/*`. Pindah menu hanya mengganti isi tengah, tanpa reload halaman.
2. **Tanpa layar muat berulang.** Data menu yang pernah dibuka langsung tampil dari cache, lalu diperbarui diam-diam. Muat pertama memakai kerangka abu (skeleton) di tempat isi, bukan layar kosong atau teks "Memuat…" saja.
3. **Detail di panel samping, aksi singkat di modal.**
   - Panel samping (kanan) untuk melihat dan menyunting item dari daftar: detail tugas, isi dokumen di ruang, detail monitor.
   - Modal untuk aksi singkat sekali isi: tambah dokumen, masukkan PIN, konfirmasi.
   - Halaman di bawahnya tetap terlihat.
4. **Wizard untuk pembuatan yang punya urutan wajib.**
   - Pembuatan monitor: 1. Layanan (pilih/buat baru), 2. Environment (pilih/buat baru), 3. Alamat + pengaturan lanjutan dengan nilai bawaan.
   - Langkah berikutnya terkunci sampai langkah sekarang valid. Ada tombol Kembali.
   - Pola yang sama dipakai untuk membuat ruang berkas: 1. Nama + keterangan, 2. PIN, 3. Isi pertama (boleh dilewati).
5. **Tidak ada jalan buntu.**
   - Kontrol yang belum bisa dipakai tidak ditampilkan, alih-alih tampil lalu menolak dengan pesan.
   - Empty state menyebut satu langkah berikutnya beserta tombolnya.
   - Filter dan bagian "Kelola …" baru muncul setelah ada data.
6. **Tema Navy tenang** (dipilih pengguna lewat mockup), terang dan gelap, satu sistem untuk semua menu.
7. **URL seragam `/office/*`.** Alamat lama dialihkan permanen.

## Bukan sasaran

- Tidak mengubah API (`/api/...`), skema database, atau aturan akses. Satu pengecualian ada di bagian Batasan.
- Tidak mengubah fitur generator surat dan ruang berkas yang baru dibuat, selain tampilan, alamat, dan wizard ruang.
- Tidak menyentuh portfolio, FinTrack, AHSP, POS, dan tools lain di luar Office.
- Tidak membuat satu rute tunggal "benar-benar SPA" (pendekatan B ditolak).

## Anti-sasaran (gagal walau berfungsi)

- Menu kiri atau tema berkedip/dimuat ulang saat pindah menu.
- Pengguna harus menggulir untuk menemukan tombol utama di layar patokan pada laptop 1366×768.
- Muncul pesan error/validasi untuk langkah yang belum boleh dilakukan.
- Panel di dalam panel (kotak bergaris di dalam kotak bergaris) sebagai struktur halaman.
- Tamu (tanpa akun) melihat menu yang tidak bisa mereka pakai.

## Batasan

- Next.js 16.3 App Router (baca `node_modules/next/dist/docs/` sebelum menulis kode), React 19, CSS Modules. Proyek ini tidak memakai Tailwind/shadcn dan tidak boleh ditambahkan.
- `@tanstack/react-query` sudah terpasang.
- Saat ini tiap halaman Office membuat `QueryClient` sendiri (`board.tsx`, `radar.tsx`, `notes.tsx`, `library.tsx`), sehingga cache hilang tiap pindah menu. Ini harus dipindah ke satu provider di layout.
- Akses tamu: Generator surat dan Ruang berkas tetap bisa dipakai **tanpa akun** (cukup PIN) walau berada di `/office/*`. Tamu hanya melihat dua menu itu plus tombol "Masuk". Menu lain hanya untuk pengguna yang login.
- Halaman login/registrasi/reset (`/tools/login` dan seterusnya) **tetap** di `/tools/*`. Itu halaman akun, bukan bagian aplikasi kerja harian (keputusan saya).
- UI berbahasa Indonesia. Aksesibilitas: fokus keyboard terlihat, Esc menutup panel/modal, fokus kembali ke pemicu, target sentuh ≥ 40px di mobile, dan `prefers-reduced-motion` dihormati.
- **Pengecualian API:**
  - `GET /api/files/rooms` sudah mengembalikan `{admin, rooms}`.
  - Ditambah satu rute baru, `PATCH /api/files/admin/rooms/:id/items/:itemId` dengan body `{name}`. Rute ini khusus admin (`isTemplateAdmin`), sama seperti hapus, dan dipakai untuk "Ganti nama" di panel Ruang berkas (keputusan saya).
  - Tidak ada perubahan API lain.

## Pendekatan yang dipertimbangkan

- **A. Satu kerangka bersama di `app/office/layout.tsx`** *(dipilih)*. Kerangka dipasang sekali, dan App Router tidak membongkarnya saat pindah rute di dalam `/office`. Satu `QueryClient` untuk semua menu. Prefetch tautan menu. Panel/modal lewat state. Setiap menu tetap punya URL, sehingga bookmark dan tombol Back tetap jalan. Kelemahannya, menu yang belum pernah dibuka tetap butuh satu kali muat data (ditampilkan sebagai skeleton).
- **B. Satu rute `/office/[[...slug]]` yang menampilkan semua menu lewat state.** Pindah menu nol jeda, tapi melawan cara kerja Next.js: bundel awal berat, serta kehilangan prefetch dan pemisahan kode. Ditolak.
- **C. Ganti tampilan saja, struktur per halaman tetap.** Kerangka tetap dimuat ulang tiap pindah menu, sehingga keluhan utama tidak terselesaikan. Ditolak.

## Keputusan pengguna

- Warna: **Navy tenang**, saturasi lebih rendah dan kontras antar-lapisan lebih tinggi dari sekarang. Nilai mockup (gelap): canvas `#0c111a`, surface `#121a26`, inset `#18222f`, line `#233042`, ink `#e6ecf3`, muted `#93a3b8`, accent `#7fb0ff`, selected `#1a2a42`. Mode terang diturunkan dari keluarga hue yang sama.
- Kerapatan: seperti mockup Papan tugas, dan **disetujui sebagai patokan**:
  - satu baris alat (judul kecil, chip orang dengan jumlah tugas, cari, filter, tombol utama);
  - kartu berisi judul, avatar, tenggat (merah bila terlambat), dan garis progres checklist;
  - "+ Tambah" cepat di bawah tiap kolom;
  - panel kanan ±280–320px bertab (Detail, Aktivitas, Tindak lanjut, Lampiran, **Riwayat**) dengan isian langsung sunting dan **simpan otomatis** ("Tersimpan otomatis · 2 detik lalu"). Riwayat tetap ada; mockup hanya tidak menampilkannya.
- Ruang berkas (mockup): menu kiri tipis; satu baris alat (judul / nama ruang, cari, + Tambah); baris daftar ±32px dengan nama, jenis/ukuran, dan tanggal; panel kanan berisi Unduh, Ganti nama, dan Hapus.
- Monitoring: **wizard 3 langkah** (bukan satu modal). Saat kosong, hanya ada satu ajakan "Tambah monitor pertama".
- Tamu hanya melihat **Generator surat dan Ruang berkas**.
- Peta URL:

| Baru | Lama |
|---|---|
| `/office` → alihkan ke `/office/tasks` | `/office` |
| `/office/tasks`, `/office/followups`, `/office/meetings`, `/office/knowledge` | sama |
| `/office/files` | `/files` |
| `/office/letters` | `/documents`, `/document`, `/documents/[code]` (`?surat=<code>` dipertahankan) |
| `/office/monitoring` | `/monitoring` |
| `/office/deployments` | `/deployments` |
| `/office/settings/users` | `/tools/users` |
| `/office/settings/workspaces` | `/tools/workspaces` |

Pengalihan lama ke baru bersifat permanen (308), lewat `redirects` di `next.config` atau rute pengalih. Tautan di dalam kode, termasuk tautan template di artikel Pengetahuan (`app/office/knowledge/library.tsx`), langsung diganti ke alamat baru.

## Keputusan saya (bisa dikoreksi)

- **Kerangka:**
  - Menu kiri 200–220px, berisi grup "Office" (Papan tugas, Tindak lanjut, Rapat, Pengetahuan), "Dokumen & layanan" (Generator surat, Ruang berkas, Monitoring, Change Tracker), dan "Pengelolaan".
  - Hak akses mengikuti aturan yang berlaku sekarang:
    - **Ruang kerja:** semua pengguna yang login. Membuat ruang kerja dan mengelola anggota tetap seperti saat ini (`canManageWorkspace`).
    - **Pengguna:** hanya admin suite (`isSuiteAdmin`).
    - **Fitur admin Generator surat dan Ruang berkas** (Pengaturan, buat/ubah ruang, tambah/hapus/ganti nama dokumen): `isTemplateAdmin`, sama dengan yang diperiksa API.
  - Penanda menu aktif memakai latar `selected` plus tebal huruf, bukan garis di sisi.
  - Menu bisa diciutkan ke ikon, dan label tetap jadi nama aksesibel.
  - Mobile (<960px): menu menjadi sheet dengan tombol pemicu, ditambah navigasi bawah yang sudah ada.
- **Baris alat menggantikan header halaman.** Judul besar dan deskripsi (`.heading` di `suite-frame.module.css`) serta bar atas 76px dihapus. Pemilih ruang kerja, tema, dan akun pindah ke bagian bawah menu kiri.
- **Ukuran:** kontrol 32–36px di desktop dan ≥40px di layar sentuh. Padding isi 12–16px. Teks dasar 13–14px.
- **Satu modul gaya bersama** `app/office/ui/` berisi token Navy tenang dan komponen: Toolbar, ListRow, SidePanel, Modal, Wizard, Spinner, Skeleton, EmptyState, SearchBox, Tabs.
- **Pembersihan gaya lama** (keputusan saya):
  - File gaya Office (`office.module.css`, `board.module.css`, `radar.module.css`, `meetings.module.css`, `knowledge.module.css`, `files.module.css`, `documents.module.css`, `monitoring.module.css`) dilebur ke modul bersama, lalu dihapus.
  - Token warna pindah ke satu sumber (Navy tenang) di `app/office/ui/`. `suite-theme.module.css` diubah menjadi turunan token itu, bukan dihapus. Dengan begitu halaman di luar Office yang masih memakainya (halaman akun `/tools/login`, `register`, `reset-password`, `invitation`, serta `app/report/report-client.tsx` lewat `SuiteSurface`/`ThemePicker`) ikut berwarna Navy tenang tanpa perombakan tata letak.
  - `suite-frame.module.css`/`SuiteFrame`/`ToolsShell` dihapus hanya jika tidak ada lagi pemakai. Jika halaman akun masih memakainya, kerangka itu dibiarkan.
  - Preferensi tema (`tools:theme` di localStorage) tetap satu dan dipakai bersama.
- **Panel samping:**
  - Isinya ditentukan state.
  - Item yang terbuka dicatat di query string (`?task=<id>`, `?item=<id>`, `?monitor=<id>`) lewat `history.replaceState`, tanpa navigasi Next, supaya bisa dibagikan dan dibuka ulang.
  - Tombol Back browser tidak menutup panel. Panel ditutup dengan Esc atau ×.
- **Simpan otomatis** di panel detail tugas (keputusan saya):
  - Kolom teks (judul, deskripsi, catatan) dan isian sederhana (penanggung jawab, tenggat, prioritas, kategori, checklist) disimpan saat kolom ditinggalkan (blur) atau panel ditutup, bukan per ketikan. Perubahan yang terkumpul dikirim sebagai **satu** `office_mutate`, supaya Riwayat tidak dipenuhi revisi kecil.
  - Penyimpanan diantrekan berurutan, dan setiap kiriman memakai `revision` terbaru dari kiriman sebelumnya.
  - Status tetap aksi eksplisit seperti sekarang: lewat pilihan status/geser kartu (`office_move`), termasuk konfirmasi checklist belum selesai (`confirm_incomplete`) dan aksi buka kembali.
  - Penanda "Menyimpan…/Tersimpan" tampil di panel. Konflik revisi menampilkan "Muat versi terbaru" di panel tanpa membuang isian yang belum tersimpan.
- **Monitoring setelah ada data:**
  - daftar dikelompokkan per layanan;
  - setiap baris berisi status (titik berwarna untuk status nyata), nama, environment, waktu respons terakhir, dan strip 30 cek terakhir;
  - klik baris membuka panel kanan berisi riwayat, insiden, dan tombol Sunting/Jeda;
  - filter layanan/environment ada di baris alat.
- **Change Tracker, Tindak lanjut, Rapat, Pengetahuan, Generator surat, Pengguna, Ruang kerja** mengikuti pola yang sama: baris alat, daftar rapat, dan panel kanan/modal. Halaman-halaman ini bukan layar patokan, jadi cukup diseragamkan tanpa riset terpisah.
- `?view=list` (`OfficeWorkspace` lama) dihapus setelah semua fungsinya tersedia di panel/modal pada halaman baru.

## Diserahkan ke pembangun

- Struktur folder komponen, nama kelas, dan cara memecah file.
- Nilai token mode terang. Syaratnya: kontras teks ≥4.5:1, dan keluarga hue mengikuti Navy tenang.
- Animasi (singkat, ease-out, satu momen: panel/modal masuk) dan detail skeleton.
- Urutan pengerjaan, dengan syarat tiga layar patokan selesai lebih dulu.
- Pembaruan skrip tes ad-hoc yang merujuk ke rute atau file lama (`scripts/test-suite-frame.mjs`, `scripts/test-documents-ui.mjs`, `scripts/test-documents-access.mjs`, dan lainnya).

## Verifikasi

- `npx tsc --noEmit`, `npm run lint`, dan `npm run build`. Build tidak dijalankan saat dev server pengguna aktif.
- Pemeriksaan visual tiga layar patokan di 1366×768 dan 390px, terang dan gelap.
- Uji keyboard: Tab, Esc, dan fokus kembali ke pemicu.
- Semua alamat lama dialihkan ke alamat baru.
- Tamu tanpa login di `/office/letters` dan `/office/files` hanya melihat dua menu.
