# Office Tools: satu aplikasi kerja harian (rencana implementasi)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Semua Office Tools menjadi satu aplikasi di bawah `/office/*`:
- kerangka yang tidak dimuat ulang;
- satu cache data;
- tema Navy tenang yang rapat;
- detail di panel samping, aksi singkat di modal, dan wizard untuk alur berurutan.

**Architecture:**
- `app/office/layout.tsx` memasang `OfficeShell` sekali: menu kiri, konteks akun, satu `QueryClientProvider`, dan token tema.
- Halaman di `app/office/**` hanya berisi isi tengah dan memakai komponen bersama dari `app/office/ui/`.
- Panel dan modal digerakkan state. Item terbuka dicatat di query string lewat `history.replaceState`.
- Alamat lama dialihkan lewat `redirects()` di `next.config.ts`.

**Tech Stack:** Next.js 16.3 App Router, React 19, TypeScript, CSS Modules, `@tanstack/react-query` v5, `@phosphor-icons/react`. Tes memakai skrip Node ad-hoc dengan `scripts/helpers/load-suite-module.mjs` + `react-dom/server`.

**Spec:** `docs/superpowers/specs/2026-12-15-office-shell-redesign-design.md`

## Global Constraints

- Baca `node_modules/next/dist/docs/` sebelum menulis kode Next. `params`/`searchParams` adalah Promise.
- Tanpa Tailwind/shadcn, tanpa dependency baru.
- Semua teks UI berbahasa Indonesia.
- Token gelap Navy tenang: canvas `#0c111a`, surface `#121a26`, inset `#18222f`, line `#233042`, ink `#e6ecf3`, muted `#93a3b8`, accent `#7fb0ff`, selected `#1a2a42`. Token terang diturunkan dari hue yang sama, dengan kontras teks ≥4.5:1.
- Ukuran: kontrol 32–36px di desktop dan ≥40px di layar sentuh (`@media (pointer:coarse)`). Padding isi 12–16px. Teks dasar 13–14px. Menu kiri 200–220px. Panel kanan 280–320px.
- Tidak ada judul halaman besar, deskripsi halaman, atau bar atas 76px. Setiap layar dibuka dengan satu baris `Toolbar`.
- Penanda menu aktif memakai latar `selected` dan huruf tebal. Garis di satu sisi tidak dipakai.
- Struktur panel di dalam panel tidak dipakai. Daftar memakai baris bergaris pemisah.
- Kontrol yang belum bisa dipakai tidak dirender. Empty state berisi satu kalimat langkah berikutnya dan satu tombol.
- Esc menutup panel/modal, lalu fokus kembali ke pemicu. `prefers-reduced-motion` dihormati.
- API tidak berubah, kecuali `PATCH /api/files/admin/rooms/:id/items/:itemId` dengan body `{name}` (khusus `isTemplateAdmin`).
- Hak akses:
  - Ruang kerja: semua pengguna yang login (`canManageWorkspace` untuk kelola).
  - Pengguna: `isSuiteAdmin`.
  - Admin Generator surat dan Ruang berkas: `isTemplateAdmin`.
  - Tamu hanya melihat Generator surat, Ruang berkas, dan tombol "Masuk".
- `npm run build` tidak boleh dijalankan saat dev server pengguna aktif. Pakai `npx tsc --noEmit` dan `npm run lint`. Build dijalankan sekali di Task 9 setelah dev server dimatikan.

## Review Focus

1. **Tamu membuka rute anggota** (mis. `/office/tasks` tanpa login). Isi tengah menampilkan ajakan "Masuk untuk membuka Papan tugas" dengan tombol ke `/tools/login`, tanpa error 401 mentah. Diuji di Task 2.
2. **Panel tugas ditutup saat penyimpanan otomatis masih berjalan atau gagal.** Perubahan tidak hilang. Penutupan menunggu kiriman antrean, atau panel tetap terbuka dan menampilkan error. Diuji di Task 5.
3. **`?task=<id>` / `?item=<id>` / `?monitor=<id>` menunjuk item yang tidak ada atau tidak bisa diakses.** Panel tidak terbuka, query string dibersihkan, dan tidak ada error. Diuji di Task 4 (item) dan Task 5 (task).
4. **Wizard monitor ditutup di langkah 2 setelah layanan baru dibuat di langkah 1.** Layanan yang sudah tersimpan tetap ada dan bisa dipilih saat wizard dibuka lagi, tanpa duplikat. Diuji di Task 6.
5. **Alamat lama dengan query** (`/documents?surat=perjadin_2026`, `/documents/surat_tugas`) mendarat di `/office/letters` dengan surat yang sama terpilih. Diuji di Task 3.

---

### Task 1: Token tema dan komponen UI bersama

**Files:**
- Create: `app/office/ui/tokens.module.css` (kelas `.theme` dengan variabel `--o-*` terang, `[data-theme=dark] .theme` dan `@media (prefers-color-scheme: dark)` untuk gelap)
- Create: `app/office/ui/ui.module.css`
- Create: `app/office/ui/index.tsx`
- Modify: `app/tools/suite-theme.module.css` (variabel `--suite-*` dipetakan ke nilai Navy tenang yang sama)
- Test: `scripts/test-office-ui.mjs`

**Interfaces:**
- Produces (dari `@/app/office/ui`):
  - `Toolbar({title, children}: {title: ReactNode; children?: ReactNode})`
  - `SearchBox({value, onChange, label}: {value: string; onChange(v: string): void; label: string})`
  - `Spinner({label}: {label?: string})`
  - `Skeleton({rows}: {rows?: number})`
  - `EmptyState({title, action}: {title: string; action?: ReactNode})`
  - `Tabs({tabs, value, onChange}: {tabs: {id: string; label: string}[]; value: string; onChange(id: string): void})`
  - `SidePanel({title, open, onClose, children}: {title: ReactNode; open: boolean; onClose(): void; children: ReactNode})`: `<aside role="dialog" aria-modal="false" aria-labelledby>`
  - `Modal({title, open, onClose, busy, children})`: native `<dialog>`, posisi tengah (`position:fixed; inset:0; margin:auto`), ditutup lewat Esc kecuali `busy`
  - `Wizard({steps, step, canNext, onBack, onNext, nextLabel, children}: {steps: string[]; step: number; canNext: boolean; onBack(): void; onNext(): void; nextLabel?: string; children: ReactNode})`
  - `ui`: objek kelas CSS (`ui.button`, `ui.secondary`, `ui.ghost`, `ui.danger`, `ui.input`, `ui.label`, `ui.row`, `ui.muted`, `ui.error`, `ui.success`)

- [ ] **Step 1: Write the failing test `scripts/test-office-ui.mjs`.** Render setiap komponen dengan `renderToStaticMarkup` dan periksa:
  - `Wizard` dengan `steps:['Layanan','Environment','Alamat']`, `step:0`, `canNext:false`: tombol "Lanjut" ber-`disabled`, tombol "Kembali" tidak dirender, dan teks "Langkah 1 dari 3".
  - `step:2`: tombol bertuliskan `nextLabel` ("Simpan & cek sekarang"), dan "Kembali" ada.
  - `SidePanel open:false` merender string kosong. `open:true` memuat `role="dialog"` dan `aria-labelledby` yang menunjuk id judul.
  - `SearchBox`: `<input type="search"` dengan `aria-label` sama dengan `label`.
  - `EmptyState` tanpa `action` tidak merender `<button`.
  - `Spinner label="Memuat"`: `role="status"` dan `aria-label="Memuat"`.
- [ ] **Step 2:** `node scripts/test-office-ui.mjs` diharapkan gagal dengan `Missing module`.
- [ ] **Step 3:** Implementasikan komponen dan CSS sesuai Interfaces dan Global Constraints. Untuk `Modal`, pakai `showModal()` di effect ketika `open`, dan `onCancel` memanggil `preventDefault` saat `busy`. Animasi masuk 150ms ease-out untuk panel/modal, dimatikan oleh `prefers-reduced-motion`.
- [ ] **Step 4:** `node scripts/test-office-ui.mjs` diharapkan PASS (tanpa output). `npx tsc --noEmit` diharapkan tanpa error di luar `.next/types`.
- [ ] **Step 5:** Commit `feat(office): shared Navy theme tokens and UI kit`.

### Task 2: Kerangka `/office` dengan satu cache dan menu sesuai peran

**Files:**
- Create: `app/office/nav.ts`
- Create: `app/office/ui/shell.tsx` (`'use client'`)
- Create: `app/office/layout.tsx`
- Modify: `app/office/page.tsx` (alihkan ke `/office/tasks` dengan `redirect` dari `next/navigation`)
- Test: `scripts/test-office-shell.mjs`

**Interfaces:**
- Consumes: `useTools()` dari `lib/tools/client.ts` (dipanggil **sekali**, di shell), dan `Toolbar`/`ui` dari Task 1.
- Produces:
  - `officeNav(role: {account: boolean; suiteAdmin: boolean}): {title: string; items: {href: string; label: string; icon: string}[]}[]`
    - Tamu: satu grup berisi `/office/letters` "Generator surat" dan `/office/files` "Ruang berkas".
    - Login: grup "Office" (`/office/tasks` Papan tugas, `/office/followups` Tindak lanjut, `/office/meetings` Rapat, `/office/knowledge` Pengetahuan), grup "Dokumen & layanan" (`/office/letters`, `/office/files`, `/office/monitoring` Monitoring, `/office/deployments` Change Tracker), dan grup "Pengelolaan" (`/office/settings/workspaces` Ruang kerja; ditambah `/office/settings/users` Pengguna bila `suiteAdmin`).
  - `useOffice(): {context: ToolsContext | null; loading: boolean; reload(): void; queryClient: QueryClient}`. Ini context React dari `OfficeShell`, dipakai semua halaman.
  - `RequireAccount({feature, children}: {feature: string; children: ReactNode})`: untuk tamu merender `EmptyState` "Masuk untuk membuka {feature}" dengan tombol ke `/tools/login`.
  - `GUEST_ROUTES = ['/office/letters', '/office/files']`

- [ ] **Step 1: Write the failing test `scripts/test-office-shell.mjs`.** Stub `next/link`, `next/navigation` (`usePathname`), dan `@/lib/tools/client` (`useTools` mengembalikan konteks uji). Periksa:
  - `officeNav({account:false,suiteAdmin:false})` hanya berisi 2 href, yaitu `/office/letters` dan `/office/files`.
  - Akun biasa tidak punya `/office/settings/users` tapi punya `/office/settings/workspaces`. `suiteAdmin:true` punya keduanya.
  - Render `OfficeShell` di pathname `/office/files` sebagai tamu: tepat satu `<main`, `aria-current="page"` pada `href="/office/files"`, tautan `href="/tools/login"` ("Masuk"), dan tidak ada `href="/office/tasks"`.
  - `RequireAccount feature="Papan tugas"` sebagai tamu memuat "Masuk untuk membuka Papan tugas" dan tidak merender anak.
  - Tombol ciutkan menu punya `aria-expanded`. Tombol menu mobile punya `aria-controls="office-navigation"`.
- [ ] **Step 2:** `node scripts/test-office-shell.mjs` diharapkan FAIL.
- [ ] **Step 3:** Implementasikan:
  - `layout.tsx` (server component) merender `<OfficeShell>{children}</OfficeShell>`.
  - `OfficeShell` membuat satu `QueryClient` (`staleTime: 30_000`, `refetchOnWindowFocus: true`) dan memanggil `useTools()` sekali.
  - Menu kiri memakai `Link` dengan `prefetch`. Pemilih ruang kerja, `ThemePicker`, dan kontrol akun ada di kaki menu kiri.
  - Status ciut disimpan di `localStorage` `office:nav-collapsed`. Di <960px menu menjadi sheet (Esc menutup, fokus kembali ke pemicu), dan navigasi bawah 4 item Office dipertahankan.
- [ ] **Step 4:** `node scripts/test-office-shell.mjs` PASS. `npx tsc --noEmit` bersih.
- [ ] **Step 5:** Commit `feat(office): persistent shell with single query cache and role-based nav`.

### Task 3: Pindahkan rute ke `/office/*` dan alihkan alamat lama

**Files:**
- Move (`git mv`):
  - `app/files` → `app/office/files`
  - `app/documents` → `app/office/letters`
  - `app/monitoring` → `app/office/monitoring`
  - `app/deployments` → `app/office/deployments`
  - `app/tools/users` → `app/office/settings/users`
  - `app/tools/workspaces` → `app/office/settings/workspaces`
- Delete: `app/office/letters/[code]/page.tsx` (diganti redirect di config)
- Modify:
  - `next.config.ts` (`redirects()`)
  - `app/office/knowledge/library.tsx` (`linkHref` template ke `/office/letters?surat=<code>`)
  - `app/menu/page.tsx` dan semua `href` internal lain yang menunjuk alamat lama
  - halaman yang dipindah: buang `SuiteFrame`/`ToolsShell`/`useTools`, ganti dengan `useOffice()` dan `RequireAccount` untuk rute anggota
- Test: `scripts/test-office-routes.mjs`

**Interfaces:**
- Consumes: `useOffice`, `RequireAccount` (Task 2).
- Produces: alamat final sesuai tabel spec.

- [ ] **Step 1: Write the failing test `scripts/test-office-routes.mjs`.**
  - Import `next.config.ts` lewat `loadSuiteModule`, panggil `redirects()`, lalu periksa setiap pasangan `permanent: true`:
    - `/files` → `/office/files`
    - `/documents` → `/office/letters`
    - `/document` → `/office/letters`
    - `/documents/:code` → `/office/letters?surat=:code`
    - `/monitoring` → `/office/monitoring`
    - `/deployments` → `/office/deployments`
    - `/tools/users` → `/office/settings/users`
    - `/tools/workspaces` → `/office/settings/workspaces`
  - Pindai semua `.tsx/.ts` di `app/` dan `lib/`: tidak ada lagi literal `"/documents`, `'/files'`, `"/monitoring"`, `"/deployments"`, `"/tools/users"`, `"/tools/workspaces"` sebagai `href` atau `router` (abaikan `/api/`).
  - Kunci `?surat=` tetap dibaca `app/office/letters/page.tsx` (cari `get('surat')`).
- [ ] **Step 2:** Jalankan dan pastikan FAIL.
- [ ] **Step 3:** Pindahkan folder, tambahkan redirect, dan perbarui tautan.
  - Query `?surat=` lama ikut diteruskan karena Next meneruskan query string pada redirect. Pastikan di uji Step 4.
  - Halaman yang dipindah memakai `Toolbar` sebagai baris pertama. Restyle penuh dikerjakan di Task 4–8.
- [ ] **Step 4:** `node scripts/test-office-routes.mjs` PASS. `npx tsc --noEmit` bersih. Di dev server (jika aktif), `curl -sI http://localhost:3000/documents/surat_tugas` diharapkan mengembalikan `308` dengan `location: /office/letters?surat=surat_tugas`.
- [ ] **Step 5:** Commit `refactor(office): move suite pages under /office with permanent redirects`.

### Task 4: Ruang berkas, dengan daftar rapat, panel samping, wizard ruang, dan ganti nama

**Files:**
- Modify:
  - `lib/files/api.ts` (rute `PATCH admin/rooms/:id/items/:itemId`)
  - `app/office/files/page.tsx`
- Create: `app/office/files/room-wizard.tsx`, `app/office/files/files.ts`
- Delete: `app/office/files/files.module.css` (diganti `ui`)
- Test: `scripts/test-office-files.mjs`

**Interfaces:**
- Consumes: `Toolbar`, `SearchBox`, `SidePanel`, `Modal`, `Wizard`, `Skeleton`, `EmptyState`, `Spinner`, `ui`, `useOffice`.
- Produces:
  - `downloadName(name: string, key: string): string` dipindah ke `lib/files/names.ts` dan diekspor.
  - `renameSchema = z.object({name: z.string().trim().min(1).max(200)})` di `lib/files/names.ts`.
  - `roomWizardCanNext(step: 0|1|2, draft: {name: string; pin: string}): boolean`
    - langkah 0 butuh nama yang sudah di-trim;
    - langkah 1 butuh PIN yang lolos `/^\d{5,12}$/`;
    - langkah 2 selalu `true` (isi pertama boleh dilewati).

- [ ] **Step 1: Write the failing test `scripts/test-office-files.mjs`.**
  - `downloadName('Laporan Q3','r/x.pdf') === 'Laporan Q3.pdf'`, `downloadName('a.pdf','r/x.pdf') === 'a.pdf'`, `downloadName('Tautan','r/x') === 'Tautan'`.
  - `renameSchema.safeParse({name:'  '}).success === false`.
  - `roomWizardCanNext` untuk: `(0,{name:' ',pin:''}) === false`, `(0,{name:'PU',pin:''}) === true`, `(1,{name:'PU',pin:'1234'}) === false`, `(1,{name:'PU',pin:'12345'}) === true`, `(2,…) === true`.
  - Render `RoomView` (stub `useOffice` admin `false`, items 1 file): tidak ada tombol "Tambah", "Ganti nama", atau "Hapus".
  - Render `RoomView` dengan admin `true`: ada "Tambah".
  - Membuka `?item=<id>` yang tidak ada di daftar tidak merender `role="dialog"`.
- [ ] **Step 2:** Jalankan dan pastikan FAIL.
- [ ] **Step 3:** Implementasikan:
  - **Daftar ruang:** baris rapat (nama, keterangan, status), `SearchBox` di `Toolbar`, dan "+ Ruang baru" (admin) yang membuka `Modal` berisi `Wizard` 3 langkah: Nama & keterangan, PIN, Isi pertama (boleh dilewati). Wizard memakai urutan `POST /api/files/admin/rooms` di langkah 2, lalu `AddItem` di langkah 3.
  - **Di dalam ruang:** baris ±32px (nama, jenis/ukuran, tanggal). Klik baris membuka `SidePanel` (Unduh/Buka; khusus admin: Ganti nama inline dan Hapus).
  - **Tambah (admin):** `Modal` yang sudah ada (nama dokumen, jenis File/URL, progres % + spinner).
  - **Panel terbuka:** `?item=` disinkronkan lewat `history.replaceState`.
  - **Tamu:** setelah PIN, tampil tombol Kunci.
  - **API PATCH rename:** `isTemplateAdmin`, `renameSchema`, update `file_room_items.name` where `id` and `room_id`.
- [ ] **Step 4:** `node scripts/test-office-files.mjs` PASS. `node scripts/test-office-ui.mjs` tetap PASS. `npx tsc --noEmit` dan `npx eslint app/office/files lib/files` bersih.
- [ ] **Step 5:** Commit `feat(office): compact file rooms with side panel, room wizard, rename`.

### Task 5: Papan tugas dengan panel samping dan simpan otomatis berantrean

**Files:**
- Create: `app/office/tasks/save-queue.ts`
- Modify: `app/office/tasks/board.tsx` (`QueryClientProvider` lokal dibuang, pakai `useOffice().queryClient`; `<dialog>` drawer diganti `SidePanel`; tab Detail/Aktivitas/Tindak lanjut/Lampiran/Riwayat)
- Delete: `app/office/tasks/board.module.css` (dilebur ke `ui` + modul kecil `board.module.css` baru jika perlu kolom)
- Test: `scripts/test-office-save-queue.mjs`

**Interfaces:**
- Consumes: `office_mutate` lewat API yang ada (`useOfficeApi`), `office_move` lewat `POST /api/office/board`.
- Produces:
  - `createSaveQueue(send: (patch: Record<string, unknown>, revision: number) => Promise<{revision: number}>, initialRevision: number)`, yang mengembalikan:
    - `set(field: string, value: unknown): void`: menumpuk perubahan.
    - `flush(): Promise<void>`: mengirim **satu** patch gabungan. Kiriman berurutan; kiriman berikut memakai `revision` hasil kiriman sebelumnya.
    - `pending(): boolean`
    - `onState(cb: (s: 'idle'|'saving'|'saved'|'error'|'conflict') => void): () => void`
  - Konflik: `send` melempar error ber-`code === 'OFFICE_CONFLICT'`. Queue masuk state `'conflict'` dan **tidak** membuang patch yang belum terkirim.

- [ ] **Step 1: Write the failing test `scripts/test-office-save-queue.mjs`.**
  - `set('title','A'); set('title','B'); set('due_date','2026-12-20'); await flush()`: `send` dipanggil sekali dengan `{title:'B',due_date:'2026-12-20'}` dan revision `3`.
  - Dua `flush()` beruntun dengan `set` di antaranya: panggilan kedua memakai revision yang dikembalikan panggilan pertama (`4`), dan tidak pernah berjalan bersamaan.
  - `send` melempar `{code:'OFFICE_CONFLICT'}`: state terakhir `'conflict'`, `pending() === true`, dan patch tetap ada.
  - `send` melempar error lain: state `'error'`, `pending() === true`.
- [ ] **Step 2:** Jalankan dan pastikan FAIL.
- [ ] **Step 3:** Implementasikan `createSaveQueue`, lalu pasang di panel:
  - Kolom teks dan isian sederhana (judul, deskripsi, catatan, penanggung jawab, tenggat, prioritas, kategori, checklist) memanggil `set` saat berubah dan `flush` saat blur.
  - Menutup panel memanggil `flush`. Bila hasilnya `error`/`conflict`, panel tetap terbuka dengan pesan dan tombol "Muat versi terbaru".
  - Status tetap lewat pilihan status / geser kartu (`office_move` dengan `confirm_incomplete` dan buka kembali seperti sekarang).
  - Penanda "Menyimpan…" / "Tersimpan otomatis · <waktu relatif>".
  - `?task=` disinkronkan lewat `replaceState`. Id tak dikenal membersihkan query string.
  - Tautan "Daftar & laporan" (`?view=list`) dihapus.
- [ ] **Step 4:** `node scripts/test-office-save-queue.mjs` PASS. `npx tsc --noEmit` dan `npx eslint app/office/tasks` bersih.
- [ ] **Step 5:** Commit `feat(office): board side panel with queued autosave`.

### Task 6: Monitoring dengan wizard 3 langkah, daftar per layanan, dan panel detail

**Files:**
- Modify: `app/office/monitoring/page.tsx`
- Create: `app/office/monitoring/monitor-wizard.tsx`, `app/office/monitoring/model.ts`
- Delete: `app/office/monitoring/monitoring.module.css`
- Test: `scripts/test-office-monitoring.mjs`

**Interfaces:**
- Consumes: endpoint monitoring dan layanan yang ada (`/api/monitoring/*`, layanan dan environment dari `/api/deployments`/`tools_services` seperti dipakai halaman saat ini); `Wizard`, `Modal`, `SidePanel`.
- Produces:
  - `monitorWizardCanNext(step: 0|1|2, d: {serviceId: string; environmentId: string; url: string; name: string}): boolean`
    - langkah 0 butuh `serviceId`;
    - langkah 1 butuh `environmentId`;
    - langkah 2 butuh `url` yang lolos `new URL()` dengan protokol `http:`/`https:` dan `name` yang sudah di-trim.
  - `groupByService(monitors: Monitor[], services: {id: string; name: string}[]): {service: {id: string; name: string}; monitors: Monitor[]}[]`: urut nama layanan, layanan tanpa monitor tidak ikut.
  - Default lanjutan: status `[200]`, interval `300`, timeout `10000`, gagal berturut `3`, pulih berturut `2`.

- [ ] **Step 1: Write the failing test `scripts/test-office-monitoring.mjs`.**
  - Tabel kasus `monitorWizardCanNext` per langkah, termasuk `url:'ftp://x'` → `false` dan `url:'https://sipd.go.id/health', name:' '` → `false`.
  - `groupByService` dengan 3 monitor di 2 layanan → 2 grup terurut, dan layanan ketiga tanpa monitor tidak ada.
  - Render halaman dengan data kosong: teks "Belum ada layanan yang dipantau", satu tombol "Tambah monitor pertama", dan **tidak** ada `<select` filter maupun "Kelola layanan".
  - Layanan yang dibuat di langkah 1 sudah tersimpan: render wizard dengan `services` berisi layanan itu dan `step:0` menampilkannya sebagai pilihan, tanpa opsi duplikat.
- [ ] **Step 2:** Jalankan dan pastikan FAIL.
- [ ] **Step 3:** Implementasikan:
  - **Wizard:** langkah 1 pilih atau "+ Layanan baru" (disimpan langsung lewat API saat Lanjut). Langkah 2 sama untuk environment. Langkah 3 berisi URL, nama (terisi otomatis dari host), dan "Pengaturan lanjutan" terlipat dengan default di atas. Tombol akhir "Simpan & cek sekarang".
  - **Daftar per layanan:** setiap baris berisi titik status nyata, nama, environment, waktu respons terakhir, dan strip 30 cek.
  - **Toolbar:** filter layanan/environment hanya saat ada data.
  - **Panel kanan:** riwayat, insiden, Sunting (wizard dibuka di langkah 3 dengan data terisi), dan Jeda.
  - `?monitor=` disinkronkan lewat `replaceState`.
- [ ] **Step 4:** `node scripts/test-office-monitoring.mjs` PASS. `npx tsc --noEmit` dan `npx eslint app/office/monitoring` bersih.
- [ ] **Step 5:** Commit `feat(office): monitoring wizard, grouped list, detail panel`.

### Task 7: Tindak lanjut, Rapat, Pengetahuan dengan form di panel/modal; hapus `?view=list`

**Files:**
- Modify: `app/office/followups/radar.tsx`, `app/office/meetings/notes.tsx`, `app/office/knowledge/library.tsx`, `app/office/tasks/page.tsx`, `app/office/followups/page.tsx`, `app/office/meetings/page.tsx`, `app/office/knowledge/page.tsx`
- Create: `app/office/editors.tsx` (editor tindak lanjut, rapat, dan artikel yang dipakai di `SidePanel`/`Modal`, diangkat dari `Editor` di `workspace.tsx`)
- Delete: `app/office/workspace.tsx` dan `app/office/office.module.css` setelah semua pemakainya pindah, serta `radar.module.css`, `meetings.module.css`, `knowledge.module.css`
- Test: `scripts/test-office-editors.mjs`

**Interfaces:**
- Consumes: `useOfficeApi`, `Detail`, `Draft`, `initial`, `today`, `displayTime` (dipindah dari `workspace.tsx` ke `app/office/editors.tsx` dengan nama yang sama); `useOffice().queryClient`.
- Produces: `OfficeEditor({kind, id, onClose}: {kind: 'followups'|'meetings'|'knowledge'; id?: string; onClose(saved?: {id: string}): void})`

- [ ] **Step 1: Write the failing test `scripts/test-office-editors.mjs`.**
  - Pindai `app/`: tidak ada lagi string `view=list` atau import `workspace`.
  - Render `OfficeEditor kind="followups"` tanpa `id`: memuat isian wajib tindak lanjut (sama dengan `initial('followups', …)`) dan tombol "Simpan".
  - `kind="meetings"` dengan rapat berstatus `final`: tidak merender tombol "Simpan", tapi merender "Buat revisi rapat".
- [ ] **Step 2:** Jalankan dan pastikan FAIL.
- [ ] **Step 3:** Implementasikan:
  - "Tambah tindak lanjut", "Notulensi baru", dan "Tulis artikel" membuka `OfficeEditor` di `Modal`.
  - Sunting dari panel detail membuka editor di dalam `SidePanel`.
  - Ganti `QueryClientProvider` lokal dengan `useOffice().queryClient`. Pakai `Toolbar`, `SearchBox`, dan `Tabs` bersama.
  - `?article=`, `?meeting=`, dan `?followup=` disinkronkan lewat `replaceState`.
- [ ] **Step 4:** `node scripts/test-office-editors.mjs` PASS. `npx tsc --noEmit` dan `npx eslint app/office` bersih.
- [ ] **Step 5:** Commit `refactor(office): editors in panels and modals, drop list view`.

### Task 7b: Rapat sebagai katalog catatan dengan "Rapihkan dengan AI" (perubahan dari pengguna, 2026-12-15)

Permintaan pengguna di tengah eksekusi menggantikan desain Rapat di spec:
1. Halaman awal: katalog catatan rapat (baris rapat: nama, tanggal; cari nama).
2. "Tambah catatan" membuka form.
3. Isian hanya **Nama rapat**, **Tanggal rapat** (bawaan hari ini, Asia/Jakarta), dan **Deskripsi** (textarea polos seperti Notepad, monospace, tanpa editor kaya).
4. Tombol **Simpan** dan **Rapihkan dengan AI**.
5. AI merapikan deskripsi: memperbaiki salah ketik, memparafrasekan kalimat menjadi formal, dan memilih bahasa baku untuk laporan. Struktur bagian dipertahankan dan fakta tidak ditambah. Hasilnya menggantikan isi textarea dan belum tersimpan sampai Simpan ditekan; "Batalkan rapihkan" mengembalikan teks sebelumnya.
6. Deskripsi baru sudah berisi kepala bagian: `PEMBAHASAN`, `TANYA JAWAB`, `TINDAK LANJUT`, `KEPUTUSAN`.

**Files:**
- Create: `lib/office/meeting-note.ts`, `app/api/office/meetings/tidy/route.ts`
- Modify: `app/office/meetings/notes.tsx`, `app/office/meetings/page.tsx`
- Test: `scripts/test-office-meetings.mjs`

**Interfaces:**
- `MEETING_TEMPLATE: string`: empat kepala bagian dipisah baris kosong.
- `meetingDraft(today: string): {title: string; date: string; description: string}`: `date` = today, `description` = `MEETING_TEMPLATE`.
- `toMeetingRecord(d): {title, held_at, discussion}`: `held_at` = `${date}T09:00:00+07:00`; field lain memakai bawaan `meetingSchema`. Tidak ada perubahan DB.
- `tidyPrompt(text: string): string` dan `parseTidy(raw: string): string` (buang pagar kode; tolak hasil kosong atau hasil yang kehilangan salah satu kepala bagian yang ada di input).
- `POST /api/office/meetings/tidy` body `{text}` (≤20000 karakter, wajib login lewat `getToolsContext`, rate limit pola `lib/rateLimit` yang ada) → `{text}`. Memakai `GEMINI_API_KEY` dan `OFFICE_AI_MODEL` (bawaan sama dengan Fintrack). Tanpa kunci → 503 `{code:'AI_DISABLED'}`. `GET` → `{enabled: boolean}`. Tombol AI hanya dirender saat `enabled`.

- [ ] **Step 1:** Tes `scripts/test-office-meetings.mjs`:
  - `meetingDraft('2026-12-15')` berisi keempat kepala bagian berurutan.
  - `toMeetingRecord` menghasilkan objek yang lolos `meetingSchema`.
  - `parseTidy` membuang ````text`` dan melempar error bila kepala `KEPUTUSAN` hilang.
  - `tidyPrompt` memuat teks asli dan instruksi "jangan menambah fakta".
- [ ] **Step 2:** Jalankan dan pastikan FAIL.
- [ ] **Step 3:** Implementasi:
  - katalog memakai `Toolbar` + `SearchBox` + baris;
  - form dibuka di `Modal` (tambah) dan di `SidePanel` (buka/sunting);
  - catatan lama dengan field lain tetap terbuka dan field lainnya dipertahankan saat disimpan.
- [ ] **Step 4:** Tes PASS. `npx tsc --noEmit` dan `npx eslint app/office/meetings lib/office app/api/office` bersih.
- [ ] **Step 5:** Commit `feat(office): meeting notes catalog with AI tidy`.

### Task 8: Generator surat, Change Tracker, Pengguna, Ruang kerja ke pola bersama

**Files:**
- Modify:
  - `app/office/letters/page.tsx`, `template-form.tsx`, `document-access.tsx`, `docx-preview-pane.tsx`
  - `app/office/deployments/page.tsx`
  - `app/office/settings/users/page.tsx`, `app/office/settings/workspaces/page.tsx`
- Delete: `app/office/letters/documents.module.css` (pratinjau DOCX memakai kelas di `ui.module.css`)
- Test: `scripts/test-office-letters.mjs`

**Interfaces:**
- Consumes: komponen Task 1, `useOffice`, `RequireAccount`.
- Produces: tidak ada antarmuka baru.

- [ ] **Step 1: Write the failing test `scripts/test-office-letters.mjs`.**
  - Render halaman letters sebagai tamu dengan akses PIN terbuka: `Toolbar` "Generator surat", tombol surat dengan `aria-pressed`, dan tidak ada "Pengaturan".
  - Sebagai `isTemplateAdmin`: "Pengaturan" ada dan membuka `SidePanel` (bukan blok inline).
  - Halaman deployments sebagai tamu merender "Masuk untuk membuka Change Tracker".
- [ ] **Step 2:** Jalankan dan pastikan FAIL.
- [ ] **Step 3:** Implementasikan:
  - **Letters:** PIN di `Modal`/panel tengah. Pengaturan admin di `SidePanel`. Form + aside tetap. Pratinjau muncul di bawah form.
  - **Deployments:** daftar rapat, "Catat deployment" di `Modal`, detail dan rollback di `SidePanel`.
  - **Pengguna / Ruang kerja:** tabel rapat, aksi undang dan ubah peran di `Modal`.
- [ ] **Step 4:** `node scripts/test-office-letters.mjs` PASS. `npx tsc --noEmit` dan `npx eslint app/office` bersih.
- [ ] **Step 5:** Commit `refactor(office): letters, deployments, settings on shared patterns`.

### Task 9: Bersihkan sisa, perbarui skrip tes lama dan docs, lalu verifikasi menyeluruh

**Files:**
- Delete jika sudah tanpa pemakai: `app/tools/components/suite-frame.tsx`, `app/tools/suite-frame.module.css`, `app/tools/components/tools-shell.tsx`. Halaman akun yang masih memakainya dibiarkan, sesuai spec.
- Modify: `scripts/test-suite-frame.mjs`, `scripts/test-documents-ui.mjs`, `scripts/test-documents-access.mjs`, `scripts/test-tools-suite.mjs` (rute dan file baru, atau hapus asersi untuk halaman yang sudah dihapus); `docs/file-rooms.md`, `docs/documents.md`, `docs/office-suite.md` (alamat baru)
- Test: semua skrip `scripts/test-office-*.mjs` + skrip lama yang diperbarui

- [ ] **Step 1:** Jalankan `for f in scripts/test-office-*.mjs scripts/test-suite-frame.mjs scripts/test-documents-ui.mjs scripts/test-documents-access.mjs scripts/test-tools-suite.mjs; do node "$f" || echo "FAIL $f"; done`. Diharapkan tidak ada baris `FAIL`.
- [ ] **Step 2:** `npx tsc --noEmit` dan `npm run lint` bersih.
- [ ] **Step 3:** Minta pengguna menghentikan dev server, lalu `npm run build`. Diharapkan sukses, dengan rute `/office/files`, `/office/letters`, `/office/monitoring`, `/office/deployments`, `/office/settings/users`, `/office/settings/workspaces` terdaftar dan tidak ada `/files`, `/documents`, `/monitoring`, `/deployments`.
- [ ] **Step 4:** Jalankan dev server, lalu pemeriksaan visual `impeccable shot` untuk `/office/tasks`, `/office/files`, `/office/monitoring` di 1366×768 dan 390px, terang dan gelap:
  - tombol utama terlihat tanpa gulir;
  - tidak ada panel di dalam panel;
  - fokus keyboard terlihat;
  - Esc menutup panel/modal.
  Login memakai sesi pengguna sendiri; tidak boleh memasukkan kredensial.
- [ ] **Step 5:** Commit `chore(office): remove legacy shell styles, update tests and docs`.
