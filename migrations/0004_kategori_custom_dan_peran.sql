-- Kategori cabang custom (dipisah koma, kosong = tidak ada kategori) & peran anggota tim custom (misal: Vokal, Musisi)
ALTER TABLE cabang_lomba
  ADD COLUMN kategori_opsi TEXT NOT NULL DEFAULT '';

ALTER TABLE cabang_lomba
  ADD COLUMN peran_anggota_opsi TEXT NOT NULL DEFAULT '';

ALTER TABLE pendaftaran
  ADD COLUMN kategori_pilihan TEXT NOT NULL DEFAULT '';

ALTER TABLE peserta_anggota
  ADD COLUMN peran TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_pendaftaran_daerah_cabang_kat
  ON pendaftaran(daerah, cabang_id, kategori_pilihan);
