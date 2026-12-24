import { Hono } from "hono";
import * as XLSX from "xlsx-js-style";
import type { CabangLomba, Env, Variables } from "../types";
import {
  clearAdminSessionCookie,
  constantTimeStringEqual,
  createSessionToken,
  hashPassword,
  requireAdmin,
  setAdminSessionCookie,
  verifyPassword,
} from "../lib/auth";
import {
  checkRateLimit,
  cleanDaerahCode,
  cleanText,
  clearFailedAttempts,
  formatOpsiText,
  normalizeKategoriPeserta,
  parseDaerahList,
  recordFailedAttempt,
  toSlug,
} from "../lib/security";
import { deleteFromGDrive, downloadFromGDrive } from "../lib/gdrive";
import { fetchSantri, isSamePersonName } from "../lib/santri";
import {
  applyRegistrationUpdate,
  generateRevisionToken,
  RegistrationUpdateError,
} from "../lib/registration-update";
import {
  buildAsramaRecapPath,
  deriveAsramaToken,
  formatAsramaLabel,
  generateAsramaNonce,
  hashAsramaToken,
} from "../lib/asrama-link";

export const adminRoutes = new Hono<{ Bindings: Env; Variables: Variables }>();

function getClientIp(c: { req: { header: (name: string) => string | undefined } }): string {
  return (
    c.req.header("cf-connecting-ip") ||
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

adminRoutes.get("/bootstrap-status", async (c) => {
  const row = await c.env.DB.prepare("SELECT COUNT(*) AS total FROM admins").first<{
    total: number;
  }>();
  return c.json({ ok: true, hasAdmin: (row?.total ?? 0) > 0 });
});

adminRoutes.post("/bootstrap", async (c) => {
  const existing = await c.env.DB.prepare("SELECT COUNT(*) AS total FROM admins").first<{
    total: number;
  }>();
  if ((existing?.total ?? 0) > 0) {
    return c.json({ ok: false, error: "Admin sudah terdaftar. Gunakan halaman login." }, 403);
  }

  const setupKey = c.env.ADMIN_SETUP_KEY?.trim();
  if (!setupKey || setupKey.length < 12) {
    return c.json(
      { ok: false, error: "ADMIN_SETUP_KEY belum dikonfigurasi pada secret server." },
      503
    );
  }

  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const providedKey = cleanText(body?.setupKey, 128);
  const username = cleanText(body?.username, 32).toLowerCase();
  const nama = cleanText(body?.nama, 80);
  const password = typeof body?.password === "string" ? body.password : "";

  if (!constantTimeStringEqual(providedKey, setupKey)) {
    return c.json({ ok: false, error: "Kunci setup admin tidak valid." }, 403);
  }
  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
    return c.json(
      { ok: false, error: "Username harus 3-32 karakter (huruf kecil, angka, ., _, -)." },
      400
    );
  }
  if (nama.length < 2) {
    return c.json({ ok: false, error: "Nama admin wajib diisi." }, 400);
  }
  if (password.length < 8) {
    return c.json({ ok: false, error: "Password minimal 8 karakter." }, 400);
  }

  const sessionSecret = c.env.SESSION_SECRET;
  if (!sessionSecret || sessionSecret.length < 32) {
    return c.json(
      { ok: false, error: "SESSION_SECRET belum dikonfigurasi atau kurang dari 32 karakter." },
      503
    );
  }

  const passwordHash = await hashPassword(password);
  const inserted = await c.env.DB.prepare(
    "INSERT INTO admins (username, password_hash, nama) VALUES (?, ?, ?)"
  )
    .bind(username, passwordHash, nama)
    .run();

  const token = await createSessionToken(
    { sub: Number(inserted.meta.last_row_id), username, nama },
    sessionSecret
  );
  const isHttps = new URL(c.req.url).protocol === "https:";
  setAdminSessionCookie(c, token, isHttps);

  return c.json({ ok: true, admin: { username, nama } }, 201);
});

adminRoutes.post("/login", async (c) => {
  const ip = getClientIp(c);
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const username = cleanText(body?.username, 32).toLowerCase();
  const password = typeof body?.password === "string" ? body.password : "";

  const ipKey = `ip:${ip}`;
  const userKey = `ip_user:${ip}:${username || "unknown"}`;

  const [ipLimit, userLimit] = await Promise.all([
    checkRateLimit(c.env.DB, ipKey),
    checkRateLimit(c.env.DB, userKey),
  ]);

  if (!ipLimit.allowed || !userLimit.allowed) {
    const retryAfter = Math.max(ipLimit.retryAfterSec, userLimit.retryAfterSec);
    return c.json(
      {
        ok: false,
        error: `Terlalu banyak percobaan login. Coba lagi dalam ${Math.ceil(retryAfter / 60)} menit.`,
      },
      429
    );
  }

  if (!username || !password) {
    return c.json({ ok: false, error: "Username dan password wajib diisi." }, 400);
  }

  const admin = await c.env.DB.prepare(
    "SELECT id, username, password_hash, nama FROM admins WHERE username = ?"
  )
    .bind(username)
    .first<{ id: number; username: string; password_hash: string; nama: string }>();

  if (!admin || !(await verifyPassword(password, admin.password_hash))) {
    await Promise.all([
      recordFailedAttempt(c.env.DB, ipKey),
      recordFailedAttempt(c.env.DB, userKey),
    ]);
    return c.json({ ok: false, error: "Username atau password salah." }, 401);
  }

  await Promise.all([
    clearFailedAttempts(c.env.DB, ipKey),
    clearFailedAttempts(c.env.DB, userKey),
  ]);

  const token = await createSessionToken(
    { sub: admin.id, username: admin.username, nama: admin.nama },
    c.env.SESSION_SECRET
  );
  const isHttps = new URL(c.req.url).protocol === "https:";
  setAdminSessionCookie(c, token, isHttps);

  return c.json({
    ok: true,
    admin: { id: admin.id, username: admin.username, nama: admin.nama },
  });
});

adminRoutes.post("/logout", (c) => {
  clearAdminSessionCookie(c);
  return c.json({ ok: true });
});

// Semua endpoint di bawah wajib terautentikasi
adminRoutes.use("/*", requireAdmin);

adminRoutes.get("/me", (c) => {
  return c.json({ ok: true, admin: c.get("admin") });
});

adminRoutes.get("/stats", async (c) => {
  const [totalReg, totalPeserta, statusRows, perCabang, perDaerah, perDaerahCabang] =
    await Promise.all([
      c.env.DB.prepare("SELECT COUNT(*) AS total FROM pendaftaran").first<{ total: number }>(),
      c.env.DB.prepare("SELECT COUNT(*) AS total FROM peserta_anggota").first<{ total: number }>(),
      c.env.DB.prepare(
        "SELECT status, COUNT(*) AS total FROM pendaftaran GROUP BY status"
      ).all<{ status: string; total: number }>(),
      c.env.DB.prepare(
        `SELECT c.id, c.nama, c.kategori, c.wajib_kk, c.wajib_naskah,
                COUNT(p.id) AS total_pendaftaran
         FROM cabang_lomba c
         LEFT JOIN pendaftaran p ON p.cabang_id = c.id
         GROUP BY c.id
         ORDER BY c.id ASC`
      ).all<{
        id: number;
        nama: string;
        kategori: string;
        wajib_kk: number;
        wajib_naskah: number;
        total_pendaftaran: number;
      }>(),
      c.env.DB.prepare(
        "SELECT daerah, COUNT(*) AS total_pendaftaran FROM pendaftaran GROUP BY daerah ORDER BY daerah ASC"
      ).all<{ daerah: string; total_pendaftaran: number }>(),
      c.env.DB.prepare(
        "SELECT daerah, cabang_id, COUNT(*) AS total FROM pendaftaran GROUP BY daerah, cabang_id"
      ).all<{ daerah: string; cabang_id: number; total: number }>(),
    ]);

  return c.json({
    ok: true,
    stats: {
      total_pendaftaran: totalReg?.total ?? 0,
      total_peserta: totalPeserta?.total ?? 0,
      status_counts: statusRows.results,
      per_cabang: perCabang.results,
      per_daerah: perDaerah.results,
      per_daerah_cabang: perDaerahCabang.results,
    },
  });
});

// CRUD Cabang Lomba
adminRoutes.get("/cabang", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM cabang_lomba ORDER BY id ASC"
  ).all<CabangLomba>();
  return c.json({ ok: true, cabang: results });
});

adminRoutes.post("/cabang", async (c) => {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const nama = cleanText(body?.nama, 80);
  const kategori = body?.kategori === "tim" ? "tim" : "individu";
  const kategoriPeserta = normalizeKategoriPeserta(body?.kategori_peserta);
  const kategoriOpsi = formatOpsiText(body?.kategori_opsi);
  const peranAnggotaOpsi = kategori === "tim" ? formatOpsiText(body?.peran_anggota_opsi) : "";
  const minAnggota = 1;
  const maxAnggota =
    kategori === "individu" ? 1 : Math.max(1, Math.min(20, Number(body?.max_anggota) || 3));
  const namaTimAktif = kategori === "tim" && body?.nama_tim_aktif !== false && body?.nama_tim_aktif !== 0 ? 1 : 0;
  const wajibKk = body?.wajib_kk ? 1 : 0;
  const wajibNaskah = body?.wajib_naskah ? 1 : 0;
  const rawBatas = Number(body?.batas_daerah);
  const batasDaerah = Number.isFinite(rawBatas) ? Math.max(0, Math.min(100, Math.floor(rawBatas))) : 1;
  const aktif = body?.aktif === false ? 0 : 1;
  const deskripsi = cleanText(body?.deskripsi, 250);

  if (nama.length < 2) {
    return c.json({ ok: false, error: "Nama cabang lomba minimal 2 karakter." }, 400);
  }

  const slug = toSlug(cleanText(body?.slug, 60) || nama);
  if (!slug) {
    return c.json({ ok: false, error: "Slug cabang tidak valid." }, 400);
  }

  try {
    const res = await c.env.DB.prepare(
      `INSERT INTO cabang_lomba
       (nama, slug, kategori, kategori_peserta, kategori_opsi, peran_anggota_opsi, min_anggota, max_anggota, nama_tim_aktif, wajib_kk, wajib_naskah, batas_daerah, aktif, deskripsi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        nama,
        slug,
        kategori,
        kategoriPeserta,
        kategoriOpsi,
        peranAnggotaOpsi,
        minAnggota,
        maxAnggota,
        namaTimAktif,
        wajibKk,
        wajibNaskah,
        batasDaerah,
        aktif,
        deskripsi
      )
      .run();
    return c.json({ ok: true, id: res.meta.last_row_id }, 201);
  } catch {
    return c.json({ ok: false, error: "Nama atau slug cabang lomba sudah digunakan." }, 409);
  }
});

adminRoutes.put("/cabang/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ ok: false, error: "ID cabang tidak valid." }, 400);
  }

  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const nama = cleanText(body?.nama, 80);
  const kategori = body?.kategori === "tim" ? "tim" : "individu";
  const kategoriPeserta = normalizeKategoriPeserta(body?.kategori_peserta);
  const kategoriOpsi = formatOpsiText(body?.kategori_opsi);
  const peranAnggotaOpsi = kategori === "tim" ? formatOpsiText(body?.peran_anggota_opsi) : "";
  const minAnggota = 1;
  const maxAnggota =
    kategori === "individu" ? 1 : Math.max(1, Math.min(20, Number(body?.max_anggota) || 3));
  const namaTimAktif = kategori === "tim" && body?.nama_tim_aktif !== false && body?.nama_tim_aktif !== 0 ? 1 : 0;
  const wajibKk = body?.wajib_kk ? 1 : 0;
  const wajibNaskah = body?.wajib_naskah ? 1 : 0;
  const rawBatas = Number(body?.batas_daerah);
  const batasDaerah = Number.isFinite(rawBatas) ? Math.max(0, Math.min(100, Math.floor(rawBatas))) : 1;
  const aktif = body?.aktif ? 1 : 0;
  const deskripsi = cleanText(body?.deskripsi, 250);

  if (nama.length < 2) {
    return c.json({ ok: false, error: "Nama cabang lomba minimal 2 karakter." }, 400);
  }

  try {
    await c.env.DB.prepare(
      `UPDATE cabang_lomba
       SET nama = ?, kategori = ?, kategori_peserta = ?, kategori_opsi = ?, peran_anggota_opsi = ?, min_anggota = ?, max_anggota = ?,
           nama_tim_aktif = ?, wajib_kk = ?, wajib_naskah = ?, batas_daerah = ?, aktif = ?, deskripsi = ?
       WHERE id = ?`
    )
      .bind(
        nama,
        kategori,
        kategoriPeserta,
        kategoriOpsi,
        peranAnggotaOpsi,
        minAnggota,
        maxAnggota,
        namaTimAktif,
        wajibKk,
        wajibNaskah,
        batasDaerah,
        aktif,
        deskripsi,
        id
      )
      .run();
    return c.json({ ok: true });
  } catch {
    return c.json({ ok: false, error: "Gagal memperbarui cabang lomba (nama mungkin duplikat)." }, 409);
  }
});

adminRoutes.delete("/cabang/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ ok: false, error: "ID cabang tidak valid." }, 400);
  }

  const used = await c.env.DB.prepare(
    "SELECT COUNT(*) AS total FROM pendaftaran WHERE cabang_id = ?"
  )
    .bind(id)
    .first<{ total: number }>();

  if ((used?.total ?? 0) > 0) {
    return c.json(
      {
        ok: false,
        error: "Cabang lomba tidak dapat dihapus karena sudah memiliki pendaftar. Nonaktifkan saja.",
      },
      409
    );
  }

  await c.env.DB.prepare("DELETE FROM cabang_lomba WHERE id = ?").bind(id).run();
  return c.json({ ok: true });
});

// Daftar & Detail Pendaftaran
adminRoutes.get("/pendaftaran", async (c) => {
  const cabangId = Number(c.req.query("cabang_id") || 0);
  const status = cleanText(c.req.query("status") || "", 20);
  const q = cleanText(c.req.query("q") || "", 60);
  const rawDaerah = cleanDaerahCode(c.req.query("daerah"));

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (rawDaerah) {
    const daerahRow = await c.env.DB.prepare(
      "SELECT value FROM app_settings WHERE key = 'daerah_list'"
    ).first<{ value: string }>();
    const daerahList = parseDaerahList(daerahRow?.value);
    if (daerahList.includes(rawDaerah)) {
      conditions.push("p.daerah = ?");
      params.push(rawDaerah);
    }
  }
  if (cabangId > 0) {
    conditions.push("p.cabang_id = ?");
    params.push(cabangId);
  }
  if (["terdaftar", "terverifikasi", "ditolak"].includes(status)) {
    conditions.push("p.status = ?");
    params.push(status);
  } else if (status === "menunggu_revisi") {
    conditions.push("p.revisi_token_hash IS NOT NULL AND p.revisi_expires_at > ?");
    params.push(Date.now());
  }
  if (q) {
    conditions.push(
      `(p.kode_pendaftaran LIKE ? OR p.nama_utama LIKE ? OR p.nis_utama LIKE ? OR p.asrama_utama LIKE ? OR COALESCE(p.nama_tim, '') LIKE ?)`
    );
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }

  const rawPage = Number(c.req.query("page") || 1);
  const rawLimit = Number(c.req.query("limit") || 50);
  const limit = Number.isInteger(rawLimit) ? Math.min(200, Math.max(10, rawLimit)) : 50;
  const requestedPage = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const countRow = await c.env.DB.prepare(
    `SELECT COUNT(*) AS total FROM pendaftaran p ${whereSql}`
  )
    .bind(...params)
    .first<{ total: number }>();

  const total = Number(countRow?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * limit;

  const sql = `
    SELECT p.id, p.kode_pendaftaran, p.daerah, p.cabang_id, p.kategori_pilihan, p.nama_tim,
           p.nama_utama, p.asrama_utama, p.nis_utama,
           p.kk_file_id, p.kk_drive_url, p.naskah_file_id, p.naskah_drive_url, p.naskah_nama_file,
           p.status, p.catatan_admin, p.created_at, p.updated_at,
           p.revisi_expires_at, p.revisi_catatan,
           c.nama AS cabang_nama, c.kategori, c.kategori_peserta, c.wajib_kk, c.wajib_naskah,
           (SELECT COUNT(*) FROM peserta_anggota a WHERE a.pendaftaran_id = p.id) AS jumlah_anggota
    FROM pendaftaran p
    JOIN cabang_lomba c ON c.id = p.cabang_id
    ${whereSql}
    ORDER BY p.created_at DESC, p.id DESC
    LIMIT ? OFFSET ?
  `;

  const { results } = await c.env.DB.prepare(sql).bind(...params, limit, offset).all();
  return c.json({
    ok: true,
    pendaftaran: results,
    pagination: {
      page,
      limit,
      total,
      total_pages: totalPages,
    },
  });
});

adminRoutes.get("/pendaftaran/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ ok: false, error: "ID pendaftaran tidak valid." }, 400);
  }

  const row = await c.env.DB.prepare(
    `SELECT p.id, p.kode_pendaftaran, p.daerah, p.cabang_id, p.kategori_pilihan, p.nama_tim,
            p.nama_utama, p.asrama_utama, p.nis_utama,
            p.kk_file_id, p.kk_drive_url, p.naskah_file_id, p.naskah_drive_url, p.naskah_nama_file,
            p.status, p.catatan_admin, p.created_at, p.updated_at,
            p.revisi_expires_at, p.revisi_catatan,
            c.nama AS cabang_nama, c.slug, c.kategori, c.kategori_peserta,
            c.kategori_opsi, c.peran_anggota_opsi, c.nama_tim_aktif, c.batas_daerah,
            c.wajib_kk, c.wajib_naskah
     FROM pendaftaran p
     JOIN cabang_lomba c ON c.id = p.cabang_id
     WHERE p.id = ?`
  )
    .bind(id)
    .first();

  if (!row) {
    return c.json({ ok: false, error: "Data pendaftaran tidak ditemukan." }, 404);
  }

  const { results: anggota } = await c.env.DB.prepare(
    "SELECT * FROM peserta_anggota WHERE pendaftaran_id = ? ORDER BY urutan ASC"
  )
    .bind(id)
    .all();

  return c.json({ ok: true, pendaftaran: row, anggota });
});

adminRoutes.put("/pendaftaran/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ ok: false, error: "ID pendaftaran tidak valid." }, 400);
  }

  let formData: FormData;
  try {
    formData = await c.req.formData();
  } catch {
    return c.json({ ok: false, error: "Payload harus berupa multipart/form-data." }, 400);
  }

  try {
    const result = await applyRegistrationUpdate(c.env, {
      pendaftaranId: id,
      formData,
      mode: "admin",
    });
    return c.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof RegistrationUpdateError) {
      return c.json({ ok: false, error: err.message }, err.status as 400 | 404 | 409 | 410 | 500);
    }
    return c.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memperbarui pendaftaran." },
      500
    );
  }
});

adminRoutes.post("/pendaftaran/:id/revisi-link", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ ok: false, error: "ID pendaftaran tidak valid." }, 400);
  }

  const row = await c.env.DB.prepare(
    `SELECT p.id, p.kode_pendaftaran, c.slug
     FROM pendaftaran p
     JOIN cabang_lomba c ON c.id = p.cabang_id
     WHERE p.id = ?`
  )
    .bind(id)
    .first<{ id: number; kode_pendaftaran: string; slug: string }>();

  if (!row) {
    return c.json({ ok: false, error: "Data pendaftaran tidak ditemukan." }, 404);
  }

  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const rawHours = Number(body?.expires_hours);
  const expiresHours = Number.isFinite(rawHours)
    ? Math.max(1, Math.min(168, Math.floor(rawHours)))
    : 24;
  const catatan = cleanText(body?.catatan, 300);

  const { token, tokenHash } = await generateRevisionToken();
  const expiresAt = Date.now() + expiresHours * 60 * 60 * 1000;

  await c.env.DB.prepare(
    `UPDATE pendaftaran
     SET revisi_token_hash = ?, revisi_expires_at = ?, revisi_catatan = ?
     WHERE id = ?`
  )
    .bind(tokenHash, expiresAt, catatan, id)
    .run();

  const slug = row.slug || "lomba";
  const url = `/revisi/${slug}/${token}`;

  return c.json({
    ok: true,
    token,
    url,
    expires_at: expiresAt,
    expires_hours: expiresHours,
    catatan,
  });
});

adminRoutes.delete("/pendaftaran/:id/revisi-link", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ ok: false, error: "ID pendaftaran tidak valid." }, 400);
  }

  await c.env.DB.prepare(
    `UPDATE pendaftaran
     SET revisi_token_hash = NULL, revisi_expires_at = NULL, revisi_catatan = ''
     WHERE id = ?`
  )
    .bind(id)
    .run();

  return c.json({ ok: true });
});

adminRoutes.get("/asrama-links/:daerah", async (c) => {
  const rawDaerah = decodeURIComponent(c.req.param("daerah") || "");
  const daerah = cleanDaerahCode(rawDaerah);
  if (!daerah) {
    return c.json({ ok: false, error: "Kode asrama tidak valid." }, 400);
  }

  const label = formatAsramaLabel(daerah);
  const row = await c.env.DB.prepare(
    `SELECT daerah, token_nonce, created_at
     FROM asrama_links
     WHERE daerah = ?`
  )
    .bind(daerah)
    .first<{ daerah: string; token_nonce: string; created_at: string }>();

  if (!row) {
    return c.json({ ok: true, exists: false, daerah, label });
  }

  try {
    const token = await deriveAsramaToken(row.daerah, row.token_nonce, c.env.SESSION_SECRET);
    return c.json({
      ok: true,
      exists: true,
      daerah: row.daerah,
      label,
      url: buildAsramaRecapPath(row.daerah, token),
      created_at: row.created_at,
    });
  } catch (err) {
    return c.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal membuat URL link asrama." },
      500
    );
  }
});

adminRoutes.post("/asrama-links/:daerah", async (c) => {
  const rawDaerah = decodeURIComponent(c.req.param("daerah") || "");
  const daerah = cleanDaerahCode(rawDaerah);
  if (!daerah) {
    return c.json({ ok: false, error: "Kode asrama tidak valid." }, 400);
  }

  const settingsRow = await c.env.DB.prepare(
    "SELECT value FROM app_settings WHERE key = 'daerah_list'"
  ).first<{ value: string }>();
  const allowedList = parseDaerahList(settingsRow?.value);
  if (!allowedList.includes(daerah)) {
    return c.json({ ok: false, error: "Asrama tidak terdaftar di pengaturan." }, 404);
  }

  const label = formatAsramaLabel(daerah);
  const nonce = generateAsramaNonce();
  const createdAt = new Date().toISOString();

  try {
    const token = await deriveAsramaToken(daerah, nonce, c.env.SESSION_SECRET);
    const tokenHash = await hashAsramaToken(token);

    await c.env.DB.prepare(
      `INSERT INTO asrama_links (daerah, token_nonce, token_hash, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(daerah) DO UPDATE SET
         token_nonce = excluded.token_nonce,
         token_hash = excluded.token_hash,
         created_at = excluded.created_at`
    )
      .bind(daerah, nonce, tokenHash, createdAt)
      .run();

    return c.json({
      ok: true,
      exists: true,
      daerah,
      label,
      url: buildAsramaRecapPath(daerah, token),
      created_at: createdAt,
    });
  } catch (err) {
    return c.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal membuat link asrama." },
      500
    );
  }
});

adminRoutes.delete("/asrama-links/:daerah", async (c) => {
  const rawDaerah = decodeURIComponent(c.req.param("daerah") || "");
  const daerah = cleanDaerahCode(rawDaerah);
  if (!daerah) {
    return c.json({ ok: false, error: "Kode asrama tidak valid." }, 400);
  }

  await c.env.DB.prepare("DELETE FROM asrama_links WHERE daerah = ?").bind(daerah).run();
  return c.json({ ok: true });
});

adminRoutes.patch("/pendaftaran/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ ok: false, error: "ID pendaftaran tidak valid." }, 400);
  }

  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const status = cleanText(body?.status, 20);
  const catatan = cleanText(body?.catatan_admin, 300);

  if (!["terdaftar", "terverifikasi", "ditolak"].includes(status)) {
    return c.json({ ok: false, error: "Status verifikasi tidak valid." }, 400);
  }

  await c.env.DB.prepare(
    "UPDATE pendaftaran SET status = ?, catatan_admin = ? WHERE id = ?"
  )
    .bind(status, catatan, id)
    .run();

  return c.json({ ok: true });
});

adminRoutes.delete("/pendaftaran/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ ok: false, error: "ID pendaftaran tidak valid." }, 400);
  }

  const reg = await c.env.DB.prepare(
    "SELECT kk_file_id, naskah_file_id FROM pendaftaran WHERE id = ?"
  )
    .bind(id)
    .first<{ kk_file_id: string | null; naskah_file_id: string | null }>();

  if (!reg) {
    return c.json({ ok: false, error: "Data pendaftaran tidak ditemukan." }, 404);
  }

  const { results: anggota } = await c.env.DB.prepare(
    "SELECT kts_file_id FROM peserta_anggota WHERE pendaftaran_id = ?"
  )
    .bind(id)
    .all<{ kts_file_id: string }>();

  const fileIds: string[] = [];
  if (reg.kk_file_id) fileIds.push(reg.kk_file_id);
  if (reg.naskah_file_id) fileIds.push(reg.naskah_file_id);
  for (const a of anggota) {
    if (a.kts_file_id) fileIds.push(a.kts_file_id);
  }

  await c.env.DB.prepare("DELETE FROM pendaftaran WHERE id = ?").bind(id).run();
  await Promise.all(fileIds.map((fid) => deleteFromGDrive(c.env, fid)));

  return c.json({ ok: true });
});

// Proxy berkas peserta agar admin tidak perlu membuka Google Drive
adminRoutes.get("/files/:fileId", async (c) => {
  const fileId = cleanText(c.req.param("fileId"), 200);
  if (!fileId || !/^[A-Za-z0-9_-]{10,}$/.test(fileId)) {
    return c.json({ ok: false, error: "ID berkas tidak valid." }, 400);
  }

  const owned = await c.env.DB.prepare(
    `SELECT 1 AS ok FROM peserta_anggota WHERE kts_file_id = ?
     UNION ALL
     SELECT 1 AS ok FROM pendaftaran WHERE kk_file_id = ? OR naskah_file_id = ?
     LIMIT 1`
  )
    .bind(fileId, fileId, fileId)
    .first<{ ok: number }>();

  if (!owned) {
    return c.json({ ok: false, error: "Berkas tidak ditemukan pada data pendaftaran." }, 404);
  }

  const mode = c.req.query("mode") === "download" ? "attachment" : "inline";

  try {
    const file = await downloadFromGDrive(c.env, fileId);
    const safeFileName = file.fileName.replace(/["\\\r\n]/g, "_");
    const buffer = file.bytes.buffer.slice(
      file.bytes.byteOffset,
      file.bytes.byteOffset + file.bytes.byteLength
    ) as ArrayBuffer;

    return new Response(buffer, {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": `${mode}; filename="${safeFileName}"`,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memuat berkas.";
    return c.json({ ok: false, error: msg }, 502);
  }
});

const BIODATA_BATCH = 10;
const BIODATA_FIELDS = [
  ["tempat_lahir", "tempat lahir"],
  ["tanggal_lahir", "tanggal lahir"],
  ["nama_ayah", "nama ayah"],
  ["alamat", "alamat (desa)"],
  ["kecamatan", "kecamatan"],
  ["kota", "kota/kabupaten"],
] as const;
const BIODATA_KOSONG_SQL = `(${BIODATA_FIELDS.map(([key]) => `a.${key} = ''`).join(" OR ")})`;
const BIODATA_ISI_SQL = BIODATA_FIELDS.map(
  ([key]) => `${key} = CASE WHEN ${key} = '' THEN ? ELSE ${key} END`
).join(", ");

adminRoutes.get("/biodata-kosong", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT COUNT(*) AS total FROM peserta_anggota a WHERE ${BIODATA_KOSONG_SQL}`
  ).first<{ total: number }>();
  return c.json({ ok: true, total: Number(row?.total ?? 0) });
});

// Melengkapi biodata peserta lama dari sip3, per kelompok kecil. Klien mengulang dengan
// `after_id` sampai `next_after_id` null. Kolom yang sudah terisi tidak pernah ditimpa.
adminRoutes.post("/lengkapi-biodata", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { after_id?: unknown } | null;
  const afterId = Number(body?.after_id ?? 0);
  if (!Number.isInteger(afterId) || afterId < 0) {
    return c.json({ ok: false, error: "Parameter after_id tidak valid." }, 400);
  }

  const { results: members } = await c.env.DB.prepare(
    `SELECT a.id, a.nama, a.nis, p.kode_pendaftaran
     FROM peserta_anggota a
     JOIN pendaftaran p ON p.id = a.pendaftaran_id
     WHERE a.id > ? AND ${BIODATA_KOSONG_SQL}
     ORDER BY a.id ASC
     LIMIT ?`
  )
    .bind(afterId, BIODATA_BATCH)
    .all<{ id: number; nama: string; nis: string; kode_pendaftaran: string }>();

  const lookups = await Promise.all(members.map((m) => fetchSantri(c.env, m.nis)));

  // Gangguan sip3 menghentikan proses; data kelompok sebelumnya sudah tersimpan
  const gangguan = lookups.find((r) => !r.ok && r.status >= 500);
  if (gangguan && !gangguan.ok) {
    return c.json({ ok: false, error: gangguan.error }, 502);
  }
  if (lookups.some((r) => r.ok && !r.santri.biodataTersedia)) {
    return c.json(
      {
        ok: false,
        error: "SIP belum mengirim biodata lengkap. Perbarui SIP di server terlebih dahulu.",
      },
      409
    );
  }

  const dilewati: Array<{ kode: string; nama: string; nis: string; alasan: string }> = [];
  const updates: D1PreparedStatement[] = [];

  members.forEach((m, i) => {
    const result = lookups[i];
    const lewati = (alasan: string) =>
      dilewati.push({ kode: m.kode_pendaftaran, nama: m.nama, nis: m.nis, alasan });

    if (!result.ok) {
      if (result.reason === "unverified") lewati("Belum diverifikasi di SIP");
      else if (result.reason === "dropped_out") lewati("Tercatat sudah keluar di SIP");
      else lewati(result.status === 404 ? "NIS tidak ditemukan di SIP" : "Format NIS tidak valid");
      return;
    }
    const s = result.santri;
    if (!isSamePersonName(m.nama, s.nama)) {
      lewati(`Nama di SIP berbeda: ${s.nama}`);
      return;
    }
    const kosongDiSip = BIODATA_FIELDS.filter(([key]) => !s[key]).map(([, label]) => label);
    if (kosongDiSip.length > 0) lewati(`Kosong di SIP: ${kosongDiSip.join(", ")}`);
    // Syarat nis & nama menjaga data yang diedit admin di tengah proses
    updates.push(
      c.env.DB.prepare(
        `UPDATE peserta_anggota
         SET ${BIODATA_ISI_SQL}
         WHERE id = ? AND nis = ? AND nama = ?`
      ).bind(...BIODATA_FIELDS.map(([key]) => s[key]), m.id, m.nis, m.nama)
    );
  });

  if (updates.length > 0) await c.env.DB.batch(updates);

  return c.json({
    ok: true,
    diproses: members.length,
    dilewati,
    next_after_id: members.length === BIODATA_BATCH ? members[members.length - 1].id : null,
  });
});

function sanitizeExcelText(value: unknown): string {
  const str = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

const EXCEL_UPPERCASE_WORDS = new Set([
  "rt",
  "rw",
  "mtq",
  "mfq",
  "mqk",
  "mas",
  "nis",
  "kts",
  "dki",
  "diy",
  "ntb",
  "ntt",
  "ii",
  "iii",
  "iv",
  "vi",
  "vii",
  "viii",
  "ix",
]);

const EXCEL_LOWERCASE_WORDS = new Set([
  "dan",
  "di",
  "ke",
  "dari",
  "yang",
  "untuk",
  "atau",
  "pada",
  "oleh",
  "bin",
  "binti",
]);

function formatExcelTitleWord(word: string, isFirstWord: boolean): string {
  const match = word.match(/^([^a-zA-Z0-9]*)([a-zA-Z0-9'.]+)([^a-zA-Z0-9]*)$/);
  if (!match) return word;
  const [, prefix, core, suffix] = match;
  const coreNoDot = core.replace(/\.+$/, "").toLowerCase();
  const trailingDots = core.slice(coreNoDot.length);

  if (EXCEL_UPPERCASE_WORDS.has(coreNoDot)) {
    return `${prefix}${coreNoDot.toUpperCase()}${trailingDots}${suffix}`;
  }
  if (!isFirstWord && !prefix && EXCEL_LOWERCASE_WORDS.has(coreNoDot) && !trailingDots) {
    return `${prefix}${coreNoDot}${suffix}`;
  }
  return `${prefix}${core.charAt(0).toUpperCase()}${core.slice(1)}${suffix}`;
}

function sanitizeExcelTitleCase(value: unknown): string {
  const raw = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!raw) return "";

  const lower = raw.toLowerCase();
  let isFirstWord = true;
  const formatted = lower
    .split(" ")
    .map((token) => {
      const result = token
        .split(/([-/()])/)
        .map((part) => {
          if (!part || /^[-/()]$/.test(part)) return part;
          const out = formatExcelTitleWord(part, isFirstWord);
          isFirstWord = false;
          return out;
        })
        .join("");
      return result;
    })
    .join(" ");

  return sanitizeExcelText(formatted);
}

// Ekspor Excel (.xlsx) dengan filter opsional Asrama/Daerah & Cabang Lomba
adminRoutes.get("/export", async (c) => {
  const daerahRow = await c.env.DB.prepare(
    "SELECT value FROM app_settings WHERE key = 'daerah_list'"
  ).first<{ value: string }>();
  const daerahList = parseDaerahList(daerahRow?.value);
  const rawDaerah = cleanDaerahCode(c.req.query("daerah"));
  const daerah = daerahList.includes(rawDaerah) ? rawDaerah : "";
  const cabangId = Number(c.req.query("cabang_id") || 0);

  const conditions: string[] = [];
  const binds: (string | number)[] = [];

  if (daerah) {
    conditions.push("p.daerah = ?");
    binds.push(daerah);
  }

  let cabangFilterNama = "";
  let cabangFilterSlug = "";
  if (cabangId > 0) {
    const cabangRow = await c.env.DB.prepare(
      "SELECT nama, slug FROM cabang_lomba WHERE id = ?"
    )
      .bind(cabangId)
      .first<{ nama: string; slug: string }>();
    if (!cabangRow) {
      return c.json({ ok: false, error: "Cabang lomba tidak ditemukan." }, 404);
    }
    cabangFilterNama = cabangRow.nama;
    cabangFilterSlug = cabangRow.slug;
    conditions.push("p.cabang_id = ?");
    binds.push(cabangId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const rawColumns = (c.req.query("columns") ?? "").trim();
  const exportColumnDefs: Array<{
    key: string;
    header: string;
    width: number;
    isText?: boolean;
    align?: "left" | "center";
    value: (r: Record<string, unknown>, idx: number) => string | number;
  }> = [
    { key: "no", header: "No", width: 6, align: "center", value: (_, idx) => idx + 1 },
    {
      key: "kode_pendaftaran",
      header: "Kode Pendaftaran",
      width: 19,
      isText: true,
      align: "center",
      value: (r) => sanitizeExcelText(r.kode_pendaftaran),
    },
    {
      key: "cabang_lomba",
      header: "Cabang Lomba",
      width: 24,
      value: (r) => sanitizeExcelTitleCase(r.cabang_nama),
    },
    {
      key: "tipe_peserta",
      header: "Tipe Peserta",
      width: 13,
      align: "center",
      value: (r) => sanitizeExcelTitleCase(r.kategori),
    },
    {
      key: "kategori_lomba",
      header: "Kategori Lomba",
      width: 16,
      value: (r) => sanitizeExcelTitleCase(r.kategori_pilihan ?? ""),
    },
    {
      key: "nama_tim",
      header: "Nama Tim",
      width: 20,
      value: (r) => sanitizeExcelTitleCase(r.nama_tim ?? ""),
    },
    {
      key: "urutan_anggota",
      header: "Urutan Anggota",
      width: 12,
      align: "center",
      value: (r) => Number(r.urutan ?? 1),
    },
    {
      key: "nama_peserta",
      header: "Nama Peserta",
      width: 26,
      value: (r) => sanitizeExcelTitleCase(r.anggota_nama),
    },
    {
      key: "peran",
      header: "Peran / Kategori Anggota",
      width: 22,
      value: (r) => sanitizeExcelTitleCase(r.peran ?? ""),
    },
    {
      key: "asrama",
      header: "Asrama",
      width: 12,
      align: "center",
      value: (r) => sanitizeExcelText(r.asrama),
    },
    {
      key: "nis",
      header: "NIS (KTS)",
      width: 17,
      isText: true,
      align: "center",
      value: (r) => sanitizeExcelText(r.nis),
    },
    {
      key: "tempat_lahir",
      header: "Tempat Lahir",
      width: 18,
      value: (r) => sanitizeExcelTitleCase(r.tempat_lahir ?? ""),
    },
    {
      key: "tanggal_lahir",
      header: "Tanggal Lahir",
      width: 15,
      align: "center",
      value: (r) => sanitizeExcelText(r.tanggal_lahir ?? ""),
    },
    {
      key: "nama_ayah",
      header: "Nama Ayah",
      width: 24,
      value: (r) => sanitizeExcelTitleCase(r.nama_ayah ?? ""),
    },
    {
      key: "alamat",
      header: "Alamat",
      width: 36,
      value: (r) => sanitizeExcelTitleCase(r.alamat ?? ""),
    },
    {
      key: "kecamatan",
      header: "Kecamatan",
      width: 20,
      value: (r) => sanitizeExcelTitleCase(r.kecamatan ?? ""),
    },
    {
      key: "kota",
      header: "Kota/Kabupaten",
      width: 22,
      value: (r) => sanitizeExcelTitleCase(r.kota ?? ""),
    },
    {
      key: "link_naskah",
      header: "Link Naskah",
      width: 30,
      value: (r) => fileDownloadLink(r.naskah_file_id),
    },
    {
      key: "status",
      header: "Status",
      width: 14,
      align: "center",
      value: (r) => sanitizeExcelTitleCase(r.status),
    },
    {
      key: "catatan_admin",
      header: "Catatan Admin",
      width: 24,
      value: (r) => sanitizeExcelText(r.catatan_admin ?? ""),
    },
    {
      key: "waktu_daftar",
      header: "Waktu Daftar",
      width: 20,
      align: "center",
      value: (r) => sanitizeExcelText(r.created_at),
    },
  ];

  const allowedKeys = new Set(exportColumnDefs.map((col) => col.key));
  let selectedColumns = exportColumnDefs;
  if (rawColumns) {
    const requestedKeys = new Set(
      rawColumns
        .split(",")
        .map((k) => k.trim())
        .filter((k) => allowedKeys.has(k))
    );
    selectedColumns = exportColumnDefs.filter((col) => requestedKeys.has(col.key));
    if (selectedColumns.length === 0) {
      return c.json(
        { ok: false, error: "Pilih minimal satu kolom yang valid untuk diekspor." },
        400
      );
    }
  }

  const [{ results }, judulRow] = await Promise.all([
    c.env.DB.prepare(
      `SELECT p.kode_pendaftaran, c.nama AS cabang_nama, c.kategori, p.kategori_pilihan, p.nama_tim,
              a.urutan, a.nama AS anggota_nama, a.peran, a.asrama, a.nis,
              a.tempat_lahir, a.tanggal_lahir, a.nama_ayah, a.alamat, a.kecamatan, a.kota,
              p.naskah_file_id, p.status, p.catatan_admin, p.created_at
       FROM pendaftaran p
       JOIN cabang_lomba c ON c.id = p.cabang_id
       JOIN peserta_anggota a ON a.pendaftaran_id = p.id
       ${whereClause}
       ORDER BY c.nama ASC, p.created_at DESC, p.id DESC, a.urutan ASC`
    )
      .bind(...binds)
      .all<Record<string, unknown>>(),
    c.env.DB.prepare("SELECT value FROM app_settings WHERE key = 'judul_acara'").first<{
      value: string;
    }>(),
  ]);

  if (results.length === 0) {
    return c.json({ ok: false, error: "Tidak ada data pendaftaran untuk filter tersebut." }, 404);
  }

  const judulAcara = judulRow?.value?.trim() || "Musabaqah Akhirus Sanah (MAS)";
  const filterParts: string[] = [];
  if (daerah) {
    filterParts.push(`Asrama ${daerah}`);
  }
  if (cabangFilterNama) {
    filterParts.push(`Cabang ${cabangFilterNama}`);
  }
  const subtitle =
    filterParts.length > 0
      ? `Filter: ${filterParts.join(" • ")}`
      : "Filter: Semua Asrama • Semua Cabang Lomba";

  const origin = new URL(c.req.url).origin;
  const fileDownloadLink = (fileId: unknown) => {
    const id = typeof fileId === "string" ? fileId.trim() : "";
    return id ? `${origin}/api/admin/files/${encodeURIComponent(id)}?mode=download` : "";
  };

  const headers = selectedColumns.map((col) => col.header);

  const aoa: (string | number)[][] = [
    [`Daftar Peserta ${judulAcara}`],
    [subtitle],
    [],
    headers,
  ];

  results.forEach((r, idx) => {
    aoa.push(selectedColumns.map((col) => col.value(r, idx)));
  });

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  if (headers.length > 1) {
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: headers.length - 1 } },
    ];
  }

  // Styling premium: judul bold besar, subjudul filter rapi, header hitam teks putih, zebra striping & border halus
  const borderColor = { rgb: "E5E7EB" };
  const headerBorderColor = { rgb: "1F2937" };
  const dataBorder = {
    top: { style: "thin", color: borderColor },
    bottom: { style: "thin", color: borderColor },
    left: { style: "thin", color: borderColor },
    right: { style: "thin", color: borderColor },
  };
  const headerBorder = {
    top: { style: "thin", color: headerBorderColor },
    bottom: { style: "thin", color: headerBorderColor },
    left: { style: "thin", color: headerBorderColor },
    right: { style: "thin", color: headerBorderColor },
  };

  // Pastikan sel judul & subjudul di seluruh range merge memiliki style yang konsisten
  const titleStyle = {
    font: { name: "Calibri", sz: 16, bold: true, color: { rgb: "111827" } },
    alignment: { horizontal: "center", vertical: "center" },
  };
  const subtitleStyle = {
    font: { name: "Calibri", sz: 10, italic: true, color: { rgb: "4B5563" } },
    alignment: { horizontal: "center", vertical: "center" },
  };
  const headerStyle = {
    font: { name: "Calibri", sz: 11, bold: true, color: { rgb: "FFFFFF" } },
    fill: { patternType: "solid", fgColor: { rgb: "111827" } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: headerBorder,
  };

  if (ws["A1"]) ws["A1"].s = titleStyle;
  if (ws["A2"]) ws["A2"].s = subtitleStyle;

  for (let colIdx = 0; colIdx < headers.length; colIdx++) {
    const headerAddr = XLSX.utils.encode_cell({ r: 3, c: colIdx });
    if (ws[headerAddr]) {
      ws[headerAddr].s = headerStyle;
    }
  }

  for (let rowIdx = 4; rowIdx < aoa.length; rowIdx++) {
    const isZebra = (rowIdx - 4) % 2 === 1;
    const rowFill = isZebra
      ? { patternType: "solid", fgColor: { rgb: "F9FAFB" } }
      : { patternType: "solid", fgColor: { rgb: "FFFFFF" } };

    for (let colIdx = 0; colIdx < selectedColumns.length; colIdx++) {
      const col = selectedColumns[colIdx];
      const addr = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
      if (!ws[addr]) continue;

      // Pastikan kolom teks (Kode Pendaftaran & NIS) tetap berformat teks agar tidak terpotong Excel
      if (col.isText) {
        ws[addr].t = "s";
        ws[addr].z = "@";
      }

      ws[addr].s = {
        font: { name: "Calibri", sz: 10, color: { rgb: "1F2937" } },
        fill: rowFill,
        border: dataBorder,
        alignment: {
          horizontal: col.align ?? "left",
          vertical: "center",
          wrapText: true,
        },
      };
    }
  }

  ws["!autofilter"] = {
    ref: XLSX.utils.encode_range({
      s: { r: 3, c: 0 },
      e: { r: aoa.length - 1, c: headers.length - 1 },
    }),
  };

  ws["!cols"] = selectedColumns.map((col) => ({ wch: col.width }));

  ws["!rows"] = [
    { hpt: 34 },
    { hpt: 20 },
    { hpt: 10 },
    { hpt: 28 },
    ...results.map(() => ({ hpt: 22 })),
  ];

  const wb = XLSX.utils.book_new();
  const sheetName = (daerah ? `Asrama ${daerah}` : cabangFilterNama || "Daftar Peserta")
    .replace(/[\\/?*[\]:]/g, " ")
    .slice(0, 31);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);

  const xlsxBuffer = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

  const datePart = new Date().toISOString().slice(0, 10);
  const nameParts = ["pendaftaran-mas"];
  if (daerah) nameParts.push(`asrama-${daerah}`);
  if (cabangFilterSlug) nameParts.push(cabangFilterSlug);
  nameParts.push(datePart);
  const filename = `${nameParts.join("-")}.xlsx`;

  return new Response(xlsxBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});

// Pengaturan Aplikasi
function normalizeWaDigits(raw: unknown): string {
  const digits = cleanText(raw, 30).replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

function parseWaContactsFromMap(
  map: Record<string, string>
): Array<{ label: string; nomor: string; pesan?: string }> {
  const rawJson = map.wa_contacts?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        const list = parsed
          .map((item) => {
            if (!item || typeof item !== "object") return null;
            const rec = item as Record<string, unknown>;
            const nomor = normalizeWaDigits(rec.nomor);
            if (!nomor) return null;
            const label = cleanText(rec.label, 40) || "Narahubung";
            const pesan = cleanText(rec.pesan, 300);
            return pesan ? { label, nomor, pesan } : { label, nomor };
          })
          .filter((item): item is { label: string; nomor: string; pesan?: string } => item !== null)
          .slice(0, 10);
        if (list.length > 0) return list;
      }
    } catch {
      // Abaikan JSON rusak dan lanjutkan ke fallback data lama
    }
  }

  const legacyNomor = normalizeWaDigits(map.wa_nomor);
  if (legacyNomor) {
    return [
      {
        label: cleanText(map.wa_label, 40) || "Narahubung",
        nomor: legacyNomor,
      },
    ];
  }
  return [];
}

adminRoutes.get("/settings", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT key, value FROM app_settings").all<{
    key: string;
    value: string;
  }>();
  const map: Record<string, string> = {};
  for (const r of results) map[r.key] = r.value;
  return c.json({
    ok: true,
    settings: {
      cetak_kartu_aktif: map.cetak_kartu_aktif === "true",
      pendaftaran_dibuka: map.pendaftaran_dibuka !== "false",
      wajib_upload_kts: map.wajib_upload_kts === "true",
      judul_acara: map.judul_acara || "Musabaqah Akhirus Sanah (MAS)",
      wa_aktif: map.wa_aktif === "true",
      wa_nomor: map.wa_nomor || "",
      wa_label: map.wa_label || "Narahubung",
      wa_pesan:
        map.wa_pesan ||
        "Assalamu'alaikum panitia MAS Ke XIII, saya ingin bertanya tentang pendaftaran lomba.",
      wa_contacts: parseWaContactsFromMap(map),
      daerah_list: parseDaerahList(map.daerah_list),
      widget_countdown_aktif: map.widget_countdown_aktif === "true",
      widget_countdown_target: map.widget_countdown_target || "",
      widget_pengumuman_aktif: map.widget_pengumuman_aktif === "true",
      widget_pengumuman_teks: map.widget_pengumuman_teks || "",
    },
  });
});

adminRoutes.put("/settings", async (c) => {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const cetakKartu = body?.cetak_kartu_aktif ? "true" : "false";
  const pendaftaranDibuka = body?.pendaftaran_dibuka ? "true" : "false";
  const wajibUploadKts = body?.wajib_upload_kts ? "true" : "false";
  const judulAcara = cleanText(body?.judul_acara, 100) || "Musabaqah Akhirus Sanah (MAS)";
  const waAktif = body?.wa_aktif ? "true" : "false";
  const waPesan = cleanText(body?.wa_pesan, 300);
  const widgetCountdownAktif = body?.widget_countdown_aktif ? "true" : "false";
  const widgetCountdownTarget = cleanText(body?.widget_countdown_target, 40);
  const widgetPengumumanAktif = body?.widget_pengumuman_aktif ? "true" : "false";
  const widgetPengumumanTeks = cleanText(body?.widget_pengumuman_teks, 400);

  if (widgetCountdownAktif === "true" && !widgetCountdownTarget) {
    return c.json(
      { ok: false, error: "Isi tanggal & jam batas penutupan terlebih dahulu." },
      400
    );
  }
  if (widgetCountdownTarget && Number.isNaN(Date.parse(widgetCountdownTarget))) {
    return c.json(
      { ok: false, error: "Format tanggal batas penutupan tidak valid." },
      400
    );
  }

  const rawContacts = Array.isArray(body?.wa_contacts) ? body.wa_contacts : null;
  const waContacts: Array<{ label: string; nomor: string; pesan?: string }> = [];

  if (rawContacts) {
    for (const item of rawContacts.slice(0, 10)) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const nomor = normalizeWaDigits(rec.nomor);
      const label = cleanText(rec.label, 40) || "Narahubung";
      const pesan = cleanText(rec.pesan, 300);
      if (!nomor) continue;
      if (nomor.length < 10) {
        return c.json(
          {
            ok: false,
            error: `Nomor WhatsApp untuk "${label}" tidak valid (minimal 10 digit).`,
          },
          400
        );
      }
      waContacts.push(pesan ? { label, nomor, pesan } : { label, nomor });
    }
  } else {
    const legacyNomor = normalizeWaDigits(body?.wa_nomor);
    const legacyLabel = cleanText(body?.wa_label, 40) || "Narahubung";
    if (legacyNomor) {
      if (legacyNomor.length < 10) {
        return c.json(
          { ok: false, error: "Nomor WhatsApp narahubung tidak valid (minimal 10 digit)." },
          400
        );
      }
      waContacts.push({ label: legacyLabel, nomor: legacyNomor });
    }
  }

  if (waAktif === "true" && waContacts.length === 0) {
    return c.json(
      { ok: false, error: "Tambahkan minimal 1 nomor WhatsApp narahubung yang valid." },
      400
    );
  }

  const firstContact = waContacts[0];
  const waNomor = firstContact?.nomor || "";
  const waLabel = firstContact?.label || "Narahubung";
  const waContactsJson = JSON.stringify(waContacts);

  const rawDaerahList = Array.isArray(body?.daerah_list) ? body.daerah_list : null;
  let daerahList: string[] | null = null;
  if (rawDaerahList !== null) {
    const cleaned = parseDaerahList(rawDaerahList);
    const hasInvalid = rawDaerahList.some((entry) => {
      const code = cleanDaerahCode(entry);
      return !code || !/^[A-Z0-9][A-Z0-9._\s-]*$/.test(code);
    });
    if (rawDaerahList.length === 0 || hasInvalid) {
      return c.json(
        {
          ok: false,
          error:
            "Daftar asrama tidak boleh kosong dan hanya boleh berisi huruf, angka, spasi, titik, garis bawah, atau tanda hubung.",
        },
        400
      );
    }
    daerahList = cleaned;
  }

  const statements = [
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('cetak_kartu_aktif', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(cetakKartu),
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('wajib_upload_kts', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(wajibUploadKts),
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('pendaftaran_dibuka', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(pendaftaranDibuka),
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('judul_acara', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(judulAcara),
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('wa_aktif', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(waAktif),
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('wa_nomor', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(waNomor),
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('wa_label', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(waLabel),
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('wa_pesan', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(waPesan),
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('wa_contacts', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(waContactsJson),
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('widget_countdown_aktif', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(widgetCountdownAktif),
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('widget_countdown_target', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(widgetCountdownTarget),
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('widget_pengumuman_aktif', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(widgetPengumumanAktif),
    c.env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('widget_pengumuman_teks', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(widgetPengumumanTeks),
  ];

  if (daerahList) {
    statements.push(
      c.env.DB.prepare(
        "INSERT INTO app_settings (key, value) VALUES ('daerah_list', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).bind(JSON.stringify(daerahList))
    );
  }

  await c.env.DB.batch(statements);

  return c.json({ ok: true });
});
