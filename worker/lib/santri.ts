import type { Env } from "../types";
import { cleanText, isValidNis, normalizeDaerah } from "./security";

export interface SantriBiodata {
  tempat_lahir: string;
  tanggal_lahir: string;
  nama_ayah: string;
  alamat: string;
  kecamatan: string;
  kota: string;
}

export interface SantriProfile extends SantriBiodata {
  nis: string;
  nama: string;
  daerah: string;
  asrama: string;
  /** URL foto di sip3, kosong bila tidak ada */
  foto: string;
}

interface SantriRecord extends SantriProfile {
  jenis_kelamin: unknown;
  /** false bila sip3 masih versi lama yang belum mengirim biodata */
  biodataTersedia: boolean;
}

type NotFoundReason = "not_found" | "unverified" | "dropped_out";

type LookupFailure = {
  ok: false;
  status: 400 | 404 | 422 | 502 | 503;
  error: string;
  /** Hanya terisi untuk status 404 */
  reason?: NotFoundReason;
};

export type SantriLookupResult = { ok: true; santri: SantriProfile } | LookupFailure;

const LOOKUP_TIMEOUT_MS = 5000;

const UNAVAILABLE: LookupFailure = {
  ok: false,
  status: 502,
  error: "Server data santri sedang bermasalah. Coba lagi beberapa saat, atau hubungi panitia.",
};

const NOT_FOUND_ERRORS: Record<NotFoundReason, string> = {
  not_found: "NIS tidak ditemukan di data santri. Periksa kembali NIS, atau hubungi panitia.",
  unverified: "NIS terdaftar, tetapi santri belum diverifikasi di SIP. Hubungi panitia.",
  dropped_out: "NIS ini tercatat sebagai santri yang sudah keluar. Hubungi panitia jika keliru.",
};

function photoUrl(value: unknown): string {
  return typeof value === "string" && /^https?:\/\//.test(value) ? value : "";
}

/** Mengambil data santri aktif apa adanya dari sip3, tanpa memeriksa syarat lomba. */
export async function fetchSantri(
  env: Env,
  nis: string
): Promise<{ ok: true; santri: SantriRecord } | LookupFailure> {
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
      reason?: string;
      data?: Record<string, unknown>;
    } | null;

    // 404 tanpa body sip3 berarti URL salah, bukan santri yang tidak ada
    if (res.status === 404 && body?.success === false) {
      // sip3 versi lama belum mengirim reason
      const reason: NotFoundReason =
        body.reason === "unverified" || body.reason === "dropped_out" ? body.reason : "not_found";
      return { ok: false, status: 404, error: NOT_FOUND_ERRORS[reason], reason };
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

  return {
    ok: true,
    santri: {
      nis: cleanText(data.nis, 25) || nis,
      nama,
      jenis_kelamin: data.jenis_kelamin,
      daerah: cleanText(data.daerah, 20),
      asrama: cleanText(data.asrama, 60),
      tempat_lahir: cleanText(data.tempat_lahir, 80),
      tanggal_lahir: cleanText(data.tanggal_lahir, 30),
      nama_ayah: cleanText(data.nama_ayah, 100),
      alamat: cleanText(data.alamat, 250),
      kecamatan: cleanText(data.kecamatan, 80),
      kota: cleanText(data.kota, 80),
      foto: photoUrl(data.foto),
      biodataTersedia: "kecamatan" in data && "nama_ayah" in data && "alamat" in data,
    },
  };
}

/**
 * Mengambil santri aktif dari sip3 berdasarkan NIS dan memastikan ia boleh mendaftar:
 * putra, sudah punya kamar, dan daerahnya ada di daftar daerah aktif.
 */
export async function lookupSantri(
  env: Env,
  nis: string,
  daerahList: readonly string[]
): Promise<SantriLookupResult> {
  const result = await fetchSantri(env, nis);
  if (!result.ok) return result;

  const { jenis_kelamin, biodataTersedia: _, ...santri } = result.santri;
  if (jenis_kelamin !== "L") {
    return { ok: false, status: 422, error: "Lomba ini hanya untuk santri putra." };
  }
  if (!santri.daerah || !santri.asrama) {
    return {
      ok: false,
      status: 422,
      error: `${santri.nama} belum tercatat di daerah/kamar mana pun. Hubungi panitia.`,
    };
  }
  const daerah = normalizeDaerah(santri.daerah, daerahList);
  if (!daerah) {
    return {
      ok: false,
      status: 422,
      error: `Daerah ${santri.daerah} tidak termasuk peserta lomba ini. Hubungi panitia.`,
    };
  }

  return { ok: true, santri: { ...santri, daerah } };
}

function nameTokens(nama: string): string[] {
  return nama
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’`]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((t) => (/^(m|mh|moh|muh|mohd|mohammad|mohammed|mochammad|muhammad|muhammed|muchammad)$/.test(t) ? "muhammad" : t));
}

/**
 * Membandingkan nama yang dulu diketik manual dengan nama di sip3. Singkatan "M./Moh."
 * dan nama yang tidak lengkap (minimal dua kata selain "Muhammad") dianggap sama.
 */
export function isSamePersonName(a: string, b: string): boolean {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (ta.length === 0 || tb.length === 0) return false;
  if (ta.join("") === tb.join("")) return true;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const distinctive = short.filter((t) => t !== "muhammad" && t.length > 1);
  return distinctive.length >= 2 && short.every((t) => long.includes(t));
}
