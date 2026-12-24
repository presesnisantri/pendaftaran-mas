import { Hono } from "hono";
import type { CabangLomba, Env, Variables } from "../types";
import {
  cleanText,
  isValidNis,
  normalizeDaerah,
  parseDaerahList,
  parseOpsiList,
  validateImageFile,
  validateNaskahFile,
  type ValidatedFile,
} from "../lib/security";
import { deleteFromGDrive, downloadFromGDrive, uploadToGDrive } from "../lib/gdrive";
import { lookupSantri } from "../lib/santri";
import {
  applyRegistrationUpdate,
  hashRevisionToken,
  RegistrationUpdateError,
} from "../lib/registration-update";
import {
  formatAsramaLabel,
  hashAsramaToken,
  verifyAsramaToken,
} from "../lib/asrama-link";

export const publicRoutes = new Hono<{ Bindings: Env; Variables: Variables }>();

function maskNis(nis: string): string {
  if (nis.length <= 4) return "****";
  return "*".repeat(nis.length - 4) + nis.slice(-4);
}

function generateRegCode(slug: string): string {
  const prefix = slug.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 4) || "MAS";
  const bytes = crypto.getRandomValues(new Uint8Array(3));
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return `MAS-${prefix}-${hex}`;
}

interface WaContact {
  label: string;
  nomor: string;
  pesan?: string;
}

function parseWaContacts(map: Record<string, string>): WaContact[] {
  const rawJson = map.wa_contacts?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        const list = parsed
          .map((item) => {
            if (!item || typeof item !== "object") return null;
            const rec = item as Record<string, unknown>;
            const digits = typeof rec.nomor === "string" ? rec.nomor.replace(/\D/g, "") : "";
            const nomor = digits.startsWith("0")
              ? `62${digits.slice(1)}`
              : digits.startsWith("8")
                ? `62${digits}`
                : digits;
            if (!nomor) return null;
            const label =
              typeof rec.label === "string" && rec.label.trim()
                ? rec.label.trim().slice(0, 40)
                : "Narahubung";
            const pesan =
              typeof rec.pesan === "string" && rec.pesan.trim()
                ? rec.pesan.trim().slice(0, 300)
                : undefined;
            return pesan ? { label, nomor, pesan } : { label, nomor };
          })
          .filter((item): item is WaContact => item !== null)
          .slice(0, 10);
        if (list.length > 0) return list;
      }
    } catch {
      // Abaikan JSON rusak dan lanjutkan ke fallback data lama
    }
  }

  const legacyDigits = (map.wa_nomor || "").replace(/\D/g, "");
  const legacyNomor = legacyDigits.startsWith("0")
    ? `62${legacyDigits.slice(1)}`
    : legacyDigits.startsWith("8")
      ? `62${legacyDigits}`
      : legacyDigits;
  if (legacyNomor) {
    return [
      {
        label: (map.wa_label || "").trim().slice(0, 40) || "Narahubung",
        nomor: legacyNomor,
      },
    ];
  }
  return [];
}

async function getSettingsMap(db: D1Database): Promise<Record<string, string>> {
  const { results } = await db
    .prepare("SELECT key, value FROM app_settings")
    .all<{ key: string; value: string }>();
  const map: Record<string, string> = {};
  for (const row of results) {
    map[row.key] = row.value;
  }
  return map;
}

// NIS mudah ditebak berurutan, jadi pencarian dibatasi per IP agar data santri tidak bisa disedot.
async function isRateLimited(env: Env, scope: string, ip: string | undefined): Promise<boolean> {
  const { success } = await env.LOOKUP_LIMITER.limit({ key: `${scope}:${ip ?? "unknown"}` });
  return !success;
}

const RATE_LIMIT_ERROR = "Terlalu banyak percobaan. Tunggu sekitar 1 menit lalu coba lagi.";

publicRoutes.get("/config", async (c) => {
  const settings = await getSettingsMap(c.env.DB);
  const daerahList = parseDaerahList(settings.daerah_list);
  const daerah = normalizeDaerah(c.req.query("daerah"), daerahList);
  const { results: allCabang } = await c.env.DB.prepare(
    `SELECT id, nama, slug, kategori, kategori_opsi, peran_anggota_opsi, min_anggota, max_anggota, nama_tim_aktif, wajib_kk, wajib_naskah, batas_daerah, deskripsi
     FROM cabang_lomba
     WHERE aktif = 1
     ORDER BY id ASC`
  ).all<Omit<CabangLomba, "aktif" | "created_at" | "kategori_peserta">>();

  const countMap = new Map<string, number>();
  if (daerah) {
    const { results: regCounts } = await c.env.DB.prepare(
      `SELECT cabang_id, kategori_pilihan, COUNT(*) AS total
       FROM pendaftaran
       WHERE daerah = ?
       GROUP BY cabang_id, kategori_pilihan`
    )
      .bind(daerah)
      .all<{ cabang_id: number; kategori_pilihan: string; total: number }>();

    for (const r of regCounts) {
      countMap.set(`${r.cabang_id}::${r.kategori_pilihan || ""}`, r.total);
    }
  }

  const cabang = allCabang
    .map((item) => {
      const opsiList = parseOpsiList(item.kategori_opsi);
      const peranList = item.kategori === "tim" ? parseOpsiList(item.peran_anggota_opsi) : [];

      let availableKategori = opsiList;
      if (daerah) {
        if (opsiList.length === 0) {
          const used = countMap.get(`${item.id}::`) ?? 0;
          if (item.batas_daerah > 0 && used >= item.batas_daerah) {
            return null;
          }
          availableKategori = [];
        } else {
          availableKategori = opsiList.filter(
            (opt) => item.batas_daerah === 0 || (countMap.get(`${item.id}::${opt}`) ?? 0) < item.batas_daerah
          );
          if (availableKategori.length === 0) {
            return null;
          }
        }
      }

      return {
        ...item,
        available_kategori: availableKategori,
        peran_anggota_list: peranList,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return c.json({
    ok: true,
    settings: {
      judul_acara: settings.judul_acara || "Musabaqah Akhirus Sanah (MAS)",
      pendaftaran_dibuka: settings.pendaftaran_dibuka !== "false",
      cetak_kartu_aktif: settings.cetak_kartu_aktif === "true",
      wajib_upload_kts: settings.wajib_upload_kts === "true",
      wa_aktif: settings.wa_aktif === "true",
      wa_nomor: settings.wa_nomor || "",
      wa_label: settings.wa_label || "Narahubung",
      wa_pesan:
        settings.wa_pesan ||
        "Assalamu'alaikum panitia MAS Ke XIII, saya ingin bertanya tentang pendaftaran lomba.",
      wa_contacts: parseWaContacts(settings),
      daerah_list: daerahList,
      widget_countdown_aktif: settings.widget_countdown_aktif === "true",
      widget_countdown_target: settings.widget_countdown_target || "",
      widget_pengumuman_aktif: settings.widget_pengumuman_aktif === "true",
      widget_pengumuman_teks: settings.widget_pengumuman_teks || "",
    },
    cabang,
  });
});

publicRoutes.get("/santri/lookup", async (c) => {
  c.header("Cache-Control", "no-store");
  if (await isRateLimited(c.env, "lookup", c.req.header("CF-Connecting-IP"))) {
    return c.json({ ok: false, error: RATE_LIMIT_ERROR }, 429);
  }

  const settings = await getSettingsMap(c.env.DB);
  const result = await lookupSantri(
    c.env,
    cleanText(c.req.query("nis"), 25),
    parseDaerahList(settings.daerah_list)
  );
  if (!result.ok) {
    return c.json({ ok: false, error: result.error }, result.status);
  }
  // Endpoint ini terbuka untuk umum: foto dan biodata lain (tanggal lahir, alamat, dst.) tidak boleh ikut terkirim
  const { nis, nama, daerah, asrama, foto } = result.santri;
  return c.json({ ok: true, santri: { nis, nama, daerah, asrama, ada_foto: foto !== "" } });
});

// Foto hanya diberikan kepada yang tahu tanggal lahir santri, karena NIS saja mudah ditebak.
publicRoutes.post("/santri/foto", async (c) => {
  c.header("Cache-Control", "no-store");
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const nis = cleanText(body?.nis, 25);
  const tanggalLahir = cleanText(body?.tanggal_lahir, 10);
  if (!isValidNis(nis) || !/^\d{4}-\d{2}-\d{2}$/.test(tanggalLahir)) {
    return c.json({ ok: false, error: "Isi tanggal lahir dengan lengkap." }, 400);
  }
  if (await isRateLimited(c.env, "lookup", c.req.header("CF-Connecting-IP"))) {
    return c.json({ ok: false, error: RATE_LIMIT_ERROR }, 429);
  }
  const { success } = await c.env.PHOTO_LIMITER.limit({ key: nis.toLowerCase() });
  if (!success) {
    return c.json({ ok: false, error: RATE_LIMIT_ERROR }, 429);
  }

  const settings = await getSettingsMap(c.env.DB);
  const result = await lookupSantri(c.env, nis, parseDaerahList(settings.daerah_list));
  if (!result.ok) {
    return c.json({ ok: false, error: result.error }, result.status);
  }
  const { foto, tanggal_lahir } = result.santri;
  if (!foto || tanggal_lahir.slice(0, 10) !== tanggalLahir) {
    return c.json(
      { ok: false, error: "Tanggal lahir tidak cocok dengan data santri. Anda tetap bisa melanjutkan tanpa foto." },
      422
    );
  }
  return c.json({ ok: true, foto });
});

publicRoutes.post("/register", async (c) => {
  const settings = await getSettingsMap(c.env.DB);
  if (settings.pendaftaran_dibuka === "false") {
    return c.json({ ok: false, error: "Pendaftaran saat ini sedang ditutup oleh panitia." }, 403);
  }

  if (await isRateLimited(c.env, "register", c.req.header("CF-Connecting-IP"))) {
    return c.json({ ok: false, error: RATE_LIMIT_ERROR }, 429);
  }

  const formData = await c.req.formData();

  const cabangId = Number(formData.get("cabang_id"));
  if (!Number.isInteger(cabangId) || cabangId <= 0) {
    return c.json({ ok: false, error: "Cabang lomba wajib dipilih." }, 400);
  }

  const cabang = await c.env.DB.prepare(
    "SELECT * FROM cabang_lomba WHERE id = ? AND aktif = 1"
  )
    .bind(cabangId)
    .first<CabangLomba>();

  if (!cabang) {
    return c.json({ ok: false, error: "Cabang lomba tidak ditemukan atau tidak aktif." }, 404);
  }

  const opsiList = parseOpsiList(cabang.kategori_opsi);
  const peranList = cabang.kategori === "tim" ? parseOpsiList(cabang.peran_anggota_opsi) : [];
  const rawKategoriPilihan = cleanText(formData.get("kategori_pilihan"), 50);
  let kategoriPilihan = "";

  if (opsiList.length > 0) {
    const matched = opsiList.find((o) => o.toLowerCase() === rawKategoriPilihan.toLowerCase());
    if (!matched) {
      return c.json(
        {
          ok: false,
          error: `Kategori untuk ${cabang.nama} wajib dipilih (${opsiList.join(", ")}).`,
        },
        400
      );
    }
    kategoriPilihan = matched;
  }

  let rawAnggota: unknown;
  try {
    rawAnggota = JSON.parse(String(formData.get("anggota") || "[]"));
  } catch {
    return c.json({ ok: false, error: "Format data peserta tidak valid." }, 400);
  }

  if (!Array.isArray(rawAnggota)) {
    return c.json({ ok: false, error: "Data peserta harus berupa daftar." }, 400);
  }

  if (cabang.kategori === "individu") {
    if (rawAnggota.length !== 1) {
      return c.json(
        { ok: false, error: `Jumlah peserta untuk ${cabang.nama} harus 1 orang.` },
        400
      );
    }
  } else if (rawAnggota.length !== cabang.max_anggota) {
    return c.json(
      {
        ok: false,
        error: `Jumlah peserta untuk ${cabang.nama} wajib tepat ${cabang.max_anggota} orang.`,
      },
      400
    );
  }

  const namaTim =
    cabang.kategori === "tim" && cabang.nama_tim_aktif === 1
      ? cleanText(formData.get("nama_tim"), 80)
      : "";
  if (namaTim && namaTim.length < 2) {
    return c.json({ ok: false, error: "Nama tim/regu minimal 2 karakter jika diisi." }, 400);
  }

  const entries: Array<{ nis: string; peran: string }> = [];
  const nisSet = new Set<string>();

  for (let i = 0; i < rawAnggota.length; i++) {
    const item = rawAnggota[i] as Record<string, unknown>;
    const nis = cleanText(item?.nis, 25);
    const rawPeran = cleanText(item?.peran, 40);
    let peran = "";

    if (peranList.length > 0) {
      const matchedPeran = peranList.find((p) => p.toLowerCase() === rawPeran.toLowerCase());
      if (!matchedPeran) {
        return c.json(
          {
            ok: false,
            error: `Kategori / peran peserta ke-${i + 1} wajib dipilih (${peranList.join(", ")}).`,
          },
          400
        );
      }
      peran = matchedPeran;
    }

    if (nisSet.has(nis.toLowerCase())) {
      return c.json({ ok: false, error: `NIS ${nis} duplikat di dalam tim yang sama.` }, 400);
    }
    nisSet.add(nis.toLowerCase());
    entries.push({ nis, peran });
  }

  // Nama, daerah, dan kamar selalu diambil dari sip3; kiriman browser hanya NIS dan peran
  const daerahList = parseDaerahList(settings.daerah_list);
  const lookups = await Promise.all(entries.map((e) => lookupSantri(c.env, e.nis, daerahList)));
  const anggotaList: Array<{
    nama: string;
    asrama: string;
    nis: string;
    peran: string;
    tempat_lahir: string;
    tanggal_lahir: string;
    nama_ayah: string;
    alamat: string;
    kecamatan: string;
    kota: string;
  }> = [];
  let daerah = "";

  for (let i = 0; i < lookups.length; i++) {
    const result = lookups[i];
    if (!result.ok) {
      return c.json({ ok: false, error: `Peserta ke-${i + 1}: ${result.error}` }, result.status);
    }
    const { santri } = result;
    daerah ||= santri.daerah;
    if (santri.daerah !== daerah) {
      return c.json(
        {
          ok: false,
          error: `${santri.nama} berasal dari Daerah ${santri.daerah}. Semua anggota tim harus dari Daerah ${daerah}.`,
        },
        400
      );
    }
    anggotaList.push({
      nama: santri.nama,
      asrama: santri.asrama,
      nis: santri.nis,
      peran: entries[i].peran,
      tempat_lahir: santri.tempat_lahir,
      tanggal_lahir: santri.tanggal_lahir,
      nama_ayah: santri.nama_ayah,
      alamat: santri.alamat,
      kecamatan: santri.kecamatan,
      kota: santri.kota,
    });
  }

  if (cabang.batas_daerah > 0) {
    const existingReg = await c.env.DB.prepare(
      "SELECT COUNT(*) AS total FROM pendaftaran WHERE daerah = ? AND cabang_id = ? AND kategori_pilihan = ?"
    )
      .bind(daerah, cabang.id, kategoriPilihan)
      .first<{ total: number }>();

    if ((existingReg?.total ?? 0) >= cabang.batas_daerah) {
      const label = kategoriPilihan ? `${cabang.nama} (${kategoriPilihan})` : cabang.nama;
      return c.json(
        {
          ok: false,
          error: `${label} sudah terdaftar untuk Daerah ${daerah}. Hubungi panitia jika perlu menghapus data sebelumnya.`,
        },
        409
      );
    }
  }

  // Validasi file secara ketat (magic bytes) sebelum upload ke Google Drive
  const wajibUploadKts = settings.wajib_upload_kts === "true";
  const validatedKtsFiles: Array<ValidatedFile | null> = [];
  let validatedNaskah: Awaited<ReturnType<typeof validateNaskahFile>> | null = null;
  let naskahOriginalName = "";

  try {
    if (wajibUploadKts) {
      for (let i = 0; i < anggotaList.length; i++) {
        const ktsEntry = formData.get(`kts_${i}`);
        if (!(ktsEntry instanceof File) || ktsEntry.size === 0) {
          return c.json(
            { ok: false, error: `Foto KTS peserta ke-${i + 1} wajib diunggah.` },
            400
          );
        }
        validatedKtsFiles.push(
          await validateImageFile(ktsEntry, `Foto KTS peserta ke-${i + 1}`)
        );
      }
    }

    if (cabang.wajib_naskah === 1) {
      const naskahEntry = formData.get("naskah");
      if (!(naskahEntry instanceof File)) {
        return c.json({ ok: false, error: "File Naskah (Word/PDF) wajib diunggah." }, 400);
      }
      validatedNaskah = await validateNaskahFile(naskahEntry);
      naskahOriginalName = cleanText(naskahEntry.name, 100) || `naskah.${validatedNaskah.ext}`;
    }
  } catch (err) {
    return c.json(
      { ok: false, error: err instanceof Error ? err.message : "File tidak valid." },
      400
    );
  }

  const kodePendaftaran = generateRegCode(cabang.slug);
  const utama = anggotaList[0];
  const daerahFolder = `Daerah ${daerah}`;
  const branchFolder = kategoriPilihan ? `${cabang.nama} - ${kategoriPilihan}` : cabang.nama;
  const regFolder = `${utama.nama} (${kodePendaftaran})`;
  const uploadedFileIds: string[] = [];
  let pendaftaranId: number | null = null;

  try {
    const ktsResults: Array<{ fileId: string; driveUrl: string } | null> = [];
    for (let i = 0; i < anggotaList.length; i++) {
      const validatedKts = validatedKtsFiles[i] ?? null;
      if (!validatedKts) {
        ktsResults.push(null);
        continue;
      }
      const res = await uploadToGDrive(c.env, {
        buffer: validatedKts.buffer,
        mimeType: validatedKts.mimeType,
        fileName: `KTS-${kodePendaftaran}-${i + 1}.${validatedKts.ext}`,
        daerahFolder,
        branchFolder,
        regFolder,
      });
      uploadedFileIds.push(res.fileId);
      ktsResults.push(res);
    }

    let naskahResult: { fileId: string; driveUrl: string } | null = null;
    if (validatedNaskah) {
      naskahResult = await uploadToGDrive(c.env, {
        buffer: validatedNaskah.buffer,
        mimeType: validatedNaskah.mimeType,
        fileName: `Naskah-${kodePendaftaran}.${validatedNaskah.ext}`,
        daerahFolder,
        branchFolder,
        regFolder,
      });
      uploadedFileIds.push(naskahResult.fileId);
    }

    const insertReg =
      cabang.batas_daerah > 0
        ? await c.env.DB.prepare(
            `INSERT INTO pendaftaran (
              kode_pendaftaran, daerah, cabang_id, kategori_pilihan, nama_tim, nama_utama, asrama_utama, nis_utama,
              naskah_file_id, naskah_drive_url, naskah_nama_file
            )
            SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            WHERE (
              SELECT COUNT(*) FROM pendaftaran
              WHERE daerah = ? AND cabang_id = ? AND kategori_pilihan = ?
            ) < ?`
          )
            .bind(
              kodePendaftaran,
              daerah,
              cabang.id,
              kategoriPilihan,
              namaTim || null,
              utama.nama,
              utama.asrama,
              utama.nis,
              naskahResult?.fileId ?? null,
              naskahResult?.driveUrl ?? null,
              naskahOriginalName || null,
              daerah,
              cabang.id,
              kategoriPilihan,
              cabang.batas_daerah
            )
            .run()
        : await c.env.DB.prepare(
            `INSERT INTO pendaftaran (
              kode_pendaftaran, daerah, cabang_id, kategori_pilihan, nama_tim, nama_utama, asrama_utama, nis_utama,
              naskah_file_id, naskah_drive_url, naskah_nama_file
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(
              kodePendaftaran,
              daerah,
              cabang.id,
              kategoriPilihan,
              namaTim || null,
              utama.nama,
              utama.asrama,
              utama.nis,
              naskahResult?.fileId ?? null,
              naskahResult?.driveUrl ?? null,
              naskahOriginalName || null
            )
            .run();

    if (insertReg.meta.changes === 0) {
      await Promise.all(uploadedFileIds.map((id) => deleteFromGDrive(c.env, id)));
      const label = kategoriPilihan ? `${cabang.nama} (${kategoriPilihan})` : cabang.nama;
      return c.json(
        {
          ok: false,
          error: `${label} sudah terdaftar untuk Daerah ${daerah}. Hubungi panitia jika perlu menghapus data sebelumnya.`,
        },
        409
      );
    }

    pendaftaranId = Number(insertReg.meta.last_row_id);

    const memberStatements = anggotaList.map((member, idx) =>
      c.env.DB.prepare(
        `INSERT INTO peserta_anggota (
          pendaftaran_id, urutan, nama, asrama, nis, peran,
          tempat_lahir, tanggal_lahir, nama_ayah, alamat, kecamatan, kota,
          kts_file_id, kts_drive_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        pendaftaranId,
        idx + 1,
        member.nama,
        member.asrama,
        member.nis,
        member.peran,
        member.tempat_lahir,
        member.tanggal_lahir,
        member.nama_ayah,
        member.alamat,
        member.kecamatan,
        member.kota,
        ktsResults[idx]?.fileId ?? "",
        ktsResults[idx]?.driveUrl ?? ""
      )
    );

    await c.env.DB.batch(memberStatements);

    return c.json(
      {
        ok: true,
        kode_pendaftaran: kodePendaftaran,
        cetak_kartu_aktif: settings.cetak_kartu_aktif === "true",
      },
      201
    );
  } catch (err) {
    // Rollback baris pendaftaran dan file Drive jika gagal simpan D1 atau gagal upload sebagian
    if (pendaftaranId !== null) {
      await c.env.DB.prepare("DELETE FROM pendaftaran WHERE id = ?")
        .bind(pendaftaranId)
        .run()
        .catch(() => {});
    }
    await Promise.all(uploadedFileIds.map((id) => deleteFromGDrive(c.env, id)));
    return c.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan pendaftaran.",
      },
      500
    );
  }
});

publicRoutes.get("/bukti/:kode", async (c) => {
  const settings = await getSettingsMap(c.env.DB);
  if (settings.cetak_kartu_aktif !== "true") {
    return c.json(
      { ok: false, error: "Fitur cetak bukti pendaftaran sedang dinonaktifkan oleh panitia." },
      403
    );
  }

  const kode = cleanText(c.req.param("kode"), 40).toUpperCase();
  if (!kode) {
    return c.json({ ok: false, error: "Kode pendaftaran tidak valid." }, 400);
  }

  const row = await c.env.DB.prepare(
    `SELECT p.id, p.kode_pendaftaran, p.daerah, p.kategori_pilihan, p.nama_tim, p.nama_utama, p.asrama_utama, p.nis_utama,
            p.status, p.created_at, c.nama AS cabang_nama, c.kategori
     FROM pendaftaran p
     JOIN cabang_lomba c ON c.id = p.cabang_id
     WHERE p.kode_pendaftaran = ?`
  )
    .bind(kode)
    .first<{
      id: number;
      kode_pendaftaran: string;
      daerah: string;
      kategori_pilihan: string | null;
      nama_tim: string | null;
      nama_utama: string;
      asrama_utama: string;
      nis_utama: string;
      status: string;
      created_at: string;
      cabang_nama: string;
      kategori: string;
    }>();

  if (!row) {
    return c.json({ ok: false, error: "Data pendaftaran tidak ditemukan." }, 404);
  }

  const { results: anggota } = await c.env.DB.prepare(
    "SELECT urutan, nama, asrama, nis, peran FROM peserta_anggota WHERE pendaftaran_id = ? ORDER BY urutan ASC"
  )
    .bind(row.id)
    .all<{ urutan: number; nama: string; asrama: string; nis: string; peran: string | null }>();

  // Mask NIS dan tidak pernah mengembalikan URL KK/KTS pada endpoint publik demi privasi
  return c.json({
    ok: true,
    judul_acara: settings.judul_acara || "Musabaqah Akhirus Sanah (MAS)",
    bukti: {
      kode_pendaftaran: row.kode_pendaftaran,
      daerah: row.daerah,
      cabang_nama: row.cabang_nama,
      kategori: row.kategori,
      kategori_pilihan: row.kategori_pilihan || null,
      nama_tim: row.nama_tim,
      nama_utama: row.nama_utama,
      asrama_utama: row.asrama_utama,
      nis_utama_masked: maskNis(row.nis_utama),
      status: row.status,
      created_at: row.created_at,
      anggota: anggota.map((a) => ({
        urutan: a.urutan,
        nama: a.nama,
        asrama: a.asrama,
        peran: a.peran || null,
        nis_masked: maskNis(a.nis),
      })),
    },
  });
});

publicRoutes.get("/revisi/:token", async (c) => {
  const token = cleanText(c.req.param("token"), 128);
  if (!token || !/^[A-Za-z0-9_-]{16,}$/.test(token)) {
    return c.json({ ok: false, error: "Link revisi tidak valid atau sudah digunakan." }, 404);
  }

  const tokenHash = await hashRevisionToken(token);
  const row = await c.env.DB.prepare(
    `SELECT p.id, p.kode_pendaftaran, p.daerah, p.cabang_id, p.kategori_pilihan, p.nama_tim,
            p.kk_file_id, p.naskah_file_id, p.naskah_nama_file,
            p.status, p.revisi_expires_at, p.revisi_catatan,
            c.nama AS cabang_nama, c.slug, c.kategori, c.kategori_opsi, c.peran_anggota_opsi,
            c.nama_tim_aktif, c.wajib_kk, c.wajib_naskah, c.batas_daerah
     FROM pendaftaran p
     JOIN cabang_lomba c ON c.id = p.cabang_id
     WHERE p.revisi_token_hash = ?`
  )
    .bind(tokenHash)
    .first<{
      id: number;
      kode_pendaftaran: string;
      daerah: string;
      cabang_id: number;
      kategori_pilihan: string;
      nama_tim: string | null;
      kk_file_id: string | null;
      naskah_file_id: string | null;
      naskah_nama_file: string | null;
      status: string;
      revisi_expires_at: number | null;
      revisi_catatan: string;
      cabang_nama: string;
      slug: string;
      kategori: "individu" | "tim";
      kategori_opsi: string;
      peran_anggota_opsi: string;
      nama_tim_aktif: number;
      wajib_kk: number;
      wajib_naskah: number;
      batas_daerah: number;
    }>();

  if (!row) {
    return c.json({ ok: false, error: "Link revisi tidak valid atau sudah digunakan." }, 404);
  }

  if (!row.revisi_expires_at || row.revisi_expires_at < Date.now()) {
    return c.json(
      { ok: false, error: "Link revisi sudah kedaluwarsa. Hubungi panitia untuk meminta link baru." },
      410
    );
  }

  const { results: anggota } = await c.env.DB.prepare(
    `SELECT id, urutan, nama, asrama, nis, peran, kts_file_id
     FROM peserta_anggota
     WHERE pendaftaran_id = ?
     ORDER BY urutan ASC`
  )
    .bind(row.id)
    .all<{
      id: number;
      urutan: number;
      nama: string;
      asrama: string;
      nis: string;
      peran: string;
      kts_file_id: string;
    }>();

  const settings = await getSettingsMap(c.env.DB);

  // Tidak pernah mengembalikan URL Drive atau file_id privat pada endpoint publik
  return c.json({
    ok: true,
    judul_acara: settings.judul_acara || "Musabaqah Akhirus Sanah (MAS)",
    revisi: {
      kode_pendaftaran: row.kode_pendaftaran,
      daerah: row.daerah,
      cabang_nama: row.cabang_nama,
      slug: row.slug,
      kategori: row.kategori,
      kategori_pilihan: row.kategori_pilihan || "",
      kategori_opsi_list: parseOpsiList(row.kategori_opsi),
      peran_anggota_list: row.kategori === "tim" ? parseOpsiList(row.peran_anggota_opsi) : [],
      nama_tim: row.nama_tim || "",
      nama_tim_aktif: row.nama_tim_aktif === 1,
      wajib_naskah: row.wajib_naskah === 1,
      has_naskah: Boolean(row.naskah_file_id),
      naskah_nama_file: row.naskah_nama_file || null,
      revisi_catatan: row.revisi_catatan || "",
      expires_at: row.revisi_expires_at,
      anggota: anggota.map((a) => ({
        id: a.id,
        urutan: a.urutan,
        nama: a.nama,
        asrama: a.asrama,
        nis: a.nis,
        peran: a.peran || "",
      })),
    },
  });
});

publicRoutes.post("/revisi/:token", async (c) => {
  const token = cleanText(c.req.param("token"), 128);
  if (!token || !/^[A-Za-z0-9_-]{16,}$/.test(token)) {
    return c.json({ ok: false, error: "Link revisi tidak valid atau sudah digunakan." }, 404);
  }

  const tokenHash = await hashRevisionToken(token);
  const row = await c.env.DB.prepare(
    `SELECT id, revisi_expires_at
     FROM pendaftaran
     WHERE revisi_token_hash = ?`
  )
    .bind(tokenHash)
    .first<{ id: number; revisi_expires_at: number | null }>();

  if (!row) {
    return c.json({ ok: false, error: "Link revisi tidak valid atau sudah digunakan." }, 404);
  }
  if (!row.revisi_expires_at || row.revisi_expires_at < Date.now()) {
    return c.json(
      { ok: false, error: "Link revisi sudah kedaluwarsa. Hubungi panitia untuk meminta link baru." },
      410
    );
  }

  let formData: FormData;
  try {
    formData = await c.req.formData();
  } catch {
    return c.json({ ok: false, error: "Payload harus berupa multipart/form-data." }, 400);
  }

  try {
    const result = await applyRegistrationUpdate(c.env, {
      pendaftaranId: row.id,
      formData,
      mode: "revisi",
      expectedTokenHash: tokenHash,
    });
    return c.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof RegistrationUpdateError) {
      return c.json({ ok: false, error: err.message }, err.status as 400 | 404 | 409 | 410 | 500);
    }
    return c.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal menyimpan revisi." },
      500
    );
  }
});

async function resolveVerifiedAsramaDaerah(
  env: Env,
  rawToken: string
): Promise<{ ok: true; daerah: string } | { ok: false; status: 404 | 500; error: string }> {
  const token = cleanText(rawToken, 128);
  if (!token || !/^[A-Za-z0-9_-]{32,128}$/.test(token)) {
    return {
      ok: false,
      status: 404,
      error: "Link rekap asrama tidak valid atau telah dicabut panitia.",
    };
  }

  const tokenHash = await hashAsramaToken(token);
  const link = await env.DB.prepare(
    `SELECT daerah, token_nonce, created_at
     FROM asrama_links
     WHERE token_hash = ?`
  )
    .bind(tokenHash)
    .first<{ daerah: string; token_nonce: string; created_at: string }>();

  if (!link) {
    return {
      ok: false,
      status: 404,
      error: "Link rekap asrama tidak valid atau telah dicabut panitia.",
    };
  }

  let valid = false;
  try {
    valid = await verifyAsramaToken(link.daerah, link.token_nonce, token, env.SESSION_SECRET);
  } catch {
    return { ok: false, status: 500, error: "Konfigurasi server belum siap." };
  }
  if (!valid) {
    return {
      ok: false,
      status: 404,
      error: "Link rekap asrama tidak valid atau telah dicabut panitia.",
    };
  }

  return { ok: true, daerah: link.daerah };
}

publicRoutes.get("/asrama/:token", async (c) => {
  c.header("Cache-Control", "no-store, no-cache, must-revalidate");
  c.header("Pragma", "no-cache");

  const resolved = await resolveVerifiedAsramaDaerah(c.env, c.req.param("token") ?? "");
  if (!resolved.ok) {
    return c.json({ ok: false, error: resolved.error }, resolved.status);
  }

  const settings = await getSettingsMap(c.env.DB);
  const daerah = resolved.daerah;
  const label = formatAsramaLabel(daerah);

  const { results: rows } = await c.env.DB.prepare(
    `SELECT
       p.id,
       p.kode_pendaftaran,
       p.cabang_id,
       c.nama AS cabang_nama,
       c.kategori,
       c.wajib_kk,
       c.wajib_naskah,
       p.kategori_pilihan,
       p.nama_tim,
       p.nama_utama,
       p.asrama_utama,
       p.nis_utama,
       p.status,
       p.revisi_catatan,
       p.kk_file_id,
       p.naskah_file_id,
       p.naskah_nama_file,
       p.created_at,
       p.updated_at
     FROM pendaftaran p
     JOIN cabang_lomba c ON c.id = p.cabang_id
     WHERE p.daerah = ?
     ORDER BY c.nama ASC, p.created_at DESC, p.id DESC`
  )
    .bind(daerah)
    .all<{
      id: number;
      kode_pendaftaran: string;
      cabang_id: number;
      cabang_nama: string;
      kategori: string;
      wajib_kk: number;
      wajib_naskah: number;
      kategori_pilihan: string | null;
      nama_tim: string | null;
      nama_utama: string;
      asrama_utama: string;
      nis_utama: string;
      status: string;
      revisi_catatan: string;
      kk_file_id: string | null;
      naskah_file_id: string | null;
      naskah_nama_file: string | null;
      created_at: string;
      updated_at: string | null;
    }>();

  const { results: anggotaRows } = await c.env.DB.prepare(
    `SELECT
       a.pendaftaran_id,
       a.urutan,
       a.nama,
       a.asrama,
       a.peran,
       a.nis,
       a.kts_file_id
     FROM peserta_anggota a
     JOIN pendaftaran p ON p.id = a.pendaftaran_id
     WHERE p.daerah = ?
     ORDER BY a.pendaftaran_id ASC, a.urutan ASC`
  )
    .bind(daerah)
    .all<{
      pendaftaran_id: number;
      urutan: number;
      nama: string;
      asrama: string;
      peran: string | null;
      nis: string;
      kts_file_id: string | null;
    }>();

  const anggotaMap = new Map<
    number,
    Array<{
      urutan: number;
      nama: string;
      asrama: string;
      peran: string | null;
      nis_masked: string;
      has_kts: boolean;
    }>
  >();
  for (const a of anggotaRows) {
    const list = anggotaMap.get(a.pendaftaran_id) ?? [];
    list.push({
      urutan: a.urutan,
      nama: a.nama,
      asrama: a.asrama,
      peran: a.peran,
      nis_masked: maskNis(a.nis),
      has_kts: Boolean(a.kts_file_id),
    });
    anggotaMap.set(a.pendaftaran_id, list);
  }

  const ringkasan = {
    total: rows.length,
    terdaftar: 0,
    terverifikasi: 0,
    ditolak: 0,
    menunggu_revisi: 0,
  };

  const countByCabang = new Map<string, number>();
  const peserta = rows.map((r) => {
    if (r.status === "terverifikasi") ringkasan.terverifikasi++;
    else if (r.status === "ditolak") ringkasan.ditolak++;
    else if (r.status === "menunggu_revisi") ringkasan.menunggu_revisi++;
    else ringkasan.terdaftar++;

    const key = `${r.cabang_id}::${r.kategori_pilihan || ""}`;
    countByCabang.set(key, (countByCabang.get(key) ?? 0) + 1);

    const anggota = anggotaMap.get(r.id) ?? [];
    const hasAllKts = anggota.length > 0 && anggota.every((a) => a.has_kts);
    const hasNaskah = r.wajib_naskah ? Boolean(r.naskah_file_id) : true;

    return {
      id: r.id,
      kode_pendaftaran: r.kode_pendaftaran,
      cabang_id: r.cabang_id,
      cabang_nama: r.cabang_nama,
      kategori: r.kategori,
      kategori_pilihan: r.kategori_pilihan || "",
      nama_tim: r.nama_tim || "",
      nama_utama: r.nama_utama,
      asrama_utama: r.asrama_utama,
      nis_utama_masked: maskNis(r.nis_utama),
      status: r.status,
      revisi_catatan: r.status === "menunggu_revisi" ? r.revisi_catatan || "" : "",
      berkas: {
        kts: hasAllKts,
        kk: Boolean(r.kk_file_id),
        naskah: Boolean(r.naskah_file_id),
        wajib_naskah: Boolean(r.wajib_naskah),
        naskah_nama_file: r.naskah_nama_file || "",
        lengkap: hasNaskah,
      },
      anggota,
      created_at: r.created_at,
      updated_at: r.updated_at,
    };
  });

  const { results: activeCabang } = await c.env.DB.prepare(
    `SELECT id, nama, kategori, kategori_opsi, batas_daerah
     FROM cabang_lomba
     WHERE aktif = 1
     ORDER BY nama ASC`
  ).all<{
    id: number;
    nama: string;
    kategori: string;
    kategori_opsi: string;
    batas_daerah: number;
  }>();

  const sisaKuota = activeCabang.map((cab) => {
    const opsiList = parseOpsiList(cab.kategori_opsi);
    if (opsiList.length === 0) {
      const terpakai = countByCabang.get(`${cab.id}::`) ?? 0;
      return {
        cabang_id: cab.id,
        cabang_nama: cab.nama,
        kategori: cab.kategori,
        batas_daerah: cab.batas_daerah,
        terpakai,
        sisa: cab.batas_daerah > 0 ? Math.max(0, cab.batas_daerah - terpakai) : null,
        opsi: [] as Array<{ label: string; terpakai: number; sisa: number | null }>,
      };
    }

    const opsi = opsiList.map((opt) => {
      const terpakai = countByCabang.get(`${cab.id}::${opt}`) ?? 0;
      return {
        label: opt,
        terpakai,
        sisa: cab.batas_daerah > 0 ? Math.max(0, cab.batas_daerah - terpakai) : null,
      };
    });
    const totalTerpakai = opsi.reduce((sum, o) => sum + o.terpakai, 0);
    return {
      cabang_id: cab.id,
      cabang_nama: cab.nama,
      kategori: cab.kategori,
      batas_daerah: cab.batas_daerah,
      terpakai: totalTerpakai,
      sisa: null as number | null,
      opsi,
    };
  });

  return c.json({
    ok: true,
    judul_acara: settings.judul_acara || "Musabaqah Akhirus Sanah (MAS)",
    daerah,
    label,
    diperbarui_pada: new Date().toISOString(),
    ringkasan,
    peserta,
    sisa_kuota: sisaKuota,
  });
});

// Proxy media khusus rekap asrama agar koordinator dapat memeriksa berkas tanpa membuka URL Drive/file_id
async function serveAsramaMedia(
  c: import("hono").Context<{ Bindings: Env; Variables: Variables }>,
  kind: string,
  urutanRaw?: string
) {
  c.header("Cache-Control", "private, no-store, no-cache, must-revalidate");
  c.header("Pragma", "no-cache");

  const resolved = await resolveVerifiedAsramaDaerah(c.env, c.req.param("token") ?? "");
  if (!resolved.ok) {
    return c.json({ ok: false, error: resolved.error }, resolved.status);
  }

  const pendaftaranId = Number(c.req.param("pendaftaranId"));
  if (!Number.isInteger(pendaftaranId) || pendaftaranId <= 0) {
    return c.json({ ok: false, error: "ID pendaftaran tidak valid." }, 400);
  }

  let fileId: string | null = null;
  if (kind === "kk" || kind === "naskah") {
    const col = kind === "kk" ? "kk_file_id" : "naskah_file_id";
    const row = await c.env.DB.prepare(
      `SELECT ${col} AS file_id
       FROM pendaftaran
       WHERE id = ? AND daerah = ?`
    )
      .bind(pendaftaranId, resolved.daerah)
      .first<{ file_id: string | null }>();
    fileId = row?.file_id ?? null;
  } else if (kind === "kts") {
    const urutan = Number(urutanRaw);
    if (!Number.isInteger(urutan) || urutan <= 0) {
      return c.json({ ok: false, error: "Nomor urutan anggota tidak valid." }, 400);
    }
    const row = await c.env.DB.prepare(
      `SELECT a.kts_file_id AS file_id
       FROM peserta_anggota a
       JOIN pendaftaran p ON p.id = a.pendaftaran_id
       WHERE p.id = ? AND p.daerah = ? AND a.urutan = ?`
    )
      .bind(pendaftaranId, resolved.daerah, urutan)
      .first<{ file_id: string | null }>();
    fileId = row?.file_id ?? null;
  } else {
    return c.json({ ok: false, error: "Jenis berkas tidak valid." }, 400);
  }

  if (!fileId) {
    return c.json({ ok: false, error: "Berkas tidak ditemukan." }, 404);
  }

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
        "Content-Disposition": `inline; filename="${safeFileName}"`,
        "Cache-Control": "private, no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memuat berkas.";
    return c.json({ ok: false, error: msg }, 502);
  }
}

publicRoutes.get("/asrama/:token/media/:pendaftaranId/kk", (c) =>
  serveAsramaMedia(c, "kk")
);
publicRoutes.get("/asrama/:token/media/:pendaftaranId/naskah", (c) =>
  serveAsramaMedia(c, "naskah")
);
publicRoutes.get("/asrama/:token/media/:pendaftaranId/kts/:urutan", (c) =>
  serveAsramaMedia(c, "kts", c.req.param("urutan"))
);
