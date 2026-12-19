-- Migrasi Awal Database Pendaftaran Lomba MAS (Cloudflare D1)
-- Catatan Keamanan: Tidak ada password atau API key yang di-hardcode di sini.

CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  nama TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS login_attempts (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cabang_lomba (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  kategori TEXT NOT NULL CHECK (kategori IN ('individu', 'tim')),
  min_anggota INTEGER NOT NULL DEFAULT 1,
  max_anggota INTEGER NOT NULL DEFAULT 1,
  wajib_kk INTEGER NOT NULL DEFAULT 0 CHECK (wajib_kk IN (0, 1)),
  wajib_naskah INTEGER NOT NULL DEFAULT 0 CHECK (wajib_naskah IN (0, 1)),
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
  deskripsi TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pendaftaran (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kode_pendaftaran TEXT NOT NULL UNIQUE,
  cabang_id INTEGER NOT NULL REFERENCES cabang_lomba(id) ON DELETE RESTRICT,
  nama_tim TEXT,
  nama_utama TEXT NOT NULL,
  asrama_utama TEXT NOT NULL,
  nis_utama TEXT NOT NULL,
  kk_file_id TEXT,
  kk_drive_url TEXT,
  naskah_file_id TEXT,
  naskah_drive_url TEXT,
  naskah_nama_file TEXT,
  status TEXT NOT NULL DEFAULT 'terdaftar' CHECK (status IN ('terdaftar', 'terverifikasi', 'ditolak')),
  catatan_admin TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS peserta_anggota (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pendaftaran_id INTEGER NOT NULL REFERENCES pendaftaran(id) ON DELETE CASCADE,
  urutan INTEGER NOT NULL DEFAULT 1,
  nama TEXT NOT NULL,
  asrama TEXT NOT NULL,
  nis TEXT NOT NULL,
  kts_file_id TEXT NOT NULL,
  kts_drive_url TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pendaftaran_cabang ON pendaftaran(cabang_id);
CREATE INDEX IF NOT EXISTS idx_pendaftaran_kode ON pendaftaran(kode_pendaftaran);
CREATE INDEX IF NOT EXISTS idx_pendaftaran_created ON pendaftaran(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_peserta_pendaftaran ON peserta_anggota(pendaftaran_id);

-- Pengaturan default aplikasi
INSERT OR IGNORE INTO app_settings (key, value) VALUES
  ('cetak_kartu_aktif', 'false'),
  ('pendaftaran_dibuka', 'true'),
  ('judul_acara', 'Musabaqah Akhirus Sanah (MAS)');

-- Contoh cabang lomba awal (dapat diubah/dihapus dari Dashboard Admin)
INSERT OR IGNORE INTO cabang_lomba (nama, slug, kategori, min_anggota, max_anggota, wajib_kk, wajib_naskah, aktif, deskripsi) VALUES
  ('MQK (Musabaqah Qiraatil Kutub)', 'mqk', 'individu', 1, 1, 1, 0, 1, 'Lomba baca kitab kuning. Wajib Foto KTS & Foto KK.'),
  ('Pidato Bahasa Arab', 'pidato-arab', 'individu', 1, 1, 1, 1, 1, 'Pidato bahasa Arab. Syarat: KTS, KK, naskah.'),
  ('Karya Tulis Ilmiah (KTI)', 'kti', 'tim', 2, 3, 1, 1, 1, 'Lomba beregu 2-3 santri. Wajib Foto KTS tiap anggota, Foto KK, dan Naskah.'),
  ('Cerdas Cermat Agama', 'cca', 'tim', 3, 3, 0, 0, 1, 'Lomba beregu 3 santri. Wajib Foto KTS tiap anggota.');
