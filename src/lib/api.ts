export const DAERAH_LIST = ["A", "B", "C", "D", "E", "F", "G", "LPBA"] as const;
export type DaerahCode = string;

// Pemetaan asrama yang digabung dalam pelaksanaan lomba (contoh: PM ikut Asrama G)
export const DAERAH_ALIASES: Record<string, string> = {
  PM: "G",
};

export const KATEGORI_PESERTA_LIST = ["Umum", "Anak-Anak", "Dewasa"] as const;
export type KategoriPeserta = (typeof KATEGORI_PESERTA_LIST)[number];

export function isValidAsramaForDaerah(asrama: string, daerah: DaerahCode): boolean {
  const cleaned = asrama.trim();
  const upperAsrama = cleaned.toUpperCase();
  const trimmed = daerah.trim();
  const target = trimmed.toUpperCase();
  const prefixes = [trimmed];
  for (const [alias, canonical] of Object.entries(DAERAH_ALIASES)) {
    if (canonical === target) {
      prefixes.push(alias);
    }
  }
  return prefixes.some((prefix) => {
    const upperPrefix = prefix.toUpperCase();
    // Alias seperti "PM" dapat tertulis polos tanpa nomor kamar (hanya "PM")
    if (upperPrefix !== target && upperAsrama === upperPrefix) {
      return true;
    }
    const safePrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(
      `^${safePrefix}(?:[-.\\s/]*\\d+[A-Za-z0-9-]*|[-.\\s/]+[A-Za-z0-9][A-Za-z0-9\\s-]*)$`,
      "i"
    );
    return pattern.test(cleaned);
  });
}

export interface PublicCabang {
  id: number;
  nama: string;
  slug: string;
  kategori: "individu" | "tim";
  kategori_peserta: KategoriPeserta;
  kategori_opsi: string;
  peran_anggota_opsi: string;
  available_kategori: string[];
  peran_anggota_list: string[];
  min_anggota: number;
  max_anggota: number;
  nama_tim_aktif: number;
  wajib_kk: number;
  wajib_naskah: number;
  batas_daerah: number;
  deskripsi: string;
}

export interface AdminCabang extends PublicCabang {
  aktif: number;
  created_at: string;
}

export interface WaContact {
  label: string;
  nomor: string;
  pesan?: string;
}

export interface PublicConfig {
  settings: {
    judul_acara: string;
    pendaftaran_dibuka: boolean;
    cetak_kartu_aktif: boolean;
    wajib_upload_kts?: boolean;
    wa_aktif: boolean;
    wa_nomor: string;
    wa_label: string;
    wa_pesan: string;
    wa_contacts: WaContact[];
    daerah_list?: string[];
    widget_countdown_aktif?: boolean;
    widget_countdown_target?: string;
    widget_pengumuman_aktif?: boolean;
    widget_pengumuman_teks?: string;
  };
  cabang: PublicCabang[];
}

export function normalizeWaNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

export function buildWaUrl(nomor: string, pesan?: string): string {
  const normalized = normalizeWaNumber(nomor);
  if (!normalized) return "";
  const base = `https://wa.me/${normalized}`;
  const trimmed = pesan?.trim();
  if (!trimmed) return base;
  return `${base}?text=${encodeURIComponent(trimmed)}`;
}

export interface PendaftaranRow {
  id: number;
  kode_pendaftaran: string;
  cabang_id: number;
  cabang_nama: string;
  slug?: string;
  daerah?: string;
  kategori: "individu" | "tim";
  kategori_pilihan?: string;
  kategori_peserta?: KategoriPeserta;
  kategori_opsi?: string;
  peran_anggota_opsi?: string;
  nama_tim_aktif?: number;
  batas_daerah?: number;
  wajib_kk: number;
  wajib_naskah: number;
  nama_tim: string | null;
  nama_utama: string;
  asrama_utama: string;
  nis_utama: string;
  kk_file_id: string | null;
  kk_drive_url: string | null;
  naskah_file_id: string | null;
  naskah_drive_url: string | null;
  naskah_nama_file: string | null;
  status: "terdaftar" | "terverifikasi" | "ditolak";
  catatan_admin: string;
  jumlah_anggota?: number;
  created_at: string;
  updated_at?: string | null;
  revisi_expires_at?: number | null;
  revisi_catatan?: string;
}

export interface RevisionPayload {
  kode_pendaftaran: string;
  daerah: string;
  cabang_nama: string;
  slug: string;
  kategori: "individu" | "tim";
  kategori_pilihan: string;
  kategori_opsi_list: string[];
  peran_anggota_list: string[];
  nama_tim: string;
  nama_tim_aktif: boolean;
  wajib_naskah: boolean;
  has_naskah: boolean;
  naskah_nama_file: string | null;
  revisi_catatan: string;
  expires_at: number;
  anggota: Array<{
    id: number;
    urutan: number;
    nama: string;
    asrama: string;
    nis: string;
    peran: string;
  }>;
}

export interface AnggotaRow {
  id: number;
  pendaftaran_id: number;
  urutan: number;
  nama: string;
  asrama: string;
  nis: string;
  peran?: string;
  tempat_lahir?: string;
  tanggal_lahir?: string;
  nama_ayah?: string;
  alamat?: string;
  kecamatan?: string;
  kota?: string;
  kts_file_id: string;
  kts_drive_url: string;
}

export async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Permintaan gagal (HTTP ${res.status})`);
  }
  return data;
}

export interface SantriProfile {
  nis: string;
  nama: string;
  daerah: string;
  asrama: string;
  ada_foto?: boolean;
  /** Hanya terisi setelah tanggal lahir cocok */
  foto?: string;
}

export async function lookupSantriByNis(nis: string): Promise<SantriProfile> {
  const res = await apiJson<{ ok: boolean; santri: SantriProfile }>(
    `/api/public/santri/lookup?nis=${encodeURIComponent(nis.trim())}`
  );
  return res.santri;
}

export async function fetchSantriPhoto(nis: string, tanggalLahir: string): Promise<string> {
  const res = await apiJson<{ ok: boolean; foto: string }>("/api/public/santri/foto", {
    method: "POST",
    body: JSON.stringify({ nis, tanggal_lahir: tanggalLahir }),
  });
  return res.foto;
}

export function adminFileUrl(
  fileId: string | null | undefined,
  mode: "inline" | "download" = "inline"
): string {
  if (!fileId) return "";
  return `/api/admin/files/${encodeURIComponent(fileId)}?mode=${mode}`;
}

export function driveImageThumbUrl(fileId: string | null | undefined): string {
  if (!fileId) return "";
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}`;
}

export function drivePreviewIframeUrl(fileId: string | null | undefined): string {
  if (!fileId) return "";
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
}
