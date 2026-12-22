import type { Env } from "../types";
import {
  cleanText,
  isValidAsramaForDaerah,
  isValidNis,
  parseDaerahList,
  parseOpsiList,
  validateImageFile,
  validateNaskahFile,
  type ValidatedFile,
} from "./security";
import { deleteFromGDrive, uploadToGDrive } from "./gdrive";
import { lookupSantri } from "./santri";

export class RegistrationUpdateError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashRevisionToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bufferToHex(digest);
}

export async function generateRevisionToken(): Promise<{
  token: string;
  tokenHash: string;
}> {
  const raw = crypto.getRandomValues(new Uint8Array(24));
  const token = bytesToBase64Url(raw);
  const tokenHash = await hashRevisionToken(token);
  return { token, tokenHash };
}

interface ExistingRegistrationRow {
  id: number;
  kode_pendaftaran: string;
  daerah: string;
  cabang_id: number;
  kategori_pilihan: string;
  nama_tim: string | null;
  nama_utama: string;
  asrama_utama: string;
  nis_utama: string;
  kk_file_id: string | null;
  kk_drive_url: string | null;
  naskah_file_id: string | null;
  naskah_drive_url: string | null;
  naskah_nama_file: string | null;
  status: string;
  revisi_token_hash: string | null;
  revisi_expires_at: number | null;
  cabang_nama: string;
  cabang_slug: string;
  kategori: "individu" | "tim";
  kategori_opsi: string;
  peran_anggota_opsi: string;
  nama_tim_aktif: number;
  wajib_kk: number;
  wajib_naskah: number;
  batas_daerah: number;
}

interface ExistingMemberRow {
  id: number;
  urutan: number;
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
  kts_file_id: string;
  kts_drive_url: string;
}

export interface ApplyRegistrationUpdateOptions {
  pendaftaranId: number;
  formData: FormData;
  mode: "admin" | "revisi";
  expectedTokenHash?: string;
}

export interface ApplyRegistrationUpdateResult {
  kode_pendaftaran: string;
  updated_at: string;
  replaced_files: number;
  cleanup_failed?: number;
}

function getOptionalFile(formData: FormData, key: string): File | null {
  const entry = formData.get(key);
  if (entry instanceof File && entry.size > 0) {
    return entry;
  }
  return null;
}

export async function applyRegistrationUpdate(
  env: Env,
  options: ApplyRegistrationUpdateOptions
): Promise<ApplyRegistrationUpdateResult> {
  const { pendaftaranId, formData, mode, expectedTokenHash } = options;

  const existing = await env.DB.prepare(
    `SELECT p.id, p.kode_pendaftaran, p.daerah, p.cabang_id, p.kategori_pilihan, p.nama_tim,
            p.nama_utama, p.asrama_utama, p.nis_utama,
            p.kk_file_id, p.kk_drive_url, p.naskah_file_id, p.naskah_drive_url, p.naskah_nama_file,
            p.status, p.revisi_token_hash, p.revisi_expires_at,
            c.nama AS cabang_nama, c.slug AS cabang_slug, c.kategori,
            c.kategori_opsi, c.peran_anggota_opsi, c.nama_tim_aktif,
            c.wajib_kk, c.wajib_naskah, c.batas_daerah
     FROM pendaftaran p
     JOIN cabang_lomba c ON c.id = p.cabang_id
     WHERE p.id = ?`
  )
    .bind(pendaftaranId)
    .first<ExistingRegistrationRow>();

  if (!existing) {
    throw new RegistrationUpdateError(404, "Data pendaftaran tidak ditemukan.");
  }

  if (mode === "revisi") {
    if (!expectedTokenHash || existing.revisi_token_hash !== expectedTokenHash) {
      throw new RegistrationUpdateError(404, "Link revisi tidak valid atau sudah digunakan.");
    }
    if (!existing.revisi_expires_at || existing.revisi_expires_at < Date.now()) {
      throw new RegistrationUpdateError(
        410,
        "Link revisi sudah kedaluwarsa. Silakan hubungi panitia untuk mendapatkan link baru."
      );
    }
  }

  const { results: existingMembers } = await env.DB.prepare(
    `SELECT id, urutan, nama, asrama, nis, peran,
            tempat_lahir, tanggal_lahir, nama_ayah, alamat, kecamatan, kota,
            kts_file_id, kts_drive_url
     FROM peserta_anggota
     WHERE pendaftaran_id = ?
     ORDER BY urutan ASC`
  )
    .bind(pendaftaranId)
    .all<ExistingMemberRow>();

  if (existingMembers.length === 0) {
    throw new RegistrationUpdateError(400, "Data anggota pendaftaran tidak ditemukan.");
  }

  // Validasi kategori pilihan
  const opsiList = parseOpsiList(existing.kategori_opsi);
  const rawKategoriPilihan = cleanText(formData.get("kategori_pilihan"), 50);
  let kategoriPilihan = existing.kategori_pilihan || "";

  if (opsiList.length > 0) {
    const candidate = rawKategoriPilihan || existing.kategori_pilihan || "";
    const matched = opsiList.find((o) => o.toLowerCase() === candidate.toLowerCase());
    if (!matched) {
      throw new RegistrationUpdateError(
        400,
        `Kategori untuk ${existing.cabang_nama} wajib dipilih (${opsiList.join(", ")}).`
      );
    }
    kategoriPilihan = matched;
  } else {
    kategoriPilihan = "";
  }

  // Cek ulang kuota batas_daerah bila kategori_pilihan berubah
  if (
    existing.batas_daerah > 0 &&
    kategoriPilihan !== (existing.kategori_pilihan || "")
  ) {
    const conflict = await env.DB.prepare(
      `SELECT COUNT(*) AS total
       FROM pendaftaran
       WHERE daerah = ? AND cabang_id = ? AND kategori_pilihan = ? AND id != ?`
    )
      .bind(existing.daerah, existing.cabang_id, kategoriPilihan, existing.id)
      .first<{ total: number }>();

    if ((conflict?.total ?? 0) >= existing.batas_daerah) {
      const label = kategoriPilihan
        ? `${existing.cabang_nama} (${kategoriPilihan})`
        : existing.cabang_nama;
      throw new RegistrationUpdateError(
        409,
        `Kuota ${label} untuk Daerah ${existing.daerah} sudah penuh.`
      );
    }
  }

  // Validasi nama tim
  let namaTim: string | null = existing.nama_tim;
  if (existing.kategori === "tim" && existing.nama_tim_aktif === 1) {
    const cleanedTim = cleanText(formData.get("nama_tim"), 80);
    if (cleanedTim && cleanedTim.length < 2) {
      throw new RegistrationUpdateError(400, "Nama tim/regu minimal 2 karakter jika diisi.");
    }
    namaTim = cleanedTim || null;
  } else {
    namaTim = null;
  }

  // Validasi daftar anggota (jumlah & ID harus sama dengan data tersimpan)
  let rawAnggota: unknown;
  try {
    rawAnggota = JSON.parse(String(formData.get("anggota") || "[]"));
  } catch {
    throw new RegistrationUpdateError(400, "Format data peserta tidak valid.");
  }

  if (!Array.isArray(rawAnggota) || rawAnggota.length !== existingMembers.length) {
    throw new RegistrationUpdateError(
      400,
      "Jumlah anggota tidak dapat diubah saat edit. Hapus dan daftar ulang jika perlu menambah atau mengurangi anggota."
    );
  }

  const peranList =
    existing.kategori === "tim" ? parseOpsiList(existing.peran_anggota_opsi) : [];
  const memberById = new Map<number, ExistingMemberRow>();
  for (const m of existingMembers) {
    memberById.set(m.id, m);
  }

  const daerahSetting = await env.DB.prepare(
    "SELECT value FROM app_settings WHERE key = 'daerah_list'"
  ).first<{ value: string }>();
  const daerahList = parseDaerahList(daerahSetting?.value);

  const seenIds = new Set<number>();
  const seenNis = new Set<string>();
  const updatedMembers: Array<{
    existing: ExistingMemberRow;
    index: number;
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

  for (let i = 0; i < rawAnggota.length; i++) {
    const item = rawAnggota[i] as Record<string, unknown>;
    const rawId = Number(item?.id);
    const matchedMember =
      Number.isInteger(rawId) && rawId > 0 ? memberById.get(rawId) : existingMembers[i];

    if (!matchedMember || seenIds.has(matchedMember.id)) {
      throw new RegistrationUpdateError(400, `Data anggota ke-${i + 1} tidak cocok dengan data tersimpan.`);
    }
    seenIds.add(matchedMember.id);

    let nama = cleanText(item?.nama, 80);
    let asrama = cleanText(item?.asrama, 60);
    let nis = cleanText(item?.nis, 25);
    let tempat_lahir = matchedMember.tempat_lahir || "";
    let tanggal_lahir = matchedMember.tanggal_lahir || "";
    let nama_ayah = matchedMember.nama_ayah || "";
    let alamat = matchedMember.alamat || "";
    let kecamatan = matchedMember.kecamatan || "";
    let kota = matchedMember.kota || "";
    const rawPeran = cleanText(item?.peran, 40);
    let peran = matchedMember.peran || "";

    if (peranList.length > 0) {
      const candidatePeran = rawPeran || matchedMember.peran || "";
      const matchedPeran = peranList.find((p) => p.toLowerCase() === candidatePeran.toLowerCase());
      if (!matchedPeran) {
        throw new RegistrationUpdateError(
          400,
          `Kategori / peran peserta ke-${i + 1} wajib dipilih (${peranList.join(", ")}).`
        );
      }
      peran = matchedPeran;
    } else {
      peran = "";
    }

    // Lewat link revisi, identitas hanya boleh berubah dengan mengambil ulang data sip3
    if (mode === "revisi") {
      if (nis === matchedMember.nis && item?.perbarui !== true) {
        nama = matchedMember.nama;
        asrama = matchedMember.asrama;
      } else {
        const result = await lookupSantri(env, nis, daerahList);
        if (!result.ok) {
          throw new RegistrationUpdateError(result.status, `Peserta ke-${i + 1}: ${result.error}`);
        }
        if (result.santri.daerah !== existing.daerah) {
          throw new RegistrationUpdateError(
            400,
            `${result.santri.nama} berasal dari Daerah ${result.santri.daerah}, bukan Daerah ${existing.daerah}.`
          );
        }
        ({ nama, asrama, nis, tempat_lahir, tanggal_lahir, nama_ayah, alamat, kecamatan, kota } =
          result.santri);
      }
    } else if (nis !== matchedMember.nis) {
      // Admin mengganti NIS: biodata santri sebelumnya tidak boleh terbawa ke santri baru
      const result = await lookupSantri(env, nis, daerahList);
      const biodata = result.ok ? result.santri : null;
      tempat_lahir = biodata?.tempat_lahir ?? "";
      tanggal_lahir = biodata?.tanggal_lahir ?? "";
      nama_ayah = biodata?.nama_ayah ?? "";
      alamat = biodata?.alamat ?? "";
      kecamatan = biodata?.kecamatan ?? "";
      kota = biodata?.kota ?? "";
    }

    if (nama.length < 2) {
      throw new RegistrationUpdateError(400, `Nama peserta ke-${i + 1} minimal 2 karakter.`);
    }
    if (asrama.length < 2) {
      throw new RegistrationUpdateError(400, `Asrama peserta ke-${i + 1} wajib diisi.`);
    }
    if (mode === "admin" && !isValidAsramaForDaerah(asrama, existing.daerah)) {
      throw new RegistrationUpdateError(
        400,
        `Asrama / Kamar peserta ke-${i + 1} harus diawali kode Daerah ${existing.daerah} (contoh: ${existing.daerah}-1, ${existing.daerah} 2, ${existing.daerah}01).`
      );
    }
    if (!isValidNis(nis)) {
      throw new RegistrationUpdateError(
        400,
        `NIS peserta ke-${i + 1} tidak valid (4-25 karakter huruf/angka sesuai KTS).`
      );
    }
    const nisKey = nis.toLowerCase();
    if (seenNis.has(nisKey)) {
      throw new RegistrationUpdateError(400, `NIS ${nis} duplikat di dalam tim yang sama.`);
    }
    seenNis.add(nisKey);

    updatedMembers.push({
      existing: matchedMember,
      index: i,
      nama,
      asrama,
      nis,
      peran,
      tempat_lahir,
      tanggal_lahir,
      nama_ayah,
      alamat,
      kecamatan,
      kota,
    });
  }

  // Validasi file opsional sebelum upload ke Google Drive
  const newKtsFiles: Array<ValidatedFile | null> = [];
  let newKkFile: ValidatedFile | null = null;
  let newNaskahFile: ValidatedFile | null = null;
  let newNaskahOriginalName = "";

  try {
    for (let i = 0; i < updatedMembers.length; i++) {
      const m = updatedMembers[i];
      const byIndex = getOptionalFile(formData, `kts_${i}`);
      const byId = getOptionalFile(formData, `kts_id_${m.existing.id}`);
      const file = mode === "admin" ? byId || byIndex : null;
      if (file) {
        newKtsFiles.push(await validateImageFile(file, `Foto KTS peserta ke-${i + 1}`));
      } else {
        newKtsFiles.push(null);
      }
    }

    const kkEntry = mode === "admin" ? getOptionalFile(formData, "kk") : null;
    if (kkEntry) {
      newKkFile = await validateImageFile(kkEntry, "Foto Kartu Keluarga (KK)");
    }

    const naskahEntry = getOptionalFile(formData, "naskah");
    if (naskahEntry) {
      newNaskahFile = await validateNaskahFile(naskahEntry);
      newNaskahOriginalName = cleanText(naskahEntry.name, 100) || `naskah.${newNaskahFile.ext}`;
    }
  } catch (err) {
    throw new RegistrationUpdateError(
      400,
      err instanceof Error ? err.message : "File unggahan tidak valid."
    );
  }

  // Pertahankan folder Drive asal agar semua berkas tetap di 1 folder yang sama
  const daerahFolder = `Daerah ${existing.daerah}`;
  const branchFolder = existing.kategori_pilihan
    ? `${existing.cabang_nama} - ${existing.kategori_pilihan}`
    : existing.cabang_nama;
  const regFolder = `${existing.nama_utama} (${existing.kode_pendaftaran})`;
  const revSuffix = `rev-${Date.now()}`;

  const newlyUploadedFileIds: string[] = [];
  const oldFileIdsToTrash: string[] = [];
  let d1Committed = false;

  try {
    const memberFileUpdates: Array<{ fileId: string; driveUrl: string }> = [];
    for (let i = 0; i < updatedMembers.length; i++) {
      const m = updatedMembers[i];
      const newFile = newKtsFiles[i];
      if (!newFile) {
        memberFileUpdates.push({
          fileId: m.existing.kts_file_id,
          driveUrl: m.existing.kts_drive_url,
        });
        continue;
      }
      const uploaded = await uploadToGDrive(env, {
        buffer: newFile.buffer,
        mimeType: newFile.mimeType,
        fileName: `KTS-${m.existing.urutan}-${m.nis}-${revSuffix}.${newFile.ext}`,
        daerahFolder,
        branchFolder,
        regFolder,
      });
      newlyUploadedFileIds.push(uploaded.fileId);
      if (m.existing.kts_file_id && m.existing.kts_file_id !== uploaded.fileId) {
        oldFileIdsToTrash.push(m.existing.kts_file_id);
      }
      memberFileUpdates.push(uploaded);
    }

    let kkFileId = existing.kk_file_id;
    let kkDriveUrl = existing.kk_drive_url;
    if (newKkFile) {
      const uploaded = await uploadToGDrive(env, {
        buffer: newKkFile.buffer,
        mimeType: newKkFile.mimeType,
        fileName: `KK-${existing.kode_pendaftaran}-${revSuffix}.${newKkFile.ext}`,
        daerahFolder,
        branchFolder,
        regFolder,
      });
      newlyUploadedFileIds.push(uploaded.fileId);
      if (existing.kk_file_id && existing.kk_file_id !== uploaded.fileId) {
        oldFileIdsToTrash.push(existing.kk_file_id);
      }
      kkFileId = uploaded.fileId;
      kkDriveUrl = uploaded.driveUrl;
    }

    let naskahFileId = existing.naskah_file_id;
    let naskahDriveUrl = existing.naskah_drive_url;
    let naskahNamaFile = existing.naskah_nama_file;
    if (newNaskahFile) {
      const uploaded = await uploadToGDrive(env, {
        buffer: newNaskahFile.buffer,
        mimeType: newNaskahFile.mimeType,
        fileName: `Naskah-${existing.kode_pendaftaran}-${revSuffix}.${newNaskahFile.ext}`,
        daerahFolder,
        branchFolder,
        regFolder,
      });
      newlyUploadedFileIds.push(uploaded.fileId);
      if (existing.naskah_file_id && existing.naskah_file_id !== uploaded.fileId) {
        oldFileIdsToTrash.push(existing.naskah_file_id);
      }
      naskahFileId = uploaded.fileId;
      naskahDriveUrl = uploaded.driveUrl;
      naskahNamaFile = newNaskahOriginalName;
    }

    // Tentukan anggota utama berdasarkan urutan === 1 (fallback elemen pertama)
    const utama =
      updatedMembers.find((m) => m.existing.urutan === 1) ?? updatedMembers[0];

    const updatedAtIso = new Date().toISOString();

    if (mode === "revisi") {
      // Satu transaksi atomik D1: cegah race condition & update parsial antara pendaftaran dan anggota
      const regStatement = env.DB.prepare(
        `UPDATE pendaftaran
         SET kategori_pilihan = ?,
             nama_tim = ?,
             nama_utama = ?,
             asrama_utama = ?,
             nis_utama = ?,
             kk_file_id = ?,
             kk_drive_url = ?,
             naskah_file_id = ?,
             naskah_drive_url = ?,
             naskah_nama_file = ?,
             status = 'terdaftar',
             revisi_token_hash = NULL,
             revisi_expires_at = NULL,
             updated_at = ?
         WHERE id = ? AND revisi_token_hash = ?`
      ).bind(
        kategoriPilihan,
        namaTim,
        utama.nama,
        utama.asrama,
        utama.nis,
        kkFileId,
        kkDriveUrl,
        naskahFileId,
        naskahDriveUrl,
        naskahNamaFile,
        updatedAtIso,
        existing.id,
        expectedTokenHash
      );

      const memberStatements = updatedMembers.map((m, idx) =>
        env.DB.prepare(
          `UPDATE peserta_anggota
           SET nama = ?, asrama = ?, nis = ?, peran = ?,
               tempat_lahir = ?, tanggal_lahir = ?, nama_ayah = ?, alamat = ?, kecamatan = ?, kota = ?,
               kts_file_id = ?, kts_drive_url = ?
           WHERE id = ? AND pendaftaran_id = ?
             AND EXISTS (
               SELECT 1 FROM pendaftaran
               WHERE id = ? AND revisi_token_hash IS NULL AND updated_at = ?
             )`
        ).bind(
          m.nama,
          m.asrama,
          m.nis,
          m.peran,
          m.tempat_lahir,
          m.tanggal_lahir,
          m.nama_ayah,
          m.alamat,
          m.kecamatan,
          m.kota,
          memberFileUpdates[idx].fileId,
          memberFileUpdates[idx].driveUrl,
          m.existing.id,
          existing.id,
          existing.id,
          updatedAtIso
        )
      );

      const batchResults = await env.DB.batch([regStatement, ...memberStatements]);
      if ((batchResults[0]?.meta?.changes ?? 0) === 0) {
        throw new RegistrationUpdateError(
          409,
          "Link revisi sudah digunakan atau dicabut oleh panitia."
        );
      }
    } else {
      const regStatement = env.DB.prepare(
        `UPDATE pendaftaran
         SET kategori_pilihan = ?,
             nama_tim = ?,
             nama_utama = ?,
             asrama_utama = ?,
             nis_utama = ?,
             kk_file_id = ?,
             kk_drive_url = ?,
             naskah_file_id = ?,
             naskah_drive_url = ?,
             naskah_nama_file = ?,
             updated_at = ?
         WHERE id = ?`
      ).bind(
        kategoriPilihan,
        namaTim,
        utama.nama,
        utama.asrama,
        utama.nis,
        kkFileId,
        kkDriveUrl,
        naskahFileId,
        naskahDriveUrl,
        naskahNamaFile,
        updatedAtIso,
        existing.id
      );

      const memberStatements = updatedMembers.map((m, idx) =>
        env.DB.prepare(
          `UPDATE peserta_anggota
           SET nama = ?, asrama = ?, nis = ?, peran = ?,
               tempat_lahir = ?, tanggal_lahir = ?, nama_ayah = ?, alamat = ?, kecamatan = ?, kota = ?,
               kts_file_id = ?, kts_drive_url = ?
           WHERE id = ? AND pendaftaran_id = ?`
        ).bind(
          m.nama,
          m.asrama,
          m.nis,
          m.peran,
          m.tempat_lahir,
          m.tanggal_lahir,
          m.nama_ayah,
          m.alamat,
          m.kecamatan,
          m.kota,
          memberFileUpdates[idx].fileId,
          memberFileUpdates[idx].driveUrl,
          m.existing.id,
          existing.id
        )
      );

      await env.DB.batch([regStatement, ...memberStatements]);
    }

    d1Committed = true;

    // Setelah D1 berhasil diperbarui, pindahkan file lama ke Trash Google Drive
    let cleanupFailed = 0;
    if (oldFileIdsToTrash.length > 0) {
      const deleteResults = await Promise.all(
        oldFileIdsToTrash.map((id) => deleteFromGDrive(env, id))
      );
      cleanupFailed = deleteResults.filter((ok) => !ok).length;
      if (cleanupFailed > 0) {
        console.warn(
          `[revisi] ${cleanupFailed}/${oldFileIdsToTrash.length} berkas lama gagal dipindahkan ke Trash Drive untuk ${existing.kode_pendaftaran}.`
        );
      }
    }

    return {
      kode_pendaftaran: existing.kode_pendaftaran,
      updated_at: updatedAtIso,
      replaced_files: oldFileIdsToTrash.length,
      ...(cleanupFailed > 0 ? { cleanup_failed: cleanupFailed } : {}),
    };
  } catch (err) {
    // Rollback file baru jika D1 belum ter-commit (termasuk bila melempar RegistrationUpdateError)
    if (!d1Committed && newlyUploadedFileIds.length > 0) {
      await Promise.all(newlyUploadedFileIds.map((id) => deleteFromGDrive(env, id)));
    }
    if (err instanceof RegistrationUpdateError) {
      throw err;
    }
    throw new RegistrationUpdateError(
      500,
      err instanceof Error ? err.message : "Terjadi kesalahan saat memperbarui data pendaftaran."
    );
  }
}
