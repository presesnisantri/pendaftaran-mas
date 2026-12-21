-- Tambah kolom pelacakan revisi & token link revisi sekali pakai pada pendaftaran
ALTER TABLE pendaftaran ADD COLUMN updated_at TEXT;
ALTER TABLE pendaftaran ADD COLUMN revisi_token_hash TEXT;
ALTER TABLE pendaftaran ADD COLUMN revisi_expires_at INTEGER;
ALTER TABLE pendaftaran ADD COLUMN revisi_catatan TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_pendaftaran_revisi_token
  ON pendaftaran(revisi_token_hash)
  WHERE revisi_token_hash IS NOT NULL;
