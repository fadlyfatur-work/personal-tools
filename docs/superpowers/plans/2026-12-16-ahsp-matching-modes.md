# Pencocokan AHSP: mode Umum dan RAB Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tambah mode **Umum** (kode, nama, satuan; tanpa harga) di samping mode **RAB** yang ada, pada halaman `/ahsp/rab` yang berganti nama menjadi "Pencocokan AHSP".

**Architecture:** Satu tipe `AhspMatchMode = 'umum' | 'rab'` di `lib/ahspRab.ts`. Fungsi bersama menerima `mode` dengan bawaan `'rab'`, sehingga pemanggil lama tidak berubah: ekstraksi baris, pencocokan (langkah kode baru hanya di Umum), dan ekspor Excel (`lib/ahspRabExcel.ts`). UI menyimpan mode di state halaman dan di simpanan.

**Tech Stack:** Next.js 16, React 19, TypeScript, CSS Modules, `pizzip` (ekspor). Tes: skrip Node `scripts/test-ahsp-modes.mjs` (pola sama dengan `scripts/test-ahsp-rab-status.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-16-ahsp-matching-modes-design.md`

## Global Constraints

- Mode RAB tidak berubah perilaku, tampilan, maupun ekspor; semua parameter `mode` baru berbawaan `'rab'`.
- Alamat tetap `/ahsp/rab`; tidak ada rute, API, atau skema DB baru.
- Teks UI Indonesia, ringkas, istilah pencocokan / pasangan AHSP / kandidat, tanpa em dash; `node scripts/check-ahsp-rab-copy.mjs` harus lulus.
- Pesan penolakan file non-Excel di Umum persis: `Mode Umum hanya menerima Excel .xlsx.`
- Sheet ekspor Umum bernama `Hasil` dengan kolom persis: `Kode sumber`, `Uraian sumber`, `Satuan sumber`, `Kode AHSP`, `Item AHSP`, `Satuan AHSP`, `Regulasi`, `Status`, `Catatan`.
- Tanpa dependensi baru.
- Batas Excel: 5.000 baris per sheet, maks. 3 sheet; sheet di atas batas tidak diproses dan pengguna diminta memisah ke sheet lain.

## Review Focus

- Kode Excel berbeda hanya di spasi atau huruf besar dari kode AHSP: tetap cocok lewat kode.
- Excel Umum dengan kode tetapi tanpa satuan: baris tetap diikutkan, tidak dikecualikan sebagai judul.
- Mode tidak bisa diganti setelah file dibaca; satu-satunya jalan adalah "Ganti file".
- Simpanan lama (tanpa `mode`) terbuka sebagai RAB dengan kolom harga tampil.
- Excel Umum yang kebetulan punya kolom harga: harga tidak dibaca, tidak tampil, tidak diekspor.

---

### Task 1: Ekstraksi dan pencocokan bermode

**Files:**
- Modify: `lib/ahspRab.ts`
- Create: `scripts/test-ahsp-modes.mjs`

**Interfaces:**
- Produces:
  - `export type AhspMatchMode = 'umum' | 'rab'`
  - `extractRabRows(sheet: RabSheet, mapping: RabMapping, mode: AhspMatchMode = 'rab'): RabRow[]`
  - `matchAhspRow(row: RabRow, catalog: RabCandidate[], mode: AhspMatchMode = 'rab'): RabRow`
  - `detectRabMapping` juga mengenali judul kolom uraian `nama pekerjaan`, `item`, `deskripsi`.

- [ ] **Step 1: Tulis tes gagal** `scripts/test-ahsp-modes.mjs` (salin `load`/`plain` dari `scripts/test-ahsp-rab-status.mjs`). Bangun sheet buatan: `cells` berkunci `A1`… dengan `{ text, value, formula: false }`, `merges: []`, `columns: ['A','B','C','D']`, mapping `{ code:'A', name:'B', unit:'C', volume:'', price:'D', total:'', start:2 }`. Katalog:

```js
const cat = [
  { id: 'p', code: '2.2.1.4.2', name: 'Beton mutu rendah fc 10 MPa manual', unit: 'm3', regulation: 'SE 47/2026', regulation_status: '' },
  { id: 'a', code: '2.2.1.4.2', name: 'Beton mutu rendah fc 10 MPa manual', unit: 'm3', regulation: 'SE 182/2025', regulation_status: 'Digantikan oleh SE 47/2026' },
  { id: 'x', code: '9.9.9', name: 'Galian tanah biasa', unit: 'm3', regulation: 'SE 47/2026', regulation_status: '' },
  { id: 'y', code: '9.9.9', name: 'Galian tanah biasa', unit: 'm3', regulation: 'Permen 08/2023', regulation_status: '' },
]
```

Assertions (nama tes sebagai pesan assert):
- `umum ignores price`: baris dengan `D2 = 125000` di Umum punya `price === null`; di RAB `price === 125000`.
- `umum keeps coded row without unit`: baris `A3='2.2.1.4.2'`, `B3='Beton mutu rendah'`, `C3=''` tidak `excluded` di Umum.
- `code match case and space`: `matchAhspRow({...row, code: ' 2.2.1.4.2 ', name: 'Beton mutu rendah fc 10 MPa manual', unit: 'm3', reviewed: true}, cat, 'umum')` → `status 'matched'`, `candidate.id === 'p'` (utama didahulukan).
- `code match lowercase`: kode `'2.2.1.4.2'` ditulis sama tetapi uraian beda kecil (`'Beton mutu rendah 10 MPa'`) dan satuan `'m3'` → `matched` (satuan sama sudah cukup).
- `code match but unrelated`: kode `'2.2.1.4.2'`, nama `'Pagar kawat duri'`, satuan `'bh'` → `status 'review'`, `candidates[0].id === 'p'`, `candidate === null`.
- `code in two primary regulations`: kode `'9.9.9'` → `status 'review'`, `candidates.length >= 2`.
- `no code falls back`: kode `''` → hasil sama dengan `matchRabRow(row, cat)` (bandingkan `status` dan `candidate?.id`).
- `rab ignores code`: `matchAhspRow(row, cat, 'rab')` sama dengan `matchRabRow(row, cat)` untuk baris berkode.
- `detect item header`: sheet dengan header `A1='No'`, `B1='Nama Pekerjaan'`, `C1='Satuan'` → `detectRabMapping(sheet).name === 'B'`.

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `node scripts/test-ahsp-modes.mjs`
Expected: FAIL, `rab.matchAhspRow is not a function` atau assert `umum ignores price`.

- [ ] **Step 3: Implementasi di `lib/ahspRab.ts`.**
  - `extractRabRows`: di Umum perlakukan `volume`/`price`/`total` sebagai tidak dipetakan (salin mapping dengan ketiganya `''` di awal fungsi); syarat baris diikutkan di Umum adalah uraian ada dan (satuan **atau** kode terisi), menggantikan `hasFacts`/`priced` di bagian pengecualian.
  - `matchAhspRow`: bila `mode === 'rab'` atau kode kosong, kembalikan `matchRabRow`. Selain itu ambil entri katalog dengan `code.trim().toLowerCase()` sama; tidak ada: `matchRabRow`. Pilih entri utama (`rabPrimary`); lebih dari satu entri utama, atau nol utama dan lebih dari satu tambahan: `status 'review'`, `candidates` = entri berkode itu (maks 8), `candidate null`. Satu entri terpilih: mirip bila `rabSuggestions(row.name, [entry], 'like').length > 0` atau `rabUnit(row.unit) === rabUnit(entry.unit)`; mirip dan `row.reviewed` → `matched`; selain itu `review` dengan entri itu sebagai `candidates[0]`. Hormati `excluded`/`manual`/`noMatch` seperti `matchRabRow`.
  - `detectRabMapping`: tambah `nama pekerjaan|^item$|deskripsi` ke regex uraian (skor dan penetapan `mapping.name`).
- [ ] **Step 4: Jalankan, pastikan lulus**

Run: `node scripts/test-ahsp-modes.mjs && node scripts/test-ahsp-rab-status.mjs`
Expected: kedua skrip mencetak `PASS`.

- [ ] **Step 5: Commit**

```bash
git add lib/ahspRab.ts scripts/test-ahsp-modes.mjs
git commit -m "feat(ahsp): Umum matching mode with code-first matching"
```

### Task 2: Ekspor Excel mode Umum

**Files:**
- Modify: `lib/ahspRabExcel.ts`
- Test: `scripts/test-ahsp-modes.mjs`

**Interfaces:**
- Consumes: `AhspMatchMode` (Task 1).
- Produces: `RabExportContext` mendapat `mode?: AhspMatchMode` (bawaan `'rab'`).

- [ ] **Step 1: Tulis tes gagal** di `scripts/test-ahsp-modes.mjs`: muat `lib/ahspRabExcel.ts` dengan `pizzip`, ekspor dua baris (satu cocok, satu belum) dengan `mode: 'umum'` dan sekali tanpa mode. Baca `xl/workbook.xml` untuk nama sheet dan `xl/sharedStrings.xml` (atau inline string, ikuti format yang dipakai `ahspRabExcel.ts`) untuk teks.
  - `umum sheets`: nama sheet berisi `Hasil`, tidak berisi `Final RAB`.
  - `umum no money`: teks workbook Umum tidak memuat `Harga Satuan (Rupiah)`, `Total Harga (Rupiah)`, maupun `Total harga`.
  - `umum hasil header`: baris pertama sheet `Hasil` = sembilan kolom di Global Constraints, berurutan.
  - `rab unchanged`: ekspor tanpa mode masih memuat sheet `Final RAB` dan header `Harga Satuan (Rupiah)`.
- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `node scripts/test-ahsp-modes.mjs`
Expected: FAIL pada `umum sheets`.

- [ ] **Step 3: Implementasi di `exportRabWorkbook`.** Bila `context.mode === 'umum'`: `header` tanpa kolom Volume/Harga/Total (sesuaikan `money`, `widths`, `filter`, `styles` yang merujuk indeks kolom); ringkasan tanpa baris total harga; ganti `finalSheet` dengan sheet `Hasil` berisi baris aktif berurutan sumber: kode, uraian, satuan sumber, `candidate.code`, `candidate.name`, `candidate.unit`, `candidate.regulation`, status (pakai fungsi status yang sama dengan sheet rincian), catatan (gabungan sama dengan kolom catatan rincian).
- [ ] **Step 4: Jalankan, pastikan lulus**

Run: `node scripts/test-ahsp-modes.mjs && node scripts/test-ahsp-rab-status.mjs`
Expected: `PASS` keduanya.

- [ ] **Step 5: Commit**

```bash
git add lib/ahspRabExcel.ts scripts/test-ahsp-modes.mjs
git commit -m "feat(ahsp): Umum mode Excel export without prices"
```

### Task 3: UI mode, simpanan, dan label katalog

**Files:**
- Modify: `app/ahsp/rab/reconciliation.tsx`, `app/ahsp/rab/sheet-mapping.tsx`, `app/ahsp/rab/reconciliation.module.css`, `app/ahsp/rab/page.tsx`, `app/ahsp/catalog.tsx`, `lib/ahspRabStorage.ts`, `app/ahsp/rab/saved-sessions.tsx`

**Interfaces:**
- Consumes: `AhspMatchMode`, `extractRabRows(..., mode)`, `matchAhspRow(..., mode)` (Task 1); `exportRabWorkbook(rows, { ..., mode })` (Task 2).
- Produces: `RabSavedSession.mode?: AhspMatchMode`; prop `SheetMapping` baru `mode: AhspMatchMode`.

- [ ] **Step 1: State dan tombol.** `const [mode, setMode] = useState<AhspMatchMode>('umum')`. Di panel unggah, sebelum input file: grup `role="group" aria-label="Jenis daftar"` berisi tombol `Umum` dan `RAB` (`aria-pressed`), nonaktif bila `phase !== 'empty'` atau `aiSource`. Satu baris bantuan di bawahnya menurut mode: Umum `Kode, uraian, dan satuan. Harga tidak dibaca.`; RAB `Termasuk volume, harga, dan Final RAB.` Gaya tombol sama dengan `.tabs` (garis bawah untuk yang aktif).
- [ ] **Step 2: Alur bermode.**
  - `upload`: di Umum, file selain `.xlsx` → `setError('Mode Umum hanya menerima Excel .xlsx.')` dan berhenti.
  - Semua `extractRabRows(sheet, sheet.mapping)` → tambahkan `mode`; `matchRabRow` di `process()` dan `saveEdit()` → `matchAhspRow(…, catalog, mode)`; memo key di `process()` ikut `row.code`.
  - `includeRabRows` tetap (memakai `matchRabRow`); Ruling bila perlu dicatat.
  - Umum: sembunyikan kolom tabel "Volume dan harga sumber", `summaryPrice`, `rabAmountWarning`, field volume/harga/total di dialog periksa, dan angka di dialog kemunculan. `<AiImport>` hanya dirender di RAB.
  - `download`: kirim `mode` ke konteks ekspor.
- [ ] **Step 3: `SheetMapping`.** Prop `mode`; di Umum `order` hanya `['code', 'name', 'unit']`, dan pratinjau memanggil `extractRabRows(sheet, mapping, mode)`.
- [ ] **Step 4: Simpanan.** `RabSavedSession` tambah `mode?: AhspMatchMode`; `saved-sessions.tsx` menyimpan `mode` dari `current`; `restoreSession` memakai `session.mode ?? 'rab'`. `reset()` tidak mengubah mode.
- [ ] **Step 5: Nama.** `<h1>` dan metadata `title` jadi `Pencocokan AHSP`; subjudul `Cocokkan daftar pekerjaan Excel dengan AHSP SE 47/2026 dan Permen 08/2023.`; tombol katalog `Pencocokan RAB` jadi `Pencocokan AHSP`. Perbarui heading di `scripts/check-ahsp-rab-ui.cjs` dan `scripts/audit-ahsp-rab-ai-ui.cjs` (`Pencocokan Master AHSP` → `Pencocokan AHSP`).
- [ ] **Step 6: Verifikasi.**

Run: `npx tsc --noEmit` (abaikan galat di `.next/`), `npx eslint app/ahsp lib/ahspRab.ts lib/ahspRabExcel.ts lib/ahspRabStorage.ts`, `node scripts/check-ahsp-rab-copy.mjs`, `node scripts/test-ahsp-modes.mjs`, `node scripts/test-ahsp-rab-status.mjs`.
Expected: tanpa galat; tiga skrip `PASS`.
Browser (`/ahsp/rab`, dev server yang sudah jalan): Umum dengan `anti-slop/evidence/ahsp-rab-review/review-source.xlsx` tidak menampilkan harga dan unduhan berisi sheet `Hasil`; RAB dengan file sama tampil seperti sebelumnya; unggah PDF di Umum menampilkan pesan penolakan; tombol mode nonaktif setelah file dibaca.

- [ ] **Step 7: Commit**

```bash
git add app/ahsp/rab/reconciliation.tsx app/ahsp/rab/sheet-mapping.tsx app/ahsp/rab/reconciliation.module.css app/ahsp/rab/page.tsx app/ahsp/catalog.tsx lib/ahspRabStorage.ts app/ahsp/rab/saved-sessions.tsx scripts/check-ahsp-rab-ui.cjs scripts/audit-ahsp-rab-ai-ui.cjs
git commit -m "feat(ahsp): Umum and RAB mode switch on the matching page"
```

### Task 4: Batas 5.000 baris per sheet

**Files:**
- Modify: `lib/ahspRab.ts`, `lib/ahspRabExcel.ts`, `app/ahsp/rab/reconciliation.tsx`, `scripts/check-ahsp-rab-ui.cjs`
- Test: `scripts/test-ahsp-modes.mjs`

**Interfaces:**
- Produces: `RAB_MAX_ROWS = 5000`; `rabRowLimitError(sheet: Pick<RabSheet, 'name' | 'lastRow'>): string` (kosong bila dalam batas).

- [ ] **Step 1: Tulis tes gagal** di `scripts/test-ahsp-modes.mjs`:
  - `row limit 5000`: `rab.RAB_MAX_ROWS === 5000`.
  - `row limit message`: `rabRowLimitError({ name: 'Data', lastRow: 6200 }) === 'Sheet Data berisi 6.200 baris. Maks. 5.000 baris per sheet; pisahkan ke sheet lain lalu unggah ulang.'`; `rabRowLimitError({ name: 'Data', lastRow: 5000 }) === ''`.
  - `reads 5000 rows`: `extractRabRows` pada sheet buatan 4.999 baris data (header baris 1) di Umum menghasilkan 4.999 baris tidak dikecualikan.
- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `node scripts/test-ahsp-modes.mjs`
Expected: FAIL pada `row limit 5000`.

- [ ] **Step 3: Implementasi.** `RAB_MAX_ROWS = 5000` dan `rabRowLimitError` di `lib/ahspRab.ts` (angka diformat `id-ID`). `lib/ahspRabExcel.ts:69`: batas sel `500000`, pesan `Area data terlalu lebar. Batasi sheet hingga 256 kolom dan 500.000 sel terisi pada 5.000 baris pertama.` UI: checkbox sheet yang `rabRowLimitError` tidak kosong dinonaktifkan dan pesannya tampil di bawah label; hapus blok `limited` beserta state `limitedAccepted` dan cek di `process()` (biarkan field `limitedAccepted` di simpanan bernilai `false` agar simpanan lama tetap terbaca). Pilihan sheet awal melewati sheet yang melebihi batas. Selaraskan `scripts/check-ahsp-rab-ui.cjs` yang mengecek pesan `Konfirmasikan batas 1.000 baris…`.
- [ ] **Step 4: Jalankan, pastikan lulus**

Run: `node scripts/test-ahsp-modes.mjs && node scripts/test-ahsp-rab-status.mjs && node scripts/check-ahsp-rab-copy.mjs`
Expected: `PASS` ketiganya. Browser: workbook dengan satu sheet > 5.000 baris (buat dengan skrip ke `.next/`) menampilkan pesan dan checkbox nonaktif; pencocokan 5.000 baris selesai tanpa membekukan tab (progres tetap bergerak).

- [ ] **Step 5: Commit**

```bash
git add lib/ahspRab.ts lib/ahspRabExcel.ts app/ahsp/rab/reconciliation.tsx scripts/check-ahsp-rab-ui.cjs scripts/test-ahsp-modes.mjs
git commit -m "feat(ahsp): 5,000-row limit per sheet with split guidance"
```
