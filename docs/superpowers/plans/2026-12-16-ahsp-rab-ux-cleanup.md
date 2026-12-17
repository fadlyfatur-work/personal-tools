# Perapian UX/UI Pencocokan RAB Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kurangi teks dan perbaiki urutan sorotan di `/ahsp/rab`: akses AI jadi tombol header + modal, panel hanya tampil saat relevan, merah hanya untuk tindakan, teks panduan ringkas.

**Architecture:** Dua helper murni baru di `lib/ahspRab.ts` (kalimat status, label perbedaan) diuji lewat `scripts/test-ahsp-rab.mjs`. State akses AI dipindah dari `AiImport` ke hook `useAiAccess` di file baru `ai-access.tsx`, dipakai oleh tombol header, modal, dan alur impor inline. Sisanya perubahan JSX, CSS module, dan teks; logika pencocokan, ekspor, simpanan, dan API tidak berubah.

**Tech Stack:** Next.js 16 (App Router, client components), React 19, TypeScript, CSS Modules, `@phosphor-icons/react`. Tes: skrip Node ad hoc (`node scripts/...`), cek browser manual/Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-ahsp-rab-ux-cleanup-design.md`

## Global Constraints

- Semua teks UI bahasa Indonesia. Tanpa em dash (`—`) di teks UI baru.
- Istilah tetap: **pencocokan** (proses), **pasangan AHSP** (hasil dipilih), **kandidat** (saran). Kata "rekonsiliasi" dan "rekomendasi" tidak muncul di teks UI `app/ahsp/rab/`.
- Satu kalimat per keputusan; tidak menambah fakta baru; batas (10 MB, 3 sheet, 1.000 baris, 10 halaman) tetap ditampilkan, hanya dipindah ke langkah tempat ia berlaku.
- Tidak mengubah logika data, struktur tabel hasil, isi rekap angka, ekspor Excel (`rabDifferences` tetap dipakai ekspor apa adanya), API, atau skema simpanan.
- Tanpa dependensi baru. Ikon dari `@phosphor-icons/react`. Gaya lewat CSS Modules yang ada (`catalog.module.css`, `swiss-red.module.css`, `reconciliation.module.css`, `ai.module.css`, `sheet-mapping.module.css`).
- Merah (`--action`/`--accent` tema Swiss Red) hanya untuk tombol utama yang tersedia dan pesan yang butuh tindakan.

## Review Focus

- PDF diunggah saat akses AI masih terkunci: alur impor menampilkan tombol "Buka akses AI"; setelah dibuka di modal, alur lanjut tanpa unggah ulang.
- Modal AI dibuka saat proses AI berjalan: tombol "Kunci akses" nonaktif; menutup modal tidak membatalkan proses.
- Esc atau tombol Tutup menutup modal AI dan fokus kembali ke tombol "AI" di header.
- Panel simpanan: tersembunyi hanya bila daftar kosong **dan** tidak ada hasil aktif; di fase hasil tombol "Simpan perhitungan" tetap ada walau belum pernah menyimpan.
- Lebar 390 px: tombol AI, pemilih tema, dan toggle mode di header terbungkus tanpa overflow horizontal; bar hasil (nama file, status, tombol) terbungkus rapi.

---

### Task 1: Helper kalimat status dan label perbedaan

**Files:**
- Modify: `lib/ahspRab.ts`
- Test: `scripts/test-ahsp-rab.mjs`

**Interfaces:**
- Produces:
  - `rabStatusLine(recap: ReturnType<typeof rabRecap>): { text: string; done: boolean }`
  - `rabDifferenceTags(row: Pick<RabRow, 'name' | 'unit'>, candidate: RabCandidate): { label: string; detail: string }[]`

- [ ] **Step 1: Tulis tes gagal** di akhir `scripts/test-ahsp-rab.mjs`:

```js
const base = { total: 43, primary: 0, additional: 0, review: 30, missing: 13, checkedMissing: 0, pending: 0, excluded: 23, excludedReview: 10, issues: 0, percent: 0, additionalPercent: 0, amount: 0, missingAmounts: 0 }
assert.deepEqual(rab.rabStatusLine(base), { text: '43 item perlu ditinjau · 10 baris dikecualikan perlu dicek', done: false })
assert.deepEqual(rab.rabStatusLine({ ...base, primary: 40, checkedMissing: 3, excludedReview: 0 }), { text: 'Semua item selesai', done: true })
assert.equal(rab.rabStatusLine({ ...base, pending: 5, excludedReview: 0 }).text, '43 item perlu ditinjau · 5 item belum dicocokkan')
assert.deepEqual(rab.rabStatusLine({ ...base, primary: 40, checkedMissing: 3, excludedReview: 0, pending: 2 }), { text: '2 item belum dicocokkan', done: false })
const tagRow = { name: 'Koordinator Manajemen dan Keselamatan Lalu Lintas', unit: 'LS' }
const tagCandidate = { ...different, name: 'Koordinator Manajemen dan Keselamatan Lalu Lintas (KMKL)', unit: 'Orang-Bulan' }
assert.deepEqual(rab.rabDifferenceTags(tagRow, tagCandidate).map(t => t.label), ['Satuan beda: LS / Orang-Bulan', 'Uraian beda'])
assert.ok(rab.rabDifferenceTags(tagRow, tagCandidate).every(t => t.detail.length > 0))
```

(`different` sudah didefinisikan di skrip sebagai `RabCandidate`; bila namanya lain, pakai kandidat contoh mana pun yang sudah ada dan timpa `name`/`unit`.)

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `node scripts/test-ahsp-rab.mjs`
Expected: FAIL, `rab.rabStatusLine is not a function`

- [ ] **Step 3: Implementasi di `lib/ahspRab.ts`**

`rabStatusLine`: `open = total - primary - additional - checkedMissing - pending` (min 0). Bagian, urut, digabung `' · '`: `${open} item perlu ditinjau` (bila open > 0), `${pending} item belum dicocokkan` (bila > 0), `${excludedReview} baris dikecualikan perlu dicek` (bila > 0). Tanpa bagian: `{ text: 'Semua item selesai', done: true }`. Angka diformat `toLocaleString('id-ID')`.

`rabDifferenceTags`: petakan keluaran `rabDifferences` satu per satu, `detail` = kalimat asli:
- `Satuan belum lengkap.` → `Satuan kosong`
- `Satuan berbeda: A / B.` → `Satuan beda: A / B`
- `Angka spesifikasi…` → `Spesifikasi beda`
- `Metode atau jenis pekerjaan berbeda.` → `Metode beda`
- `Uraian berbeda; …` → `Uraian beda`

- [ ] **Step 4: Jalankan, pastikan lulus**

Run: `node scripts/test-ahsp-rab.mjs`
Expected: selesai tanpa error assert.

- [ ] **Step 5: Commit**

```bash
git add lib/ahspRab.ts scripts/test-ahsp-rab.mjs
git commit -m "feat(ahsp): RAB status line and short difference tags"
```

### Task 2: Akses AI jadi tombol header + modal

**Files:**
- Create: `app/ahsp/rab/ai-access.tsx`
- Modify: `app/ahsp/rab/ai-import.tsx`, `app/ahsp/rab/ai-activity.tsx`, `app/ahsp/rab/reconciliation.tsx`, `app/ahsp/rab/ai.module.css`

**Interfaces:**
- Produces (dari `ai-access.tsx`):
  - `type AiAccess = { access: string; setAccess(v: string): void; unlocked: boolean; configured: boolean | null; profiles: AiProfile[]; ocrProfile: string; setOcrProfile(v: string): void; jsonProfile: string; setJsonProfile(v: string): void; traces: ActivityTrace[]; busy: boolean; setBusy(v: boolean): void; loading: boolean; error: string; unlock(): Promise<void>; lock(): void; reload(): Promise<void>; call: Call }`
  - `export function useAiAccess(onBusy: (value: boolean) => void): AiAccess` (pindahkan state, `reload`, `unlock`, `call`, efek status dari `AiImport`; `Call` ikut dipindah dan diekspor)
  - `export function AiAccessDialog({ ai, open, onClose, disabled }: { ai: AiAccess; open: boolean; onClose(): void; disabled: boolean })`
- Consumes: `AiSettings`, `AiActivity` yang sudah ada.

- [ ] **Step 1: Buat `ai-access.tsx`.** `AiAccessDialog` memakai `<dialog>` + `showModal()` (pola sama dengan dialog di `reconciliation.tsx`, class `base.dialog`), judul `AI`, isi berurutan:
  1. Terkunci: form "Kunci akses pengelola" + tombol "Buka akses AI"; pesan `configured === false` tetap (area pengelola). Terbuka: `Akses aktif · {n} profil` + tombol "Kunci akses" (nonaktif saat `ai.busy`).
  2. Tombol "Pengaturan AI" (ikon `GearSix`) membuka `AiSettings` yang ada.
  3. `<AiActivity traces={ai.traces} />`.
  Tombol "Tutup"; `onCancel`/Tutup memanggil `onClose`; fokus kembali ke pemicu (native `<dialog>` sudah melakukannya bila dibuka dengan `showModal`).
- [ ] **Step 2: Ringkas `ai-activity.tsx`.** `<details>` jadi `<section>` dengan `<h3>Aktivitas</h3>` dan jumlah panggilan; paragraf penjelasan diganti `Tersimpan selama halaman terbuka, maks. 30 panggilan. Kunci API disamarkan.`; teks kosong jadi `Belum ada panggilan.`
- [ ] **Step 3: Ubah `ai-import.tsx`.** Prop baru `ai: AiAccess` dan `onOpenAccess(): void`; hapus state yang dipindah. Komponen mengembalikan `null` bila `!source`. Hapus heading "Pembacaan PDF & gambar", baris pipeline, `<details>` akses, teks batas tanpa sumber, `<AiActivity>`, dan `AiSettings`. Saat `!ai.unlocked` tampilkan satu baris `Akses AI diperlukan untuk membaca PDF dan gambar.` + tombol "Buka akses AI" → `onOpenAccess`. Judul langkah jadi `1 Pilih halaman`, `2 Periksa teks`, `3 Periksa item`; subjudul file `{count} halaman · maks. 10 halaman · 1.000 item`; label `Profil Teks → JSON` jadi `Profil penyusun item`; status `Menunggu model menyusun dan memvalidasi JSON pekerjaan…` jadi `Menyusun daftar item…`; `JSON belum dapat digunakan. Periksa Aktivitas API AI.` jadi `Daftar item gagal disusun. Lihat Aktivitas di menu AI.`; bantuan teks sumber jadi `Penanda HALAMAN menghubungkan item ke halamannya.`; kotak periksa akhir jadi `Data sudah sesuai dengan dokumen`.
- [ ] **Step 4: Sambungkan di `reconciliation.tsx`.** `const ai = useAiAccess(setAiBusy)`; state `aiOpen`. Header: tombol `<button type="button" aria-haspopup="dialog" onClick={() => setAiOpen(true)}>` berisi ikon `Robot` (Phosphor, `aria-hidden`) dan label `AI`, lalu `<AppearancePicker>`, keduanya di dalam `<div className={swiss.headerTools}>` (kelas yang sudah dipakai `catalog.tsx:278`). Render `<AiAccessDialog ai={ai} open={aiOpen} onClose={() => setAiOpen(false)} disabled={phase === 'reading' || phase === 'matching' || restoring} />`. `<AiImport ai={ai} onOpenAccess={() => setAiOpen(true)} …>`.
- [ ] **Step 5: Verifikasi**

Run: `npx tsc --noEmit` lalu `npm run lint`
Expected: tanpa error.
Browser (`npm run dev` yang sudah jalan, `/ahsp/rab`): tidak ada panel AI di layar awal; tombol "AI" di sebelah toggle tema membuka modal; Esc menutup dan fokus kembali ke tombol; unggah PDF apa pun (< 10 MB) saat terkunci menampilkan tombol "Buka akses AI" yang membuka modal.

- [ ] **Step 6: Commit**

```bash
git add app/ahsp/rab/ai-access.tsx app/ahsp/rab/ai-import.tsx app/ahsp/rab/ai-activity.tsx app/ahsp/rab/reconciliation.tsx app/ahsp/rab/ai.module.css
git commit -m "feat(ahsp): move RAB AI access into a header button and modal"
```

### Task 3: Layar unggah dan panel simpanan

**Files:**
- Modify: `app/ahsp/rab/reconciliation.tsx`, `app/ahsp/rab/saved-sessions.tsx`, `app/ahsp/swiss-red.module.css`, `app/ahsp/rab/reconciliation.module.css`

- [ ] **Step 1: Panel unggah.** Ganti tiga paragraf dengan satu: `Excel, PDF, atau gambar · maks. 10 MB.` Batas sheet sudah tampil di legend "Sheet yang diproses (n/3)"; tambahkan ` · maks. 1.000 baris per sheet` ke paragraf panel konfigurasi (`{filename} · Pilih maksimal 3 sheet…` jadi `{filename} · pilih 1 sampai 3 sheet, maks. 1.000 baris per sheet.`). Catatan privasi AI sudah ada di alur impor (`halaman gambar/scan dikirim ke API OCR`), tidak diulang.
- [ ] **Step 2: `saved-sessions.tsx`.** Kembalikan `null` bila `!loading && !sessions.length && !current`. Hapus paragraf "Disimpan di browser…" dari header; pindahkan ke atribut `title` tombol "Simpan perhitungan". Ganti `<details>` dengan daftar langsung bila `sessions.length > 0` (judul `Perhitungan tersimpan ({n})`).
- [ ] **Step 3: Tata letak.** Di `swiss-red.module.css` ubah `.workspace[data-stage=empty],.workspace[data-stage=reading]` menjadi satu kolom (`grid-template-columns:minmax(0,1fr)`), simpanan di bawah unggah, panel simpanan tanpa tinggi paksa (`align-items:start`).
- [ ] **Step 4: Verifikasi.** `npx tsc --noEmit`; browser: layar awal tanpa simpanan hanya menampilkan judul + panel unggah; setelah unggah `anti-slop/evidence/ahsp-rab-review/review-source.xlsx` dan pencocokan, tombol "Simpan perhitungan" ada; simpan sekali, kembali ke awal ("Ganti file"), daftar simpanan tampil di bawah unggah.
- [ ] **Step 5: Commit**

```bash
git add app/ahsp/rab/reconciliation.tsx app/ahsp/rab/saved-sessions.tsx app/ahsp/swiss-red.module.css app/ahsp/rab/reconciliation.module.css
git commit -m "feat(ahsp): lighter RAB upload screen, hide empty saved sessions"
```

### Task 4: Bar hasil, sorotan, dan rekap

**Files:**
- Modify: `app/ahsp/rab/reconciliation.tsx`, `app/ahsp/rab/reconciliation.module.css`, `app/ahsp/swiss-red.module.css`

**Interfaces:**
- Consumes: `rabStatusLine` (Task 1).

- [ ] **Step 1: Bar hasil.** Di bar `styles.actions` hasil: nama file + `<p role="status">{rabStatusLine(recap).text}</p>` di baris pertama. Tombol: satu "Unduh Excel" (kelas `styles.primary` bila `rabStatusLine(recap).done`), "Rekap komponen" (nonaktif bila `recap.primary + recap.additional === 0`, `title="Butuh minimal satu item cocok"`), "Lanjutkan pencocokan" bila pending, "Ubah pemetaan", "Ganti file". Hapus section `aria-label="Langkah setelah rekonsiliasi"`. Catatan `usageReport` jadi `title` pada tombol Unduh: `Termasuk rekap komponen`.
- [ ] **Step 2: Notice.** `Pencocokan selesai. Periksa hasil otomatis, rekomendasi, dan baris yang dikecualikan.` jadi `Pencocokan selesai.`; `File hasil disiapkan untuk diunduh. Rekap mencakup seluruh halaman tabel.` jadi `Excel diunduh.`; `Pasangan digunakan. Rekap diperbarui; angka sumber tetap dipertahankan.` jadi `Pasangan AHSP dipakai.`; `Pasangan dibatalkan. Item kembali ke tab Tidak cocok.` jadi `Pasangan dibatalkan.`
- [ ] **Step 3: Sorotan.** `.app .tabs button[aria-pressed=true]`: tanpa latar `--action`; tanda aktif garis bawah 2px `currentColor` + `font-weight:600`. Hapus aturan `swiss-red.module.css:141` (`[data-rab-summary] dl:first-child>dd:first-of-type { color:var(--accent) }`) agar angka utama rekap memakai `--ink`. Persentase `.recapLead dd span` pakai `--muted`, bukan `--action`.
- [ ] **Step 4: Teks grup.** Hapus paragraf `Nama dan kode yang sama persis…` di atas tabel. Tombol `N kemunculan` diberi `title="Item dengan nama dan kode sama. Pasangan berlaku untuk semuanya."`. Popover rekap: satu kalimat per angka yang tampil, contoh `Cocok utama: pasangan dari SE 47/2026 atau Permen 08/2023.`, `Perlu ditinjau: ada kandidat yang belum dipilih atau data belum dikonfirmasi.`; header kolom `Pasangan / rekomendasi AHSP` jadi `Pasangan AHSP`; `Belum ada rekomendasi. Coba kata kunci atau gabungan frasa lain.` jadi `Belum ada kandidat. Coba Cari pasangan.`
- [ ] **Step 5: Verifikasi.** `npx tsc --noEmit`; browser 1440 px dan 390 px, terang dan gelap, dengan `review-source.xlsx`: kalimat status sebaris dengan nama file; tidak ada blok merah pada tab atau angka 0%; hanya satu tombol Unduh.
- [ ] **Step 6: Commit**

```bash
git add app/ahsp/rab/reconciliation.tsx app/ahsp/rab/reconciliation.module.css app/ahsp/swiss-red.module.css
git commit -m "feat(ahsp): RAB results status line, single download, calmer highlights"
```

### Task 5: Dialog cari, kartu kandidat, dan dialog periksa

**Files:**
- Modify: `app/ahsp/rab/reconciliation.tsx`, `app/ahsp/rab/reconciliation.module.css`, `app/api/ahsp/rab/components/route.ts`

**Interfaces:**
- Consumes: `rabDifferenceTags` (Task 1).

- [ ] **Step 1: Dialog cari.** Bantuan jadi `Tulis minimal dua frasa. Pakai "tanda kutip" untuk satu frasa. Satuan sumber: {unit || 'kosong'}.`; hapus `Sumber utama diprioritaskan…`; tombol `Cari rekomendasi` jadi `Cari kandidat`; loading `Menyiapkan rekomendasi pekerjaan…` jadi `Menyiapkan kandidat…`; `aria-label="Rekomendasi pekerjaan"` jadi `Kandidat pekerjaan`; `aria-label="Halaman rekomendasi"` jadi `Halaman kandidat`; error `Rekomendasi gagal disiapkan…` jadi `Kandidat gagal disiapkan. Coba cari lagi.`
- [ ] **Step 2: Kartu kandidat (`candidateList` dan sel pasangan tabel).** Ganti `<small>{rabDifferences(...).join(' ')}</small>` dan `.map(text => <small>)` dengan daftar label `<span className={styles.tag} title={t.detail}>{t.label}</span>` dari `rabDifferenceTags`. Tambah `.tag` di `reconciliation.module.css` (border 1px `--line`, radius kontrol, font 12px, warna `--ink`). Dialog konfirmasi tetap memakai kalimat lengkap `rabDifferences`.
- [ ] **Step 3: Catatan SMKK.** Di `route.ts`, `'Item biaya SMKK; tidak memiliki rincian tenaga kerja, material, atau peralatan pada data ini.'` jadi `'Item biaya SMKK · tanpa rincian MPTK.'`
- [ ] **Step 4: Dialog konfirmasi dan periksa.** `Hasil rekonsiliasi` jadi `Pasangan AHSP`; bantuan `Catatan boleh dikosongkan…` jadi `Opsional. Volume dan harga tidak dikonversi.`; kotak periksa `Saya telah memeriksa uraian, satuan…` jadi `Data sudah sesuai dengan Excel`; bantuan edit diganti `placeholder="Contoh: 1250.5"` pada input angka + kalimat dekat tombol Simpan `Item ini akan dicocokkan ulang.`; kotak batas baris `Saya memahami dan menyetujui cakupan terbatas ini.` jadi `Lanjutkan dengan 1.000 baris pertama`.
- [ ] **Step 5: Verifikasi.** `npx tsc --noEmit`; browser: buka "Cari pasangan" pada item KMKL atau item mana pun dengan satuan berbeda, kartu menampilkan label pendek dengan tooltip.
- [ ] **Step 6: Commit**

```bash
git add app/ahsp/rab/reconciliation.tsx app/ahsp/rab/reconciliation.module.css app/api/ahsp/rab/components/route.ts
git commit -m "feat(ahsp): shorter RAB search help and candidate difference tags"
```

### Task 6: Penjaga istilah dan sapuan sisa teks

**Files:**
- Create: `scripts/check-ahsp-rab-copy.mjs`
- Modify: `app/ahsp/rab/page.tsx`, `app/ahsp/rab/component-usage.tsx`, `app/ahsp/rab/sheet-mapping.tsx`, `app/ahsp/rab/ai-settings.tsx`, `scripts/check-ahsp-rab-ui.cjs`, `scripts/check-ahsp-rab-sessions.cjs`, `scripts/audit-ahsp-rab-ai-ui.cjs`

- [ ] **Step 1: Tulis penjaga.** `scripts/check-ahsp-rab-copy.mjs` membaca semua `app/ahsp/rab/*.tsx`, ambil literal string dan teks JSX (regex `'[^']*'|"[^"]*"|\`[^\`]*\`|>[^<>{}]+<`), gagal (`process.exit(1)`, cetak file:baris) bila ada `/rekonsiliasi|rekomendasi/i` atau `—`.
- [ ] **Step 2: Jalankan, pastikan gagal** pada sisa: `page.tsx` (metadata `periksa rekomendasi`), `component-usage.tsx` (`Kembali ke rekonsiliasi`), `sheet-mapping.tsx` (`tahap rekonsiliasi`), `ai-settings.tsx` (`Hasil rekonsiliasi tetap tersedia`).

Run: `node scripts/check-ahsp-rab-copy.mjs`
Expected: FAIL dengan daftar baris tersebut.

- [ ] **Step 3: Perbaiki teks.** Metadata: `Cocokkan item RAB dari Excel, PDF, dan gambar dengan AHSP, lalu unduh rekap.`; `Kembali ke rekonsiliasi` jadi `Kembali ke hasil`; catatan sheet-mapping jadi `Ada sel gabungan atau angka yang perlu dicek saat peninjauan.`; konfirmasi hapus profil jadi `Hapus profil API ini? Hasil pencocokan tetap ada.`; subjudul header jadi `Cocokkan item RAB dengan AHSP SE 47/2026 dan Permen 08/2023.`; bantuan sheet-mapping `Klik header kolom untuk mengganti sumbernya. Perubahan langsung terlihat pada lima pekerjaan di bawah.` jadi `Klik header kolom untuk mengganti sumbernya.`
- [ ] **Step 4: Jalankan penjaga, pastikan lulus**

Run: `node scripts/check-ahsp-rab-copy.mjs`
Expected: keluar 0 tanpa keluaran pelanggaran.

- [ ] **Step 5: Selaraskan skrip browser.** Di tiga skrip `scripts/*rab*.cjs`, ganti pencari teks yang berubah: `Cari rekomendasi` ke `Cari kandidat`, `Menyiapkan rekomendasi pekerjaan…` ke `Menyiapkan kandidat…`, regex `/^Pencocokan selesai\. Periksa/` ke `/^Pencocokan selesai\.$/`, heading `Pencocokan MASTER AHSP` ke `Pencocokan Master AHSP`, serta panel AI/simpanan/`Langkah setelah rekonsiliasi` sesuai Task 2 sampai 4 (cari dengan `grep -n "rekomendasi\|rekonsiliasi\|Pembacaan PDF\|Aktivitas API\|Selesai dan unduh\|Akses pengelola" scripts/*rab*.cjs`).
- [ ] **Step 6: Verifikasi akhir.** `npx tsc --noEmit`, `npm run lint`, `node scripts/test-ahsp-rab.mjs`, `node scripts/check-ahsp-rab-copy.mjs`; bila dev server jalan dan Playwright tersedia: `node scripts/check-ahsp-rab-ui.cjs` (sampel `RAB_SAMPLES` yang tidak ada dilewati skrip).
- [ ] **Step 7: Commit**

```bash
git add scripts/check-ahsp-rab-copy.mjs scripts/check-ahsp-rab-ui.cjs scripts/check-ahsp-rab-sessions.cjs scripts/audit-ahsp-rab-ai-ui.cjs app/ahsp/rab/page.tsx app/ahsp/rab/component-usage.tsx app/ahsp/rab/sheet-mapping.tsx app/ahsp/rab/ai-settings.tsx app/ahsp/rab/reconciliation.tsx
git commit -m "chore(ahsp): RAB copy guard and remaining wording cleanup"
```
