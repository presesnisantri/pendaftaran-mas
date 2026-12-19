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

- [ ] **1. ID database D1 masih placeholder**
  - File: `wrangler.jsonc:14`
  - Masalah: `"database_id": "00000000-0000-0000-0000-000000000000"`
  - Tindakan: Buat database D1 produksi, ganti `database_id` dengan ID asli, lalu jalankan migrasi `0001`–`0005` (`npm run db:migrate:remote`).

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

- [ ] **4. Bug folder & race condition di Google Apps Script**
  - File: `docs/google-apps-script.gs:50-99, 177-183`
  - Masalah:
    - `handleUpload` tidak memakai `LockService.getScriptLock()`, sehingga upload bersamaan bisa membuat folder ganda atau bentrok dengan `cleanupEmptyFolders`.
    - `getOrCreateSubFolder` tidak mengecek `!folder.isTrashed()`, sehingga pendaftar baru berisiko mengunggah file ke folder yang berada di Sampah (Trash).
  - Solusi: Cek `!f.isTrashed()` di dalam loop `while (folders.hasNext())` dan pakai `LockService` pada pembuatan folder di `handleUpload`.

- [ ] **5. Preview Naskah PDF di Dashboard terblokir browser**
  - File: `worker/lib/security.ts:13`, `src/pages/AdminDashboardPage.tsx:1434-1438`
  - Masalah: `X-Frame-Options: DENY` diterapkan ke semua `/api/*`, memblokir `<iframe src="/api/admin/files/:id?mode=inline">`. File `.doc`/`.docx` juga memang tidak bisa dirender langsung di `<iframe>`.
  - Solusi: Set `X-Frame-Options: SAMEORIGIN` khusus `/api/admin/files/:fileId` saat `mode=inline` dan bertipe PDF; untuk `.doc`/`.docx` tampilkan tombol "Unduh Naskah" saja.

- [ ] **6. Data pendaftaran "yatim" (0 anggota) di D1 saat batch anggota gagal**
  - File: `worker/routes/public.ts:424-486`
  - Masalah: `INSERT INTO pendaftaran` dilakukan terpisah sebelum `DB.batch(memberStatements)`. Blok `catch` hanya menghapus file Drive, tidak menghapus baris `pendaftaran`.
  - Solusi: Simpan `pendaftaranId` di luar `try` dan jalankan `DELETE FROM pendaftaran WHERE id = ?` di `catch` bila sempat ter-insert.

- [ ] **7. Race condition batas kuota per daerah (`batas_daerah`)**
  - File: `worker/routes/public.ts:226-243, 424-445`
  - Masalah: `SELECT COUNT(*)` dicek sebelum upload ke Google Drive (yang bisa memakan beberapa detik), lalu `INSERT` dilakukan tanpa pengecekan ulang atomik.
  - Solusi: Cek ulang kuota secara atomik saat `INSERT` (atau rollback jika setelah `INSERT` melebihi `batas_daerah`).

- [ ] **8. Endpoint publik belum memiliki Rate Limit / proteksi bot**
  - File: `worker/routes/public.ts:179, 489`
  - Masalah: Rate limit baru ada di `/api/admin/login`. `POST /api/public/register` menerima upload multi-file besar tanpa rate limit atau Cloudflare Turnstile.
  - Solusi: Pasang Cloudflare WAF Rate Limiting Rule dan/atau Turnstile di endpoint pendaftaran.

- [ ] **9. File KTS/KK di Google Drive masih diset `ANYONE_WITH_LINK` + `VIEW`**
  - File: `docs/google-apps-script.gs:66`
  - Masalah: Dokumen sensitif bisa dibuka siapa saja jika `fileId` bocor.
  - Solusi: Karena dashboard admin sudah memakai proxy `/api/admin/files/:fileId`, izin publik ini bisa dihapus agar file privat.

---

## 3. SEDANG (Akurasi, Performa, & Operasional)

- [ ] **10. Bug filter Daerah pada Ekspor Excel**
  - File: `worker/routes/admin.ts:544-549` vs `worker/lib/security.ts:113-121`
  - Masalah: Filter hanya mencocokkan `UPPER(TRIM(a.asrama)) = ?`, `A-%`, atau `A %`. Format yang lolos validasi seperti `A01`, `A.1`, `A/1` tidak ikut ter-export.
  - Solusi: Gunakan filter langsung pada kolom `p.daerah = ?`.

- [ ] **11. Risiko DoS lockout akun admin lewat rate limit `user:${username}`**
  - File: `worker/routes/admin.ts:104-138`
  - Masalah: 5 percobaan salah mengunci `username` secara global selama 15 menit dari IP mana saja.
  - Solusi: Kunci berdasarkan kombinasi `ip+username`, bukan `username` global.

- [ ] **12. Urutan `/bootstrap` bisa mengunci setup jika `SESSION_SECRET` belum valid**
  - File: `worker/routes/admin.ts:81-91`
  - Masalah: `INSERT INTO admins` berjalan sebelum `createSessionToken(..., c.env.SESSION_SECRET)`. Jika secret kosong / `< 32` karakter, akun admin sudah tersimpan tapi setup gagal `500`, lalu percobaan berikutnya ditolak `403`.
  - Solusi: Validasi `SESSION_SECRET` sebelum `INSERT INTO admins`.

- [ ] **13. Link download di file Excel membutuhkan sesi login `/admin`**
  - File: `worker/routes/admin.ts:605-609`
  - Masalah: Link `${origin}/api/admin/files/${id}?mode=download` akan mengembalikan `401` jika diklik dari Excel desktop atau dikirim ke juri yang tidak login `/admin`.

- [ ] **14. `Cache-Control: private, max-age=300` pada proxy berkas tertimpa `no-store`**
  - File: `worker/routes/admin.ts:513` vs `worker/lib/security.ts:17-20`
  - Masalah: Middleware selalu menimpa `Cache-Control` menjadi `no-store` di semua `/api/admin/*`, membuat thumbnail KTS/KK selalu diambil ulang dari Google Apps Script.

- [ ] **15. Daftar pendaftaran admin dibatasi `LIMIT 300` tanpa pagination**
  - File: `worker/routes/admin.ts:386`

- [ ] **16. `xlsx@0.18.5` tercatat 1 High di `npm audit` (no fix di npm)**
  - File: `package.json:29`
  - Catatan: Risiko nyata **rendah** karena hanya dipakai untuk *write/export* data D1 yang sudah disanitasi (bukan parsing file upload user). Jadwalkan migrasi ke alternatif terawat (mis. `exceljs`).

- [ ] **17. Validasi `.docx` hanya mengecek magic bytes ZIP (`PK\x03\x04`)**
  - File: `worker/lib/security.ts:235-248`

- [ ] **18. Belum menggunakan Git**
  - Tindakan: Jalankan `git init` dan buat commit backup sebelum melakukan perubahan/deploy.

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
