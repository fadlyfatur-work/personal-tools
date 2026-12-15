# 2026-12-15 — Papan Tugas (kanban) dan auth ringan

## Wajib sebelum dipakai
Jalankan `supabase/migrations/202612150001_office_board.sql` di Supabase SQL Editor. Tanpa migration ini, `/office/tasks` menampilkan galat "Office belum disiapkan". Fungsi `tools_context` yang belum ada tidak memutus API lain karena server jatuh balik ke `tools_bootstrap`.

## Perubahan
- `/office/tasks` sekarang papan kanban (`app/office/tasks/board.tsx`). Tampilan lama dibuka lewat `/office/tasks?view=list` (pencarian task lama + laporan DOCX).
- `GET /api/office/board`: context, anggota, dan kartu ringkas dalam satu request. `POST /api/office/board`: pindah status/PIC/urutan lewat RPC `office_move`. Perubahan digabung di server, jadi drag tidak memicu konflik revisi.
- `getToolsContext` memakai `getClaims()` dan RPC baca-saja `tools_context`; `tools_bootstrap` (menulis) hanya untuk `/api/tools/bootstrap`.
- Detail task dimuat tanpa riwayat (`?history=skip`); riwayat dimuat saat tab Riwayat dibuka.
- Realtime: server mengirim broadcast `changed` (hanya id) ke topik HMAC per workspace setelah mutasi; papan berlangganan dan menampilkan personil online (presence).
- `/monitoring`: ringkasan status, strip 30 pemeriksaan terakhir, dan sparkline waktu respons.

## Batasan yang diketahui
- Papan memuat maksimal 500 task; task selesai/batal lebih dari 30 hari tidak tampil di papan.
- Channel realtime publik (cookie auth httpOnly, browser tidak punya sesi Supabase). Topik tidak dapat ditebak, payload tanpa isi task, tetapi presence memuat nama anggota yang online. Topik tidak berganti saat anggota dikeluarkan.
- Drag-and-drop memakai HTML5 native; di layar sentuh, gunakan pilihan "Pindahkan" pada kartu.
