export interface Env {
  DB: D1Database;
  SESSION_SECRET: string;
  GDRIVE_WEBHOOK_URL: string;
  GDRIVE_SECRET: string;
  ADMIN_SETUP_KEY?: string;
  SANTRI_API_URL?: string;
  SANTRI_API_KEY?: string;
  LOOKUP_LIMITER: RateLimit;
  PHOTO_LIMITER: RateLimit;
}

export interface AdminSession {
  sub: number;
  username: string;
  nama: string;
  exp: number;
}

export interface Variables {
  admin: AdminSession;
}

export type KategoriPeserta = "Umum" | "Anak-Anak" | "Dewasa";

export interface CabangLomba {
  id: number;
  nama: string;
  slug: string;
  kategori: "individu" | "tim";
  kategori_peserta: KategoriPeserta;
  kategori_opsi: string;
  peran_anggota_opsi: string;
  min_anggota: number;
  max_anggota: number;
  nama_tim_aktif: number;
  wajib_kk: number;
  wajib_naskah: number;
  batas_daerah: number;
  aktif: number;
  deskripsi: string;
  created_at: string;
}
