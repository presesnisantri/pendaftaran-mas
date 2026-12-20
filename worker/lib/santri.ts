import type { Env } from "../types";
import { cleanText } from "./security";

export interface SantriProfile {
  nis: string;
  nama: string;
  daerah: string;
  asrama: string;
}

export type SantriLookupResult =
  | { status: "found"; santri: SantriProfile }
  | { status: "not_found" }
  | { status: "not_configured" }
  | { status: "error"; message: string };

const LOOKUP_TIMEOUT_MS = 5000;

function pickString(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) return val.trim();
    if (typeof val === "number" && Number.isFinite(val)) return String(val);
  }
  return "";
}

function normalizeSantriPayload(raw: unknown, fallbackNis: string): SantriProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const root = raw as Record<string, unknown>;

  // Dukung bentuk response { santri: {...} }, { data: {...} }, atau object langsung
  const candidate =
    root.santri && typeof root.santri === "object"
      ? (root.santri as Record<string, unknown>)
      : root.data && typeof root.data === "object"
        ? (root.data as Record<string, unknown>)
        : root;

  const nis = cleanText(pickString(candidate, ["nis", "NIS", "nomor_induk"]) || fallbackNis, 25);
  const nama = cleanText(pickString(candidate, ["nama", "nama_lengkap", "name"]), 80);
  const daerah = cleanText(pickString(candidate, ["daerah", "kode_daerah", "region"]), 20);
  const asrama = cleanText(pickString(candidate, ["asrama", "kamar", "asrama_kamar", "room"]), 60);

  if (!nis || !nama) return null;
  return { nis, nama, daerah, asrama };
}

/**
 * Mengambil profil santri berdasarkan NIS dari API web pesantren.
 * Developer pesantren cukup mengatur env var `SANTRI_API_URL` (dan opsional `SANTRI_API_KEY`).
 */
export async function lookupSantriFromPesantren(
  env: Env,
  nis: string
): Promise<SantriLookupResult> {
  const apiUrl = env.SANTRI_API_URL?.trim();
  if (!apiUrl) {
    return { status: "not_configured" };
  }

  let targetUrl: URL;
  try {
    targetUrl = new URL(apiUrl);
    targetUrl.searchParams.set("nis", nis);
  } catch {
    return { status: "error", message: "Konfigurasi SANTRI_API_URL tidak valid." };
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  const apiKey = env.SANTRI_API_KEY?.trim();
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);

  try {
    const res = await fetch(targetUrl.toString(), {
      method: "GET",
      headers,
      signal: controller.signal,
    });

    if (res.status === 404) {
      return { status: "not_found" };
    }
    if (!res.ok) {
      return { status: "error", message: "Gagal menghubungi server data santri pesantren." };
    }

    const payload = await res.json();
    if (
      payload &&
      typeof payload === "object" &&
      "ok" in payload &&
      (payload as Record<string, unknown>).ok === false
    ) {
      return { status: "not_found" };
    }

    const santri = normalizeSantriPayload(payload, nis);
    if (!santri) {
      return { status: "not_found" };
    }

    return { status: "found", santri };
  } catch {
    return { status: "error", message: "Koneksi ke server data santri pesantren sedang bermasalah." };
  } finally {
    clearTimeout(timeoutId);
  }
}
