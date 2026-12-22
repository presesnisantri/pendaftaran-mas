import type { Env } from "../types";
import { cleanText, isValidNis, normalizeDaerah } from "./security";

export interface SantriProfile {
  nis: string;
  nama: string;
  daerah: string;
  asrama: string;
  tempat_lahir: string;
  tanggal_lahir: string;
  nama_ayah: string;
  alamat: string;
  kecamatan: string;
  kota: string;
}

export type SantriLookupResult =
  | { ok: true; santri: SantriProfile }
  | { ok: false; status: 400 | 404 | 422 | 502 | 503; error: string };

const LOOKUP_TIMEOUT_MS = 5000;

const UNAVAILABLE: SantriLookupResult = {
  ok: false,
  status: 502,
  error: "Server data santri sedang bermasalah. Coba lagi beberapa saat, atau hubungi panitia.",
};

/**
 * Mengambil santri aktif dari sip3 berdasarkan NIS dan memastikan ia boleh mendaftar:
 * putra, sudah punya kamar, dan daerahnya ada di daftar daerah aktif.
 */
export async function lookupSantri(
  env: Env,
  nis: string,
  daerahList: readonly string[]
): Promise<SantriLookupResult> {
  if (!isValidNis(nis)) {
    return {
      ok: false,
      status: 400,
      error: "Format NIS tidak valid (4-25 karakter huruf/angka sesuai KTS).",
    };
  }

  const apiUrl = env.SANTRI_API_URL?.trim();
  const apiKey = env.SANTRI_API_KEY?.trim();
  if (!apiUrl || !apiKey) {
    console.error("[santri] SANTRI_API_URL / SANTRI_API_KEY belum dikonfigurasi.");
    return {
      ok: false,
      status: 503,
      error: "Layanan data santri belum terhubung. Hubungi panitia.",
    };
  }

  let data: Record<string, unknown> | undefined;
  try {
    const url = new URL(apiUrl);
    url.searchParams.set("nis", nis);
    const res = await fetch(url, {
      headers: { Accept: "application/json", Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    const body = (await res.json().catch(() => null)) as {
      success?: boolean;
      data?: Record<string, unknown>;
    } | null;

    // 404 tanpa body sip3 berarti URL salah, bukan santri yang tidak ada
    if (res.status === 404 && body?.success === false) {
      return {
        ok: false,
        status: 404,
        error: "NIS tidak ditemukan di data santri aktif. Periksa kembali NIS, atau hubungi panitia.",
      };
    }
    if (!res.ok) {
      console.error(`[santri] sip3 membalas HTTP ${res.status}.`);
      return UNAVAILABLE;
    }
    data = body?.data;
  } catch (err) {
    console.error("[santri] Gagal menghubungi sip3:", err instanceof Error ? err.message : err);
    return UNAVAILABLE;
  }

  const nama = cleanText(data?.nama, 80);
  if (!data || !nama) {
    console.error("[santri] Format respons sip3 tidak dikenali.");
    return UNAVAILABLE;
  }
  if (data.jenis_kelamin !== "L") {
    return { ok: false, status: 422, error: "Lomba ini hanya untuk santri putra." };
  }

  const rawDaerah = cleanText(data.daerah, 20);
  const asrama = cleanText(data.asrama, 60);
  if (!rawDaerah || !asrama) {
    return {
      ok: false,
      status: 422,
      error: `${nama} belum tercatat di daerah/kamar mana pun. Hubungi panitia.`,
    };
  }
  const daerah = normalizeDaerah(rawDaerah, daerahList);
  if (!daerah) {
    return {
      ok: false,
      status: 422,
      error: `Daerah ${rawDaerah} tidak termasuk peserta lomba ini. Hubungi panitia.`,
    };
  }

  const tempat_lahir = cleanText(data.tempat_lahir, 80);
  const tanggal_lahir = cleanText(data.tanggal_lahir, 30);
  const nama_ayah = cleanText(data.nama_ayah, 100);
  const alamat = cleanText(data.alamat, 250);
  const kecamatan = cleanText(data.kecamatan, 80);
  const kota = cleanText(data.kota, 80);

  return {
    ok: true,
    santri: {
      nis: cleanText(data.nis, 25) || nis,
      nama,
      daerah,
      asrama,
      tempat_lahir,
      tanggal_lahir,
      nama_ayah,
      alamat,
      kecamatan,
      kota,
    },
  };
}
