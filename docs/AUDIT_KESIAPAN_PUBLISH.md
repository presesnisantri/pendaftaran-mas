# Audit Kesiapan Publish — Aplikasi Pendaftaran MAS Ke XIII

Tanggal audit: 19 Desember 2026  
Status umum: **Belum siap langsung publish** — selesaikan **3 syarat wajib (Kritis)** dan sangat disarankan membereskan bug data/keamanan (**Tinggi**) terlebih dahulu.

> Audit bersifat *read-only*. Belum ada perbaikan kode yang diterapkan dari daftar di bawah.

---

## Ringkasan Pengecekan
- `npm run typecheck`: **PASS**
- `npm audit --omit=dev`: **1 High** (`xlsx@0.18.5`, risiko nyata rendah — lihat #16)
- Kebersihan kode (`src/` & `worker/`): Tidak ada `console.log`, `console.error`, `console.warn`, `TODO`, `FIXME`, atau `HACK`.
- Git: Folder proyek belum menjadi repository Git (belum ada riwayat versi/rollback).
- `.gitignore`: Sudah mengecualikan `.dev.vars`, `.dev.vars.*`, `.env`, `.env.*`, `dist/`, `.wrangler/`, `node_modules/`.

---

## 1. KRITIS (Blocker Publish — Wajib Selesai Sebelum Go-Live)

- [x] **1. ID database D1 masih placeholder**
  - File: `wrangler.jsonc:14`
  - Status: Sudah dibuat (`mas-pendaftaran-db`, ID `3c633797-d79b-4ca5-9541-1823447d5bd2`), `wrangler.jsonc` diperbarui, dan migrasi `0001`–`0005` sudah diterapkan ke D1 remote (`d1_migrations` tersinkron).

- [ ] **2. Redeploy Google Apps Script (sekalian setelah perbaiki bug #4)**
  - File: `docs/google-apps-script.gs:40-42, 78-118, 144-167`
  - Masalah: `action: "download"` dan pembersihan folder kosong belum aktif di deployment live sampai dibuat versi baru (**Save → Deploy → Manage deployments → Edit → New version → Deploy**).
  - Pastikan `UPLOAD_SECRET` dan `ROOT_FOLDER_ID` sudah benar di *Script Properties*.

- [ ] **3. Set Secret Produksi Cloudflare Worker**
  - File: `worker/types.ts:1-7`, `worker/lib/auth.ts:103`, `worker/routes/admin.ts:51-57`
  - Masalah: Isi `.dev.vars` lokal tidak ikut naik saat `wrangler deploy`.
  - Tindakan: Jalankan `npx wrangler secret put <NAMA_SECRET>` untuk:
    - `SESSION_SECRET` (minimal 32 karakter acak)
    - `GDRIVE_WEBHOOK_URL`
    - `GDRIVE_SECRET`
    - `ADMIN_SETUP_KEY` (minimal 12 karakter)

---

## 2. TINGGI (Bug Data & Risiko Keamanan)

- [x] **4. Bug folder & race condition di Google Apps Script**
  - File: `docs/google-apps-script.gs`
  - Status: Sudah diperbaiki — `handleUpload` memakai `LockService.getScriptLock()` (di sekitar pembuatan folder hingga `createFile`) dan `getOrCreateSubFolder` mengecek `!folder.isTrashed()`. *Jangan lupa redeploy versi baru (#2).*

- [x] **5. Preview Naskah PDF di Dashboard terblokir browser**
  - File: `worker/lib/security.ts`, `src/pages/AdminDashboardPage.tsx`
  - Status: Sudah diperbaiki — `X-Frame-Options: SAMEORIGIN` khusus `/api/admin/files/:fileId` mode inline PDF; file non-PDF (`.doc`/`.docx`) menampilkan tombol "Unduh Naskah" saja tanpa `<iframe>`.

- [x] **6. Data pendaftaran "yatim" (0 anggota) di D1 saat batch anggota gagal**
  - File: `worker/routes/public.ts`
  - Status: Sudah diperbaiki — `pendaftaranId` disimpan di luar `try` dan baris `pendaftaran` ikut dihapus pada blok `catch` bila sempat ter-insert.

- [x] **7. Race condition batas kuota per daerah (`batas_daerah`)**
  - File: `worker/routes/public.ts`
  - Status: Sudah diperbaiki — pengecekan ulang kuota dilakukan secara atomik menggunakan `INSERT INTO ... SELECT ... WHERE (SELECT COUNT(*) ...) < ?`. Jika `changes === 0`, file Drive di-rollback dan dikembalikan `409 Conflict`.

- [ ] **8. Endpoint publik belum memiliki Rate Limit / proteksi bot**
  - File: `worker/routes/public.ts:179, 489`
  - Masalah: Rate limit baru ada di `/api/admin/login`. `POST /api/public/register` menerima upload multi-file besar tanpa rate limit atau Cloudflare Turnstile.
  - Solusi: Pasang Cloudflare WAF Rate Limiting Rule dan/atau Turnstile di endpoint pendaftaran.

- [x] **9. File KTS/KK di Google Drive masih diset `ANYONE_WITH_LINK` + `VIEW`**
  - File: `docs/google-apps-script.gs`
  - Status: Sudah diperbaiki — `file.setSharing(...)` dihapus sehingga file baru tetap privat dan hanya diakses via proxy `/api/admin/files/:fileId`. *Perlu redeploy versi baru (#2).*

---

## 3. SEDANG (Akurasi, Performa, & Operasional)

- [x] **10. Bug filter Daerah pada Ekspor Excel**
  - File: `worker/routes/admin.ts`
  - Status: Sudah diperbaiki — filter memakai `p.daerah = ?`.

- [x] **11. Risiko DoS lockout akun admin lewat rate limit `user:${username}`**
  - File: `worker/routes/admin.ts`
  - Status: Sudah diperbaiki — kunci rate limit diubah menjadi kombinasi `ip_user:${ip}:${username}`.

- [x] **12. Urutan `/bootstrap` bisa mengunci setup jika `SESSION_SECRET` belum valid**
  - File: `worker/routes/admin.ts`
  - Status: Sudah diperbaiki — validasi `SESSION_SECRET` (>= 32 karakter) dilakukan sebelum `INSERT INTO admins`.

- [ ] **13. Link download di file Excel membutuhkan sesi login `/admin`**
  - File: `worker/routes/admin.ts:605-609`
  - Masalah: Link `${origin}/api/admin/files/${id}?mode=download` akan mengembalikan `401` jika diklik dari Excel desktop atau dikirim ke juri yang tidak login `/admin`.

- [x] **14. `Cache-Control: private, max-age=300` pada proxy berkas tertimpa `no-store`**
  - File: `worker/lib/security.ts`
  - Status: Sudah diperbaiki — middleware mempertahankan header `Cache-Control` khusus response sukses dari `/api/admin/files/*`.

- [ ] **15. Daftar pendaftaran admin dibatasi `LIMIT 300` tanpa pagination**
  - File: `worker/routes/admin.ts:386`

- [ ] **16. `xlsx@0.18.5` tercatat 1 High di `npm audit` (no fix di npm)**
  - File: `package.json:29`
  - Catatan: Risiko nyata **rendah** karena hanya dipakai untuk *write/export* data D1 yang sudah disanitasi (bukan parsing file upload user). Jadwalkan migrasi ke alternatif terawat (mis. `exceljs`).

- [ ] **17. Validasi `.docx` hanya mengecek magic bytes ZIP (`PK\x03\x04`)**
  - File: `worker/lib/security.ts:235-248`

- [x] **18. Belum menggunakan Git**
  - Status: Sudah diinisialisasi (`git init` + commit backup awal `87beb73`).

- [ ] **19. Catatan minor lainnya**
  - Upload file di `worker/routes/public.ts:383-422` masih sekuensial (bukan paralel).
  - `deleteFromGDrive` di `worker/lib/gdrive.ts:96-112` menelan error diam-diam.
  - Pesan error internal masih diteruskan ke klien pada catch block (`worker/routes/public.ts:479-485`, `worker/routes/admin.ts:517-520`).
  - `index.html:7` memakai `user-scalable=no` & `maximum-scale=1.0` (aksesibilitas).
  - Belum ada validasi header `Origin` & `c.req.formData()` belum dibungkus `try/catch`.
  - `min_anggota` saat ini dipaksa `1` di backend & frontend (sesuai permintaan sebelumnya: tanpa batas minimal).

---

## 4. RENDAH (Polish & Maintenance)

- [ ] **20.** Warning `next-themes` React 19 `<script>` di dev console (`src/main.tsx:9`) — sengaja dibiarkan.
- [ ] **21.** `PUT /api/admin/cabang/:id` & `PATCH /api/admin/pendaftaran/:id` tidak mengecek `res.meta.changes === 0` (`worker/routes/admin.ts:297-325, 435-441`).
- [ ] **22.** `createImageBitmap(file)` tanpa `try/catch` (`src/lib/image-compress.ts:19`, `src/pages/RegisterPage.tsx:345-364`).
- [ ] **23.** Bukti pendaftaran `/bukti/:kode` belum menampilkan `daerah`, `kategori_pilihan`, atau `peran` anggota (`worker/routes/public.ts:503-555`, `src/pages/ProofPage.tsx:10-26`).
- [ ] **24.** Dead code: `driveImageThumbUrl`, `drivePreviewIframeUrl` (`src/lib/api.ts:140-148`) dan `escapeCsvCell` (`worker/lib/security.ts:135-140`).
- [ ] **25.** Belum ada UI ganti/reset password atau kelola akun admin.
- [ ] **26.** Belum ada halaman 404 khusus SPA (`src/App.tsx:70`).

---

## Kekuatan yang Sudah Baik
- Password admin memakai PBKDF2 SHA-256 (100.000 iterasi) + salt acak + *constant-time compare* (`worker/lib/auth.ts:52-100`).
- Cookie session HMAC-SHA256 `HttpOnly`, `SameSite=Strict`, `Secure` (saat HTTPS), TTL 8 jam (`worker/lib/auth.ts:162-174`).
- Semua query D1 memakai *parameterized query*.
- Validasi *magic bytes* gambar (`JPG/PNG/WebP`) dan naskah (`PDF/DOC/DOCX`).
- Sanitasi Formula Injection pada ekspor Excel (`worker/routes/admin.ts:523-529`).
- Endpoint bukti publik melakukan masking NIS dan tidak membocorkan URL KTS/KK.
- Global error handler tidak membocorkan stack trace (`worker/index.ts:18-21`).

---

## Rencana Lanjut Besok (Urutan Disarankan)
1. **Backup / `git init`** sebelum mulai mengedit.
2. **Perbaikan kode prioritas tinggi (satu batch):**
   - `docs/google-apps-script.gs` (#4 lock + cek `!isTrashed()`, opsional #9 hapus sharing publik)
   - `worker/lib/security.ts` (#5 `X-Frame-Options: SAMEORIGIN` & #14 pertahankan `Cache-Control` khusus `/api/admin/files/*`)
   - `worker/routes/public.ts` (#6 rollback data yatim + #7 kuota atomik)
   - `worker/routes/admin.ts` (#10 filter `p.daerah = ?`, #11 rate limit `ip+username`, #12 validasi `SESSION_SECRET` sebelum insert bootstrap)
3. **Konfigurasi produksi:** isi `database_id` D1 di `wrangler.jsonc`, jalankan migrasi `0001`–`0005`, set 4 secret di Cloudflare Worker.
4. **Redeploy Google Apps Script** sebagai versi baru.
5. **Deploy & smoke test:** cek `/api/health`, daftar 1 data uji (KTS + KK + PDF), cek preview & unduh di `/admin`, cek ekspor Excel filter asrama, lalu hapus data uji dan pastikan folder kosong ikut ter-trash.
