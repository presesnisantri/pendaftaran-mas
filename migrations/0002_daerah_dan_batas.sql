-- Tambah kolom daerah pada pendaftaran dan batas_daerah pada cabang_lomba
ALTER TABLE pendaftaran ADD COLUMN daerah TEXT NOT NULL DEFAULT '';
ALTER TABLE cabang_lomba ADD COLUMN batas_daerah INTEGER NOT NULL DEFAULT 1 CHECK (batas_daerah >= 0);

CREATE INDEX IF NOT EXISTS idx_pendaftaran_daerah_cabang ON pendaftaran(daerah, cabang_id);
